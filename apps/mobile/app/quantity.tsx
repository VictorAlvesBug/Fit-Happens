import { useEffect, useMemo, useState } from "react";
import { useDiscardGuard } from "@/useDiscardGuard";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { goalsAt, scaleNutrients, type Nutrients } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { BottomPanel, usePanelExpanded } from "@/components/BottomPanel";
import { PlaceSelector } from "@/components/PlaceSelector";
import { defaultQuantity, QuantityEditor, type QuantityValue } from "@/components/QuantityEditor";
import { foodPreview, useDiary } from "@/diary";
import { errorMessage } from "@/diaryActions";
import { cachedFood } from "@/foodCache";
import { deliverFoodAdded } from "@/items";
import { dayName, entryNutrients, fmt, foodOwner, todayISO } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { Button, Icon, useToast } from "@/ui";

/**
 * Quantidade de um alimento escolhido na busca (ou lido pela câmera), antes de
 * lançar: porção, quantidade, prévia dos macros, refeição e dia.
 * Vindo dos recentes, abre com a última quantidade usada.
 */
export default function QuantityScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const params = useLocalSearchParams<{
    foodId: string;
    date: string;
    meal: string;
    grams?: string;
    servingName?: string;
    servingQty?: string;
    /** "recipe" quando veio da aba Minhas Receitas. */
    type?: string;
  }>();
  const { user } = useAuth();
  const { add, entriesByDate, load } = useDiary();
  const toast = useToast();
  const food = cachedFood(params.foodId);
  const [initial] = useState<QuantityValue | null>(() => {
    if (!food) return null;
    const grams = Number(params.grams);
    if (grams > 0) {
      const qty = Number(params.servingQty);
      return params.servingName && qty > 0 ? { grams, serving: { name: params.servingName, quantity: qty } } : { grams };
    }
    return defaultQuantity(food.servings);
  });
  const [value, setValue] = useState<QuantityValue | null>(initial);
  const [date, setDate] = useState(params.date);
  const [meal, setMeal] = useState(params.meal);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const allowLeaving = useDiscardGuard(
    () => !!value && !!initial && (value.grams !== initial.grams || JSON.stringify(value.serving) !== JSON.stringify(initial.serving)),
  );

  useEffect(() => {
    void load(date);
  }, [date, load]);

  if (!food || !initial) {
    return (
      <BottomPanel>
        <Text style={s.error}>Alimento não encontrado. Volte e busque de novo.</Text>
        <Button label="Voltar" kind="link" onPress={() => router.back()} />
      </BottomPanel>
    );
  }

  const slot = user?.settings.mealSlots.find((m) => m.id === meal);
  const owner = foodOwner(food, user);
  const origin = [owner.label, food.source === "taco" ? "TACO" : food.brand].filter(Boolean).join(" · ");

  /** "Almoço fica 642 / 700", quando a refeição tem meta de calorias. */
  const mealAfter = (kcal: number | null) => {
    const goal = user ? goalsAt(user.settings, date).mealGoals[meal]?.kcal : undefined;
    const entries = entriesByDate[date];
    if (!slot || goal == null || !entries || kcal == null) return null;
    const consumed = entries.filter((e) => e.mealSlotId === meal).reduce((sum, e) => sum + entryNutrients(e).kcal, 0);
    return `${slot.name} fica ${fmt(consumed + kcal, 0)} / ${fmt(goal, 0)}`;
  };

  const save = async () => {
    if (!value) return;
    setSaving(true);
    setError(null);
    try {
      await add(
        { date, mealSlotId: meal, refId: food._id, type: params.type === "recipe" ? "recipe" : "food", ...value },
        params.type === "recipe" ? undefined : foodPreview(food),
      );
      toast({ message: `${food.name} adicionado em ${slot?.name ?? "refeição"}${date !== todayISO() ? ` de ${dayName(date)}` : ""}` });
      // Volta para a busca (que limpa o texto) para lançar o próximo; sem busca atrás, vai para o Diário.
      deliverFoodAdded();
      allowLeaving();
      if (router.canGoBack()) router.back();
      else router.dismissTo("/");
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  };

  return (
    <BottomPanel>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        {/* Lupa com papel: abre os detalhes do item antes de lançar. */}
        <Pressable
          onPress={() => router.push({ pathname: params.type === "recipe" ? "/recipe/[id]" : "/food/[id]", params: { id: food._id, view: "1" } } as never)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Detalhes de ${food.name}`}
          style={({ pressed }) => ({ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
        >
          <Icon name="details" size={22} color={c.primary} />
        </Pressable>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={s.name}>{food.name}</Text>
          <Text style={[s.origin, owner.mine && { color: c.primary, fontWeight: "600" }]}>{origin}</Text>
        </View>
      </View>

      <QuantityEditor per100g={food.per100g} servings={food.servings} initial={initial} onChange={setValue} aside={mealAfter} />

      {value && <ExpandedNutrients per100g={food.per100g} grams={value.grams} />}

      <PlaceSelector date={date} meal={meal} onChangeDate={setDate} onChangeMeal={setMeal} />

      {error && <Text style={s.error}>{error}</Text>}
      <Button label="Adicionar" onPress={save} disabled={!value} busy={saving} />
    </BottomPanel>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    name: { color: c.text, fontSize: 18, fontWeight: "700" },
    origin: { color: c.textMuted, fontSize: 13 },
    error: { color: c.negative, textAlign: "center" },
  });

/** Aparece quando o painel é puxado para cima: todos os nutrientes da quantidade escolhida. */
function ExpandedNutrients({ per100g, grams }: { per100g: Nutrients; grams: number }) {
  const c = usePalette();
  const expanded = usePanelExpanded();
  if (!expanded) {
    return <Text style={{ fontSize: 12, color: c.textSubtle, textAlign: "center" }}>Puxe para cima para ver todos os nutrientes</Text>;
  }
  const n = scaleNutrients(per100g, grams);
  const rows: [string, number | null | undefined, string][] = [
    ["Calorias", n.kcal, "kcal"], ["Carboidratos", n.carbsTotal, "g"], ["Fibras", n.fiber, "g"], ["Açúcares", n.sugars, "g"],
    ["Gorduras", n.fat, "g"], ["Saturada", n.saturatedFat, "g"], ["Trans", n.transFat, "g"], ["Proteínas", n.protein, "g"],
    ["Sódio", n.sodiumMg, "mg"], ["Potássio", n.potassiumMg, "mg"], ["Cálcio", n.calciumMg, "mg"], ["Ferro", n.ironMg, "mg"],
    ["Colesterol", n.cholesterolMg, "mg"], ["Vitamina C", n.vitaminCMg, "mg"],
  ];
  return (
    <View style={{ gap: 6 }}>
      {rows.filter(([, v]) => v != null).map(([label, v, unit]) => (
        <View key={label} style={{ flexDirection: "row", alignItems: "flex-end" }}>
          <Text style={{ color: c.textMuted, fontSize: 14 }}>{label}</Text>
          {/* Linha pontilhada entre o nome e o valor, para a leitura acompanhar a linha. */}
          <View style={{ flex: 1, height: 1, overflow: "hidden", marginHorizontal: 8, alignSelf: "flex-end", marginBottom: 5 }}>
            <View style={{ height: 3, borderWidth: 1, borderStyle: "dotted", borderColor: c.textSubtle, borderRadius: 1 }} />
          </View>
          <Text style={{ color: c.text, fontSize: 14, fontWeight: "600" }}>{fmt(v!, 1)} {unit}</Text>
        </View>
      ))}
    </View>
  );
}
