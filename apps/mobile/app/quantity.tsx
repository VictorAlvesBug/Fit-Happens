import { useEffect, useMemo, useState } from "react";
import { useDiscardGuard } from "@/useDiscardGuard";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { scaleNutrients, type Food, type ResolvedRecipe } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { QualityCard } from "@/components/ItemForm";
import { ExpandedNutrients } from "@/components/ExpandedNutrients";
import { BottomPanel } from "@/components/BottomPanel";
import { AdjustIngredients, useAdjustIngredients } from "@/components/AdjustIngredients";
import { PlaceSelector } from "@/components/PlaceSelector";
import { defaultQuantity, QuantityEditor, type QuantityValue } from "@/components/QuantityEditor";
import { foodPreview, useDiary } from "@/diary";
import { errorMessage } from "@/diaryActions";
import { cachedFood } from "@/foodCache";
import { deliverFoodAdded } from "@/items";
import { dayName, foodOwner, todayISO } from "@/format";
import { useMealContext } from "@/mealContext";
import { usePalette, type Palette } from "@/theme";
import { Button, Icon, useToast } from "@/ui";
import { NavPressable } from "@/components/NavPressable";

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
  const { user, call } = useAuth();
  const { add } = useDiary();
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

  const mealContext = useMealContext(date, meal);

  // Receita: carrega a composição para o "Ajustar ingredientes" (sem conexão o botão simplesmente não aparece).
  const [fullRecipe, setFullRecipe] = useState<ResolvedRecipe | null>(null);
  useEffect(() => {
    if (params.type !== "recipe") return;
    let live = true;
    call<{ recipe: ResolvedRecipe }>(`/api/recipes/${encodeURIComponent(params.foodId)}`)
      .then((r) => live && setFullRecipe(r.recipe))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [params.type, params.foodId, call]);
  const adj = useAdjustIngredients(fullRecipe);
  useEffect(() => {
    if (initial) adj.onQuantity(initial.grams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullRecipe]);
  const launch = adj.launch;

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

  const save = async () => {
    if (!value) return;
    setSaving(true);
    setError(null);
    try {
      await add(
        {
          date,
          mealSlotId: meal,
          refId: food._id,
          type: params.type === "recipe" ? "recipe" : "food",
          ...(launch ? { grams: launch.grams, ...(launch.ingredients ? { ingredients: launch.ingredients } : {}) } : value),
        },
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
        <NavPressable
          href={{ pathname: params.type === "recipe" ? "/recipe/[id]" : "/food/[id]", params: { id: food._id, view: "1" } } as never}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Detalhes de ${food.name}`}
          style={({ pressed }) => ({ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
        >
          <Icon name="details" size={22} color={c.primary} />
        </NavPressable>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={s.name}>{food.name}</Text>
          <Text style={[s.origin, owner.mine && { color: c.primary, fontWeight: "600" }]}>{origin}</Text>
        </View>
      </View>

      <PlaceSelector date={date} meal={meal} onChangeDate={setDate} onChangeMeal={setMeal} />

      <QuantityEditor
        key={adj.quantityKey}
        per100g={adj.per100g ?? food.per100g}
        servings={adj.servingsOverride ?? food.servings}
        initial={adj.initialOverride ?? initial}
        onChange={(v) => {
          setValue(v);
          if (v) adj.onQuantity(v.grams);
        }}
        meal={mealContext}
        autoFocus={!adj.open && adj.quantityKey === "0"}
      />

      {fullRecipe && (
        <AdjustIngredients
          adj={adj}
          onReset={() => {
            adj.reset(initial.grams);
            setValue(initial);
          }}
        />
      )}

      {value && (
        <ExpandedNutrients
          n={scaleNutrients(adj.per100g ?? food.per100g, launch ? launch.grams : value.grams)}
          tags={
            params.type === "recipe" ? (
              <QualityCard readOnly recipe quality={food.quality ?? {}} note={(food as Food & { qualityNote?: string }).qualityNote} per100g={food.per100g} />
            ) : (
              <QualityCard readOnly quality={food.quality ?? {}} per100g={food.per100g} name={food.name} />
            )
          }
        />
      )}

      {error && <Text style={s.error}>{error}</Text>}
      <Button label="Adicionar" onPress={save} disabled={!value || (!!launch && !adj.valid)} busy={saving} />
    </BottomPanel>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    name: { color: c.text, fontSize: 18, fontWeight: "700" },
    origin: { color: c.textMuted, fontSize: 13 },
    error: { color: c.negative, textAlign: "center" },
  });
