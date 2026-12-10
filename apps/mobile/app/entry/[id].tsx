import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth";
import { QuantityEditor, type QuantityValue } from "@/components/QuantityEditor";
import { useDiary } from "@/diary";
import { cachedFood } from "@/foodCache";
import { addDays, dayLabel, todayISO } from "@/format";
import { usePalette, type Palette } from "@/theme";

/**
 * Item lançado: editar quantidade, mover ou copiar para outra refeição/dia e excluir.
 */
export default function EntryScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { findEntry, update, remove, copy } = useDiary();
  const entry = findEntry(id);
  const [value, setValue] = useState<QuantityValue | null>(
    entry ? { grams: entry.grams, ...(entry.serving ? { serving: entry.serving } : {}) } : null,
  );
  const [targetDate, setTargetDate] = useState(entry?.date ?? todayISO());
  const [targetMeal, setTargetMeal] = useState(entry?.mealSlotId ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!entry || !user) {
    return <Text style={[s.error, { margin: 24 }]}>Lançamento não encontrado.</Text>;
  }

  // Porções vêm do alimento, se ele estiver no cache da busca; senão só a porção salva.
  const servings = cachedFood(entry.refId)?.servings ?? [];
  const meals = [...user.settings.mealSlots].sort((a, b) => a.order - b.order);
  const dates = [...new Set([entry.date, addDays(entry.date, -1), addDays(entry.date, 1), todayISO()])].sort();
  const sameTarget = targetDate === entry.date && targetMeal === entry.mealSlotId;
  const quantityChanged =
    value != null && (value.grams !== entry.grams || JSON.stringify(value.serving) !== JSON.stringify(entry.serving));

  const run = async (label: string, action: () => Promise<unknown>) => {
    setBusy(label);
    setError(null);
    try {
      await action();
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(null);
    }
  };

  const save = () =>
    run("save", () => update(entry._id, { grams: value!.grams, serving: value!.serving ?? null }));
  const move = () =>
    run("move", () =>
      update(entry._id, {
        date: targetDate,
        mealSlotId: targetMeal,
        ...(quantityChanged ? { grams: value!.grams, serving: value!.serving ?? null } : {}),
      }),
    );
  const duplicate = () => run("copy", () => copy([entry._id], { date: targetDate, mealSlotId: targetMeal }));
  const confirmDelete = () =>
    Alert.alert("Excluir item?", entry.snapshot.name, [
      { text: "Cancelar", style: "cancel" },
      { text: "Excluir", style: "destructive", onPress: () => run("delete", () => remove(entry._id)) },
    ]);

  return (
    <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
      <Text style={s.name}>{entry.snapshot.name}</Text>

      <QuantityEditor
        per100g={entry.snapshot.per100g}
        servings={servings}
        initial={{ grams: entry.grams, ...(entry.serving ? { serving: entry.serving } : {}) }}
        onChange={setValue}
      />
      <Button label="Salvar quantidade" onPress={save} disabled={!quantityChanged || !!busy} loading={busy === "save"} s={s} c={c} />

      <Text style={s.section}>Mover ou copiar para</Text>
      <View style={s.chips}>
        {dates.map((d) => (
          <Chip key={d} label={dayLabel(d)} selected={d === targetDate} onPress={() => setTargetDate(d)} s={s} />
        ))}
      </View>
      <View style={s.chips}>
        {meals.map((m) => (
          <Chip key={m.id} label={m.name} selected={m.id === targetMeal} onPress={() => setTargetMeal(m.id)} s={s} />
        ))}
      </View>
      <View style={s.row}>
        <Button label="Mover" onPress={move} disabled={sameTarget || !value || !!busy} loading={busy === "move"} s={s} c={c} outline />
        <Button label="Copiar" onPress={duplicate} disabled={!!busy} loading={busy === "copy"} s={s} c={c} outline />
      </View>

      {error && <Text style={s.error}>{error}</Text>}
      <Pressable onPress={confirmDelete} disabled={!!busy} style={s.delete} accessibilityRole="button">
        {busy === "delete" ? <ActivityIndicator color={c.negative} /> : <Text style={s.deleteText}>Excluir item</Text>}
      </Pressable>
    </ScrollView>
  );
}

function Chip({ label, selected, onPress, s }: { label: string; selected: boolean; onPress: () => void; s: ReturnType<typeof styles> }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, selected && s.chipSelected]}>
      <Text style={[s.chipText, selected && s.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function Button({
  label,
  onPress,
  disabled,
  loading,
  outline,
  s,
  c,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  outline?: boolean;
  s: ReturnType<typeof styles>;
  c: Palette;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [s.button, outline && s.buttonOutline, disabled && s.disabled, pressed && { opacity: 0.8 }]}
    >
      {loading ? (
        <ActivityIndicator color={outline ? c.primary : "#FFFFFF"} />
      ) : (
        <Text style={[s.buttonText, outline && { color: c.primary }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    container: { padding: 16, gap: 12 },
    name: { color: c.text, fontSize: 20, fontWeight: "700" },
    section: { color: c.textMuted, fontWeight: "600", marginTop: 12 },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: { borderRadius: 999, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12, paddingVertical: 6 },
    chipSelected: { backgroundColor: c.primary, borderColor: c.primary },
    chipText: { color: c.text },
    chipTextSelected: { color: "#FFFFFF", fontWeight: "600" },
    row: { flexDirection: "row", gap: 12 },
    button: { flex: 1, backgroundColor: c.primary, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
    buttonOutline: { backgroundColor: "transparent", borderWidth: 1, borderColor: c.primary },
    disabled: { opacity: 0.4 },
    buttonText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
    error: { color: c.negative, textAlign: "center" },
    delete: { alignItems: "center", paddingVertical: 16, marginTop: 8 },
    deleteText: { color: c.negative, fontWeight: "600" },
  });
