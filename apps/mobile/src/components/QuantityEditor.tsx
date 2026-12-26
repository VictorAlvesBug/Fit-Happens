import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, TextInput as RNTextInput, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { scaleNutrients, type MacroGoals, type Nutrients, type Serving } from "@fit-happens/shared";
import { fmt, parseQuantity } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { Chip } from "@/ui";
import { MacroPanel } from "@/components/MacroPanel";
import { MACRO_COLORS } from "@/components/MacroRing";

export interface QuantityValue {
  grams: number;
  /** Sem porção = quantidade em gramas. */
  serving?: { name: string; quantity: number };
}

const GRAMS = "__grams__";

/** Porções úteis: sem a "100 g" redundante (gramas já cobre). */
const usefulServings = (servings: Serving[]) => servings.filter((sv) => !/^100\s*g$/i.test(sv.name));

/** Valor inicial: 1 porção, se o alimento tiver alguma; senão 100 g. */
export function defaultQuantity(servings: Serving[]): QuantityValue {
  const first = usefulServings(servings)[0];
  return first ? { grams: first.grams, serving: { name: first.name, quantity: 1 } } : { grams: 100 };
}

/** Escolha da porção (ou gramas) e da quantidade, com prévia de calorias e macros. */
export function QuantityEditor({
  per100g,
  servings,
  initial,
  onChange,
  meal,
  autoFocus,
}: {
  per100g: Nutrients;
  servings: Serving[];
  initial: QuantityValue;
  onChange: (value: QuantityValue | null) => void;
  /**
   * Refeição onde o item entra: mostra "este lançamento" ao lado de "como a refeição fica" (com "/ meta").
   * Sem refeição (ingrediente de receita) mostra os macros empilhados e o gráfico.
   */
  meal?: { name: string; others: Nutrients; goal?: Partial<MacroGoals> };
  /** O campo de quantidade já abre com o cursor (painel logo antes de lançar). */
  autoFocus?: boolean;
}) {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const options = usefulServings(servings);
  // Porção salva que não existe mais no alimento continua selecionável.
  if (initial.serving && !options.some((o) => o.name === initial.serving!.name)) {
    options.unshift({ name: initial.serving.name, grams: initial.grams / initial.serving.quantity });
  }
  const [unit, setUnit] = useState(initial.serving?.name ?? GRAMS);
  const [text, setText] = useState(fmt(initial.serving?.quantity ?? initial.grams, 2));
  // Foco só depois que o painel termina de subir: abrir o teclado no meio da animação apagava o Diário atrás do painel.
  const inputRef = useRef<RNTextInput>(null);
  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => inputRef.current?.focus(), 450);
    return () => clearTimeout(t);
  }, [autoFocus]);

  const quantity = parseQuantity(text);
  const option = options.find((o) => o.name === unit);
  const grams = quantity == null ? null : option ? quantity * option.grams : quantity;
  const preview = scaleNutrients(per100g, grams ?? 0);

  const emit = (nextUnit: string, nextText: string) => {
    const q = parseQuantity(nextText);
    const o = options.find((x) => x.name === nextUnit);
    if (q == null || q * (o?.grams ?? 1) > 10000) return onChange(null);
    onChange(o ? { grams: q * o.grams, serving: { name: o.name, quantity: q } } : { grams: q });
  };

  const selectUnit = (next: string) => {
    // Trocar de unidade sugere uma quantidade que faça sentido nela.
    const nextText = next === GRAMS ? fmt(grams ?? 100, 1) : "1";
    setUnit(next);
    setText(nextText);
    emit(next, nextText);
  };

  const value = (n: number) => (grams == null ? "–" : `${fmt(n)} g`);

  return (
    <View style={s.container}>
      <View style={s.chips}>
        {[{ name: GRAMS, grams: 1 }, ...options].map((o) => (
          <Chip
            key={o.name}
            label={o.name === GRAMS ? "Gramas" : `${o.name} (${fmt(o.grams)} g)`}
            selected={o.name === unit}
            compact
            onPress={() => selectUnit(o.name)}
          />
        ))}
      </View>

      <View style={s.field}>
        <TextInput
          style={s.input}
          value={text}
          onChangeText={(t) => {
            setText(t);
            emit(unit, t);
          }}
          keyboardType="decimal-pad"
          selectTextOnFocus
          ref={inputRef}
          accessibilityLabel="Campo de quantidade"
        />
        <Text style={s.unit} numberOfLines={1}>
          {option ? option.name : "g"}
        </Text>
      </View>

      {meal ? (
        <MealTable preview={preview} grams={grams} meal={meal} s={s} />
      ) : (
        <MacroPanel
          rows={[
            { key: "kcal", label: "Calorias", unit: "kcal", value: grams == null ? "–" : fmt(preview.kcal, 0) },
            { key: "carbsTotal", label: "Carboidratos", unit: "g", value: grams == null ? "–" : fmt(preview.carbsTotal) },
            { key: "fat", label: "Gorduras", unit: "g", value: grams == null ? "–" : fmt(preview.fat) },
            { key: "protein", label: "Proteínas", unit: "g", value: grams == null ? "–" : fmt(preview.protein) },
          ]}
          ring={{ kcal: preview.kcal, carbs: preview.carbsTotal, protein: preview.protein, fat: preview.fat }}
        />
      )}
    </View>
  );
}

const ROWS = [
  { key: "kcal", label: "Calorias", unit: "kcal", goal: "kcal", color: undefined },
  { key: "carbsTotal", label: "Carbos", unit: "g", goal: "carbs", color: MACRO_COLORS.carbs },
  { key: "fat", label: "Gorduras", unit: "g", goal: "fat", color: MACRO_COLORS.fat },
  { key: "protein", label: "Proteínas", unit: "g", goal: "protein", color: MACRO_COLORS.protein },
] as const;

/** Duas colunas alinhadas: o que este lançamento soma (à esquerda, mais larga) e como a refeição fica, com "/ meta". */
function MealTable({
  preview,
  grams,
  meal,
  s,
}: {
  preview: Nutrients;
  grams: number | null;
  meal: { name: string; others: Nutrients; goal?: Partial<MacroGoals> };
  s: ReturnType<typeof styles>;
}) {
  return (
    <View style={s.table} accessibilityLabel="Este lançamento e como a refeição fica">
      <View style={s.tr}>
        <Text style={[s.th, { flex: 1.3, textAlign: "right" }]}>Este lançamento</Text>
        <Text style={[s.th, { flex: 1 }]} numberOfLines={1}>{meal.name} fica</Text>
      </View>
      {ROWS.map((r) => {
        const mine = preview[r.key];
        const after = meal.others[r.key] + mine;
        const goal = meal.goal?.[r.goal];
        return (
          <View key={r.key} style={[s.tr, s.trLine]}>
            <View style={[s.td, { flex: 1.3, justifyContent: "space-between" }]}>
              <Text style={[s.rowLabel, r.color ? { color: r.color } : null]}>{r.label}</Text>
              <Text style={s.mine}>{grams == null ? "–" : `${fmt(mine, r.key === "kcal" ? 0 : 1)} ${r.unit}`}</Text>
            </View>
            <View style={[s.td, { flex: 1 }]}>
              <Text style={s.after}>{grams == null ? "–" : fmt(after, r.key === "kcal" ? 0 : 1)}</Text>
              {goal != null && <Text style={s.goal}> / {fmt(goal, 0)} {r.unit}</Text>}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    container: { gap: 12 },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    field: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.borderStrong,
      borderRadius: 12,
      paddingHorizontal: 14,
      minHeight: 52,
      gap: 8,
    },
    input: { flex: 1, color: c.text, fontSize: 22, fontWeight: "700", paddingVertical: 8 },
    unit: { color: c.textMuted, fontSize: 15, maxWidth: "50%" },
    table: { borderWidth: 1, borderColor: c.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
    tr: { flexDirection: "row", alignItems: "baseline", gap: 14, paddingVertical: 6 },
    trLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
    th: { color: c.textSubtle, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4 },
    td: { flexDirection: "row", alignItems: "baseline" },
    rowLabel: { color: c.textMuted, fontSize: 12, fontWeight: "700" },
    mine: { color: c.text, fontSize: 17, fontWeight: "700" },
    after: { color: c.text, fontSize: 15, fontWeight: "700" },
    goal: { color: c.textMuted, fontSize: 13 },
  });
