import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Linking, Platform } from "react-native";
import Constants from "expo-constants";
import { updateLevel, type AppVersionConfig, type UpdateLevel } from "@fit-happens/shared";
import { api } from "./api";
import { getItem, setItem } from "./secureStorage";

const CONFIG_KEY = "appVersionConfig";
const DISMISSED_KEY = "appUpdateDismissed";

/** Build instalado (número do CI). Fora do app Android, ou sem número, não há aviso. */
export const installedBuild = (): number | undefined =>
  Platform.OS === "android" ? (Constants.expoConfig?.extra as { build?: number } | undefined)?.build : undefined;

interface UpdateState {
  level: UpdateLevel;
  /** A faixa opcional aparece no Diário (a pessoa ainda não a fechou para esta versão). */
  showBanner: boolean;
  dismiss: () => void;
  /** Abre a atualização: painel do Google Play sobre o app; se não der, a página do app na Play Store. */
  start: () => Promise<void>;
  /** Última tentativa de atualizar falhou (só a tela obrigatória mostra). */
  failed: boolean;
}

const Ctx = createContext<UpdateState>({ level: "none", showBanner: false, dismiss: () => {}, start: async () => {}, failed: false });
export const useAppUpdate = () => useContext(Ctx);

function playStorePage(): string {
  const pkg = Constants.expoConfig?.android?.package ?? "";
  return `market://details?id=${pkg}`;
}

/**
 * Compara o build instalado com o que a API informa (mais recente e mínimo). Sem internet ou com a API
 * fora do ar, usa a última resposta guardada; sem nenhuma, não avisa nada e o app abre normal.
 */
export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const build = installedBuild();
  const [config, setConfig] = useState<AppVersionConfig | null>(null);
  const [dismissed, setDismissed] = useState<number>(0);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    if (!build) return;
    let alive = true;
    void getItem(CONFIG_KEY).then((raw) => {
      if (!alive || !raw) return;
      try {
        setConfig((c) => c ?? (JSON.parse(raw) as AppVersionConfig));
      } catch {
        /* guardado ilegível: ignora */
      }
    });
    void getItem(DISMISSED_KEY).then((raw) => alive && setDismissed(Number(raw) || 0));
    const load = () =>
      api<AppVersionConfig>("/api/app-version")
        .then((c) => {
          if (!alive) return;
          setConfig(c);
          void setItem(CONFIG_KEY, JSON.stringify(c));
        })
        .catch(() => {});
    void load();
    const sub = AppState.addEventListener("change", (s) => s === "active" && void load());
    return () => {
      alive = false;
      sub.remove();
    };
  }, [build]);

  const level = updateLevel(build, config);

  const dismiss = useCallback(() => {
    if (!config) return;
    setDismissed(config.latestBuild);
    void setItem(DISMISSED_KEY, String(config.latestBuild));
  }, [config]);

  const start = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    try {
      let started = false;
      try {
        // Módulo nativo (só no app Android): painel de atualização do próprio Google Play, sem sair do app.
        const updates = require("expo-in-app-updates") as typeof import("expo-in-app-updates");
        const info = await updates.checkForUpdate();
        if (info.updateAvailable) started = await updates.startUpdate(level === "required");
      } catch {
        started = false;
      }
      if (!started) {
        // O Google Play ainda não oferece a versão (ou o painel falhou): abre a página do app na loja.
        await Linking.openURL(playStorePage());
      }
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  }, [level]);

  const value = useMemo<UpdateState>(
    () => ({ level, showBanner: level === "optional" && !!config && dismissed !== config.latestBuild, dismiss, start, failed }),
    [level, config, dismissed, dismiss, start, failed],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
