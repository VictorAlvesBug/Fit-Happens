import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { quickKcal, type QuickMacros } from "@fit-happens/shared";
import { fmt } from "@/format";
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

const show = (n: number) => (n ? fmt(n, 1) : "");

/**
 * Campos da adição rápida: descrição, Carboidratos, Gorduras e Proteínas. As calorias
 * são sempre calculadas (4/9/4). Lançamentos antigos com álcool guardam esse valor,
 * que não aparece como campo.
 * Emite null enquanto algum campo é inválido ou todos estão zerados.
 */
export function QuickEditor({ initial, onChange }: { initial?: Partial<QuickValue>; onChange: (value: QuickValue | null) => void }) {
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

  const field = (key: keyof typeof texts, label: string, a11y: string) => (
    <View style={s.macroField}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        style={[s.input, s.macroInput, parsed[key] == null && { borderColor: c.negative }]}
        value={texts[key]}
        onChangeText={(t) => setField(key, t)}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={c.textSubtle}
        selectTextOnFocus
        accessibilityLabel={a11y}
      />
    </View>
  );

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

      <View style={s.row}>
        {field("carbs", "Carboidratos (g)", "Carboidratos em gramas")}
        {field("fat", "Gorduras (g)", "Gorduras em gramas")}
        {field("protein", "Proteínas (g)", "Proteínas em gramas")}
      </View>

      <View style={{ gap: 4 }}>
        <Text style={s.label}>Calorias</Text>
        <View style={s.kcalBox}>
          <Text style={s.kcal}>{kcal == null ? "– kcal" : `${fmt(kcal, 0)} kcal`}</Text>
          <Text style={s.kcalHint}>calculado pelos macros</Text>
        </View>
        <Text style={s.hint}>
          4 kcal/g de carboidratos e proteínas · 9 kcal/g de gorduras{alcohol ? " · 7 kcal/g de álcool (lançamento antigo)" : ""}.
        </Text>
      </View>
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
    row: { flexDirection: "row", gap: 8 },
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
