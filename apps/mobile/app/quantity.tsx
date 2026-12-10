import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth";
import { defaultQuantity, QuantityEditor, type QuantityValue } from "@/components/QuantityEditor";
import { useDiary } from "@/diary";
import { cachedFood } from "@/foodCache";
import { dayLabel } from "@/format";
import { usePalette, type Palette } from "@/theme";

/** Quantidade de um alimento escolhido na busca, antes de lançar. */
export default function QuantityScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { foodId, date, meal } = useLocalSearchParams<{ foodId: string; date: string; meal: string }>();
  const { user } = useAuth();
  const { add } = useDiary();
  const food = cachedFood(foodId);
  const [value, setValue] = useState<QuantityValue | null>(() => (food ? defaultQuantity(food.servings) : null));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mealName = user?.settings.mealSlots.find((m) => m.id === meal)?.name ?? "";

  if (!food) {
    return <Text style={[s.error, { margin: 24 }]}>Alimento não encontrado. Volte e busque de novo.</Text>;
  }

  const save = async () => {
    if (!value) return;
    setSaving(true);
    setError(null);
    try {
      await add({ date, mealSlotId: meal, refId: food._id, ...value });
      router.dismissTo("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: "Quantidade" }} />
      <Text style={s.name}>{food.name}</Text>
      {food.brand && <Text style={s.meta}>{food.brand}</Text>}
      <Text style={s.meta}>
        {mealName} · {dayLabel(date)}
      </Text>

      <QuantityEditor per100g={food.per100g} servings={food.servings} initial={value ?? { grams: 100 }} onChange={setValue} />

      {error && <Text style={s.error}>{error}</Text>}
      <Pressable
        style={({ pressed }) => [s.button, (!value || saving) && s.disabled, pressed && { opacity: 0.8 }]}
        onPress={save}
        disabled={!value || saving}
        accessibilityRole="button"
      >
        {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={s.buttonText}>Adicionar</Text>}
      </Pressable>
    </ScrollView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    container: { padding: 16, gap: 12 },
    name: { color: c.text, fontSize: 20, fontWeight: "700" },
    meta: { color: c.textMuted },
    error: { color: c.negative, textAlign: "center" },
    button: { backgroundColor: c.primary, borderRadius: 12, paddingVertical: 16, alignItems: "center", marginTop: 8 },
    disabled: { opacity: 0.5 },
    buttonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  });
