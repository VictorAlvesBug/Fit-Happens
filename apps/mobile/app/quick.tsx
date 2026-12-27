import { useMemo, useState } from "react";
import { useDiscardGuard } from "@/useDiscardGuard";
import { StyleSheet, Text } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "@/auth";
import { BottomPanel } from "@/components/BottomPanel";
import { PlaceSelector } from "@/components/PlaceSelector";
import { QuickEditor, type QuickValue } from "@/components/QuickEditor";
import { useDiary } from "@/diary";
import { useMealContext } from "@/mealContext";
import { errorMessage } from "@/diaryActions";
import { dayName } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { Button, useToast } from "@/ui";

/** Adição rápida: lança só os macros, sem cadastrar alimento. */
export default function QuickAddScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const params = useLocalSearchParams<{ date: string; meal: string }>();
  const { user } = useAuth();
  const { add } = useDiary();
  const toast = useToast();
  const [value, setValue] = useState<QuickValue | null>(null);
  const [date, setDate] = useState(params.date);
  const [meal, setMeal] = useState(params.meal);
  const mealContext = useMealContext(date, meal);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const allowLeaving = useDiscardGuard(() => !!value && (!!value.name || value.carbs > 0 || value.fat > 0 || value.protein > 0 || (value.alcohol ?? 0) > 0));

  const save = async () => {
    if (!value) return;
    setSaving(true);
    setError(null);
    try {
      const { name, ...macros } = value;
      await add({ type: "quick", date, mealSlotId: meal, ...(name ? { name } : {}), ...macros });
      if (date !== params.date) {
        const slot = user?.settings.mealSlots.find((m) => m.id === meal);
        toast({ message: `Adicionado em ${slot?.name ?? "refeição"} de ${dayName(date)}` });
      }
      allowLeaving();
      router.dismissTo("/");
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  return (
    <BottomPanel>
      <Text style={s.title} accessibilityRole="header">
        Adição rápida
      </Text>
      <QuickEditor onChange={setValue} meal={mealContext} />
      <PlaceSelector date={date} meal={meal} onChangeDate={setDate} onChangeMeal={setMeal} />
      {error && <Text style={s.error}>{error}</Text>}
      <Button label="Adicionar" onPress={save} disabled={!value} busy={saving} />
    </BottomPanel>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    title: { color: c.text, fontSize: 18, fontWeight: "700" },
    error: { color: c.negative, textAlign: "center" },
  });
