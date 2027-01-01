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
  /** O Google Play terminou de baixar a atualização opcional: falta a pessoa tocar em Reiniciar. */
  ready: boolean;
  /** Instala a atualização já baixada (o app reinicia). */
  restart: () => Promise<void>;
}

const Ctx = createContext<UpdateState>({ level: "none", showBanner: false, dismiss: () => {}, start: async () => {}, failed: false, ready: false, restart: async () => {} });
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
  const [ready, setReady] = useState(false);
  const busy = useRef(false);

  // Download opcional terminou (inclusive se terminou com o app fechado): avisa em vez de reiniciar sozinho.
  useEffect(() => {
    if (!build) return;
    let sub: { remove(): void } | undefined;
    try {
      const native = (require("../modules/app-update/src") as typeof import("../modules/app-update/src")).default;
      sub = native.addListener("onDownloaded", () => setReady(true));
      const check = () => void native.checkForUpdate().then((i) => setReady(i.readyToInstall)).catch(() => {});
      check();
      const app = AppState.addEventListener("change", (s) => s === "active" && check());
      return () => {
        sub?.remove();
        app.remove();
      };
    } catch {
      /* sem o módulo nativo (desenvolvimento): sem painel do Google */
    }
  }, [build]);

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
        const native = (require("../modules/app-update/src") as typeof import("../modules/app-update/src")).default;
        started = await native.startUpdate(level === "required");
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

  const restart = useCallback(async () => {
    try {
      const native = (require("../modules/app-update/src") as typeof import("../modules/app-update/src")).default;
      await native.completeUpdate();
    } catch {
      setReady(false);
    }
  }, []);

  const value = useMemo<UpdateState>(
    () => ({ level, showBanner: ready || (level === "optional" && !!config && dismissed !== config.latestBuild), dismiss, start, failed, ready, restart }),
    [level, config, dismissed, dismiss, start, failed, ready, restart],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
