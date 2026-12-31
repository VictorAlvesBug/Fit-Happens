import { Pressable } from "react-native";
import type { MacroView, UserSettings } from "@fit-happens/shared";
import { useUpdateSettings } from "@/settings";
import { fmt } from "@/format";
import { usePalette } from "@/theme";
import { Icon, useToast } from "@/ui";

/** Onde a visão vale: o resumo do Diário, as refeições (todas juntas) ou a média do Progresso. Cada um é independente. */
export type MacroViewField = "macroView" | "mealMacroView" | "progressMacroView";

/** Visão escolhida pelo usuário (padrão: o que resta ou excedeu). Refeições e Progresso, enquanto não escolhidos, seguem o resumo. */
export const macroViewOf = (settings: Pick<UserSettings, MacroViewField>, field: MacroViewField = "macroView"): MacroView =>
  settings[field] ?? settings.macroView ?? "remaining";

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

/** Botão (só o ícone, em azul) que alterna a visão dos macros do lugar indicado em `field`. */
export function MacroViewToggle({ view, field = "macroView" }: { view: MacroView; field?: MacroViewField }) {
  const c = usePalette();
  const update = useUpdateSettings();
  const toast = useToast();
  const next: MacroView = view === "remaining" ? "portion" : "remaining";
  return (
    <Pressable
      onPress={() => update({ [field]: next }).catch(() => toast({ message: "Não foi possível salvar a visão. Tente de novo.", kind: "error" }))}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={view === "remaining" ? "Mostrar consumido sobre a meta" : "Mostrar o que resta da meta"}
      style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
    >
      <Icon name="swap" size={16} strokeWidth={2.8} color={c.primary} />
    </Pressable>
  );
}
