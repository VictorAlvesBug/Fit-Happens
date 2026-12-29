import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { achievementDef, achievementMessage, achievementTitle, type StreakResponse } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { useDiary } from "@/diary";
import { todayISO } from "@/format";
import { useKeyboardHeight } from "@/useKeyboardHeight";
import { usePalette } from "@/theme";
import { Sheet, useToast } from "@/ui";

/**
 * Sequência de dias registrados (um lançamento por dia basta; dia futuro não conta).
 * Vem da API, que calcula do diário; aqui o app só busca de novo quando os lançamentos mudam,
 * avisa quando um dia passado fecha um buraco e mostra o aviso de conquista nova.
 */
interface StreakState {
  data: StreakResponse | null;
  reload: () => Promise<void>;
}

const StreakContext = createContext<StreakState>({ data: null, reload: async () => {} });
export const useStreak = () => useContext(StreakContext);

/** Telas em que o aviso de conquista pode abrir: as abas do app. Câmera, lançamento, formulários e o login ficam de fora. */
const SHEET_PATHS = new Set(["/", "/progresso", "/corpo", "/itens", "/ajustes", "/sequencia", "/conquistas"]);

export const daysLabel = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);

/** Texto da faixa do Diário. */
export function streakBanner(data: Pick<StreakResponse, "current" | "todayEmpty">): { text: string; tone: "ok" | "risk" | "none" } {
  if (data.current <= 0) return { text: "Vamos começar uma sequência?", tone: "none" };
  if (data.todayEmpty) return { text: `${daysLabel(data.current)} - mantenha-se no foco!`, tone: "risk" };
  return { text: `${data.current} ${data.current === 1 ? "dia seguido" : "dias seguidos"}`, tone: "ok" };
}

export function StreakProvider({ children }: { children: ReactNode }) {
  const { call, user } = useAuth();
  const { entriesByDate } = useDiary();
  const toast = useToast();
  const [data, setData] = useState<StreakResponse | null>(null);
  const [sheetKeys, setSheetKeys] = useState<string[]>([]);
  const last = useRef<StreakResponse | null>(null);
  const userId = user?._id;
  // O aviso espera a pessoa estar numa aba e sem teclado aberto: nunca abre por cima de digitação, câmera ou lançamento.
  const pathname = usePathname();
  const keyboardOpen = useKeyboardHeight() > 0;
  const canShowSheet = SHEET_PATHS.has(pathname) && !keyboardOpen;

  const reload = useCallback(async () => {
    if (!userId) return;
    try {
      const next = await call<StreakResponse>(`/api/streak?today=${todayISO()}`);
      const prev = last.current;
      last.current = next;
      setData(next);
      // Um dia passado preenchido depois fecha o buraco: o dia de hoje não mudou, a sequência cresceu.
      if (prev && next.todayEmpty === prev.todayEmpty && next.current > prev.current) {
        toast({ message: `Sua sequência passou de ${daysLabel(prev.current)} para ${daysLabel(next.current)}.` });
      }
      const fresh = next.achievements.filter((a) => !a.seen).map((a) => a.key);
      if (fresh.length) setSheetKeys((old) => (old.length ? old : fresh));
    } catch {
      // sem conexão: continua com o último número conhecido
    }
  }, [call, userId, toast]);

  useEffect(() => {
    last.current = null;
    setData(null);
    void reload();
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Busca de novo quando algum dia ganha ou perde lançamentos (ou quando o app volta para a frente).
  const fingerprint = useMemo(
    () =>
      Object.entries(entriesByDate)
        .filter(([, v]) => v && v.length > 0)
        .map(([d]) => d)
        .sort()
        .join(","),
    [entriesByDate],
  );
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => void reload(), 900);
    return () => clearTimeout(t);
  }, [fingerprint]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && void reload());
    return () => sub.remove();
  }, [reload]);

  const closeSheet = () => {
    const keys = sheetKeys;
    setSheetKeys([]);
    if (last.current) last.current = { ...last.current, achievements: last.current.achievements.map((a) => (keys.includes(a.key) ? { ...a, seen: true } : a)) };
    void call("/api/streak/seen", { method: "POST", body: { keys } }).catch(() => {});
  };

  return (
    <StreakContext.Provider value={useMemo(() => ({ data, reload }), [data, reload])}>
      {children}
      <AchievementSheet keys={canShowSheet ? sheetKeys : []} onClose={closeSheet} />
    </StreakContext.Provider>
  );
}

/** Aviso de conquista nova. Se várias chegaram juntas, mostra a maior sequência e diz quantas mais vieram. */
function AchievementSheet({ keys, onClose }: { keys: string[]; onClose: () => void }) {
  const c = usePalette();
  const streaks = keys.filter((k) => k.startsWith("streak-")).sort((a, b) => Number(b.slice(7)) - Number(a.slice(7)));
  const main = streaks[0] ?? keys[0];
  return (
    <Sheet visible={keys.length > 0} onClose={onClose}>
      {main && (
        <View style={{ alignItems: "center", gap: 6, paddingVertical: 8 }}>
          <Text style={{ fontSize: 40 }}>{achievementDef(main)?.icon ?? "🏅"}</Text>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "700", textAlign: "center" }}>Conquista: {achievementTitle(main)}</Text>
          <Text style={{ color: c.textMuted, fontSize: 14, textAlign: "center" }}>{achievementMessage(main)}</Text>
          {keys.length > 1 && <Text style={{ color: c.textMuted, fontSize: 13 }}>E mais {keys.length - 1} {keys.length - 1 === 1 ? "conquista" : "conquistas"}.</Text>}
          <Pressable
            onPress={() => {
              onClose();
              router.push("/conquistas");
            }}
            accessibilityRole="button"
            style={{ backgroundColor: c.primary, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12, marginTop: 8 }}
          >
            <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Ver conquistas</Text>
          </Pressable>
          <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8} style={{ padding: 8 }}>
            <Text style={{ color: c.textMuted }}>Agora não</Text>
          </Pressable>
        </View>
      )}
    </Sheet>
  );
}
