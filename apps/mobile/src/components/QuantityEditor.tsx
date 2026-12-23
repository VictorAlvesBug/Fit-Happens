import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, TextInput as RNTextInput, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { scaleNutrients, type Nutrients, type Serving } from "@fit-happens/shared";
import { fmt, parseQuantity } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { Chip } from "@/ui";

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
  aside,
  autoFocus,
}: {
  per100g: Nutrients;
  servings: Serving[];
  initial: QuantityValue;
  onChange: (value: QuantityValue | null) => void;
  /** Texto ao lado das calorias (ex.: "Almoço fica 642 / 700"), a partir das kcal da prévia. */
  aside?: (kcal: number | null) => string | null;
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
  const side = aside?.(grams == null ? null : preview.kcal);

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

      <View style={s.preview}>
        <View style={s.kcalRow}>
          <Text style={s.kcal}>{grams == null ? "– kcal" : `${fmt(preview.kcal, 0)} kcal`}</Text>
          {side ? <Text style={s.aside}>{side}</Text> : option && grams != null ? <Text style={s.aside}>{fmt(grams)} g</Text> : null}
        </View>
        <View style={s.macros}>
          <Macro label="Carboidratos" value={value(preview.carbsTotal)} s={s} />
          <Macro label="Gorduras" value={value(preview.fat)} s={s} />
          <Macro label="Proteínas" value={value(preview.protein)} s={s} />
        </View>
      </View>
    </View>
  );
}

function Macro({ label, value, s }: { label: string; value: string; s: ReturnType<typeof styles> }) {
  return (
    <View style={s.macro}>
      <Text style={s.macroLabel}>{label}</Text>
      <Text style={s.macroValue}>{value}</Text>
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
    preview: { borderWidth: 1, borderColor: c.border, borderRadius: 14, padding: 12, gap: 8 },
    kcalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 },
    kcal: { color: c.text, fontSize: 22, fontWeight: "700" },
    aside: { color: c.textMuted, fontSize: 12, flexShrink: 1, textAlign: "right" },
    macros: { flexDirection: "row", gap: 8 },
    macro: { flex: 1 },
    macroLabel: { color: c.textMuted, fontSize: 12 },
    macroValue: { color: c.text, fontSize: 15, fontWeight: "700" },
  });
