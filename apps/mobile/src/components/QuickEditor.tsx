import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { quickKcal, type MacroGoals, type Nutrients, type QuickMacros } from "@fit-happens/shared";
import { fit4, fmt } from "@/format";
import { MacroBox } from "@/components/MacroPanel";
import { MACRO_COLORS } from "@/components/MacroRing";
import { usePalette, type Palette } from "@/theme";

export interface QuickValue extends QuickMacros {
  /** Descrição opcional ("" = "Adição rápida"). */
  name: string;
}

/** Lê gramas de um macro: vazio = 0; devolve null se não for um número entre 0 e 2000. */
function parseGrams(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!t) return 0;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 2000 ? n : null;
}

const ROWS = [
  { key: "kcal", label: "Calorias", unit: "kcal", nut: "kcal", goal: "kcal", color: undefined, a11y: "Calorias" },
  { key: "carbs", label: "Carbos", unit: "g", nut: "carbsTotal", goal: "carbs", color: MACRO_COLORS.carbs, a11y: "Carboidratos em gramas" },
  { key: "fat", label: "Gorduras", unit: "g", nut: "fat", goal: "fat", color: MACRO_COLORS.fat, a11y: "Gorduras em gramas" },
  { key: "protein", label: "Proteínas", unit: "g", nut: "protein", goal: "protein", color: MACRO_COLORS.protein, a11y: "Proteínas em gramas" },
] as const;

const show = (n: number) => (n ? fit4(n) : "");

/**
 * Campos da adição rápida: descrição, Carboidratos, Gorduras e Proteínas. As calorias
 * são sempre calculadas (4/9/4). Lançamentos antigos com álcool guardam esse valor,
 * que não aparece como campo.
 * Emite null enquanto algum campo é inválido ou todos estão zerados.
 */
export function QuickEditor({
  initial,
  onChange,
  meal,
}: {
  initial?: Partial<QuickValue>;
  onChange: (value: QuickValue | null) => void;
  /** Refeição onde entra: mostra "como a refeição fica" (com "/ meta") ao lado dos campos. */
  meal?: { name: string; others: Nutrients; goal?: Partial<MacroGoals> };
}) {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const [name, setName] = useState(initial?.name ?? "");
  const [texts, setTexts] = useState({
    carbs: show(initial?.carbs ?? 0),
    fat: show(initial?.fat ?? 0),
    protein: show(initial?.protein ?? 0),
  });
  const alcohol = initial?.alcohol ?? 0;

  const parsed = {
    carbs: parseGrams(texts.carbs),
    fat: parseGrams(texts.fat),
    protein: parseGrams(texts.protein),
    alcohol,
  };
  const valid = Object.values(parsed).every((v) => v != null);
  const macros = valid ? (parsed as QuickMacros) : null;
  const kcal = macros ? quickKcal(macros) : null;

  const emit = (nextName: string, next: typeof texts) => {
    const p = {
      carbs: parseGrams(next.carbs),
      fat: parseGrams(next.fat),
      protein: parseGrams(next.protein),
      alcohol,
    };
    if (Object.values(p).some((v) => v == null)) return onChange(null);
    const m = p as QuickMacros;
    if (m.carbs + m.fat + m.protein + m.alcohol <= 0) return onChange(null);
    onChange({ name: nextName.trim(), ...m });
  };

  const setField = (key: keyof typeof texts, value: string) => {
    const next = { ...texts, [key]: value };
    setTexts(next);
    emit(name, next);
  };

  return (
    <View style={s.container}>
      <View style={{ gap: 4 }}>
        <Text style={s.label}>Descrição (opcional)</Text>
        <TextInput
          style={s.input}
          value={name}
          onChangeText={(t) => {
            setName(t);
            emit(t, texts);
          }}
          placeholder="Ex.: Pedaço de bolo na festa"
          placeholderTextColor={c.textSubtle}
          maxLength={80}
          accessibilityLabel="Descrição"
        />
      </View>

      {/* Esquerda: o que este lançamento soma (campos coloridos). Direita: como a refeição fica, com "/ meta". */}
      <View style={s.table} accessibilityLabel="Este lançamento e como a refeição fica">
        <View style={s.tr}>
          <Text style={[s.th, { flex: 1.25 }]}>Este lançamento</Text>
          {meal && (
            <Text style={[s.th, { flex: 1 }]} numberOfLines={1}>
              {meal.name} fica
            </Text>
          )}
        </View>
        {ROWS.map((r) => {
          const mine = r.key === "kcal" ? kcal : macros ? macros[r.key] : null;
          const after = meal && mine != null ? meal.others[r.nut] + mine : null;
          const goal = meal?.goal?.[r.goal];
          return (
            <View key={r.key} style={s.tr}>
              <View style={{ flex: 1.25, gap: 3 }}>
                <Text style={[s.rowLabel, r.color ? { color: r.color } : null]}>{r.label}</Text>
                <MacroBox
                  value={r.key === "kcal" ? (kcal == null ? "–" : fit4(Math.round(kcal))) : texts[r.key]}
                  unit={r.unit}
                  borderColor={r.color ?? c.borderStrong}
                  invalid={r.key !== "kcal" && parsed[r.key] == null}
                  onChange={r.key === "kcal" ? undefined : (t) => setField(r.key, t)}
                  a11yLabel={r.a11y}
                />
              </View>
              {meal && (
                <View style={{ flex: 1, flexDirection: "row", alignItems: "baseline" }}>
                  <Text style={s.after}>{after == null ? "–" : fmt(after, r.key === "kcal" ? 0 : 1)}</Text>
                  {goal != null && (
                    <Text style={s.goal}>
                      {" "}/ {fmt(goal, 0)} {r.unit}
                    </Text>
                  )}
                </View>
              )}
            </View>
          );
        })}
      </View>
      <Text style={s.hint}>
        Calorias calculadas pelos macros: 4 kcal/g de carboidratos e proteínas · 9 kcal/g de gorduras{alcohol ? " · 7 kcal/g de álcool (lançamento antigo)" : ""}.
      </Text>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    container: { gap: 12 },
    label: { fontSize: 12, fontWeight: "600", color: c.textMuted },
    input: {
      borderWidth: 1,
      borderColor: c.borderStrong,
      borderRadius: 10,
      paddingHorizontal: 12,
      minHeight: 44,
      fontSize: 15,
      color: c.text,
    },
    table: { gap: 8 },
    tr: { flexDirection: "row", alignItems: "flex-end", gap: 14 },
    th: { color: c.textSubtle, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4 },
    rowLabel: { fontSize: 12, fontWeight: "700", color: c.textMuted },
    after: { color: c.text, fontSize: 16, fontWeight: "700" },
    goal: { color: c.textMuted, fontSize: 13 },
    macroField: { flex: 1, gap: 4 },
    macroInput: { minHeight: 52, fontSize: 20, textAlign: "center" },
    link: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
    kcalBox: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surfaceAlt,
      borderRadius: 10,
      paddingHorizontal: 12,
      minHeight: 52,
    },
    kcal: { fontSize: 22, fontWeight: "700", color: c.text },
    kcalHint: { fontSize: 12, color: c.textMuted },
    hint: { fontSize: 12, lineHeight: 18, color: c.textMuted },
  });
