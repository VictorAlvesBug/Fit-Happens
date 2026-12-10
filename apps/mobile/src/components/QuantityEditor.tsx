import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { scaleNutrients, type Nutrients, type Serving } from "@fit-happens/shared";
import { fmt, parseQuantity } from "@/format";
import { usePalette, type Palette } from "@/theme";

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
}: {
  per100g: Nutrients;
  servings: Serving[];
  initial: QuantityValue;
  onChange: (value: QuantityValue | null) => void;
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

  return (
    <View style={s.container}>
      <View style={s.row}>
        <TextInput
          style={s.input}
          value={text}
          onChangeText={(t) => {
            setText(t);
            emit(unit, t);
          }}
          keyboardType="decimal-pad"
          selectTextOnFocus
          accessibilityLabel="Campo de quantidade"
        />
        <Text style={s.unit}>{option ? option.name : "g"}</Text>
      </View>

      <View style={s.chips}>
        {[{ name: GRAMS, grams: 1 }, ...options].map((o) => {
          const selected = o.name === unit;
          return (
            <Pressable key={o.name} onPress={() => selectUnit(o.name)} style={[s.chip, selected && s.chipSelected]}>
              <Text style={[s.chipText, selected && s.chipTextSelected]}>
                {o.name === GRAMS ? "gramas" : `${o.name} (${fmt(o.grams)} g)`}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={s.preview}>
        <Macro label="kcal" value={grams == null ? "–" : fmt(preview.kcal, 0)} color={c.text} s={s} />
        <Macro label="Carb" value={grams == null ? "–" : `${fmt(preview.carbsTotal)} g`} color={c.carbs} s={s} />
        <Macro label="Gord" value={grams == null ? "–" : `${fmt(preview.fat)} g`} color={c.fat} s={s} />
        <Macro label="Prot" value={grams == null ? "–" : `${fmt(preview.protein)} g`} color={c.protein} s={s} />
      </View>
      {option && grams != null && <Text style={s.total}>Total: {fmt(grams)} g</Text>}
    </View>
  );
}

function Macro({ label, value, color, s }: { label: string; value: string; color: string; s: ReturnType<typeof styles> }) {
  return (
    <View style={s.macro}>
      <Text style={[s.macroValue, { color }]}>{value}</Text>
      <Text style={s.macroLabel}>{label}</Text>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    container: { gap: 16 },
    row: { flexDirection: "row", alignItems: "center", gap: 12 },
    input: {
      flex: 1,
      backgroundColor: c.surface,
      color: c.text,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 22,
      fontWeight: "600",
      borderWidth: 1,
      borderColor: c.border,
    },
    unit: { color: c.textMuted, fontSize: 16, maxWidth: "45%" },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: { borderRadius: 999, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, paddingVertical: 6 },
    chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
    chipText: { color: c.text },
    chipTextSelected: { color: "#FFFFFF", fontWeight: "600" },
    preview: { flexDirection: "row", backgroundColor: c.surface, borderRadius: 16, padding: 16 },
    macro: { flex: 1, alignItems: "center" },
    macroValue: { fontSize: 18, fontWeight: "700" },
    macroLabel: { color: c.textMuted, fontSize: 11, marginTop: 2 },
    total: { color: c.textMuted, textAlign: "center" },
  });
