import { Pressable, Text } from "react-native";
import type { MacroView, UserSettings } from "@fit-happens/shared";
import { useUpdateSettings } from "@/settings";
import { fmt } from "@/format";
import { usePalette } from "@/theme";
import { useToast } from "@/ui";

/** Visão escolhida pelo usuário (padrão: o que resta ou excedeu). */
export const macroViewOf = (settings: Pick<UserSettings, "macroView">): MacroView => settings.macroView ?? "remaining";

/**
 * Texto de um macro nos resumos.
 * - "remaining": quanto falta ou passou da meta (ex.: 8 g restantes);
 * - "portion": o consumido sobre a meta (ex.: 40 / 48 g).
 */
export function macroText(view: MacroView, consumed: number, goal: number) {
  const left = goal - consumed;
  const over = left < 0;
  return view === "portion"
    ? { main: `${fmt(consumed, 0)} / ${fmt(goal, 0)} g`, sub: over ? "excedidos" : "consumidos", over }
    : { main: `${fmt(Math.abs(left), 0)} g`, sub: over ? "excedidos" : "restantes", over };
}

/** Pílula que alterna a visão dos macros; vale para o Diário, as refeições e o Progresso. */
export function MacroViewToggle({ view }: { view: MacroView }) {
  const c = usePalette();
  const update = useUpdateSettings();
  const toast = useToast();
  const next: MacroView = view === "remaining" ? "portion" : "remaining";
  return (
    <Pressable
      onPress={() => update({ macroView: next }).catch(() => toast({ message: "Não foi possível salvar a visão. Tente de novo." }))}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={view === "remaining" ? "Mostrar consumido sobre a meta" : "Mostrar o que resta da meta"}
      style={{ alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, borderColor: c.border, paddingHorizontal: 8, paddingVertical: 2 }}
    >
      <Text style={{ color: c.textMuted, fontSize: 11 }}>{view === "remaining" ? "Restante" : "Porção"} ⇄</Text>
    </Pressable>
  );
}
