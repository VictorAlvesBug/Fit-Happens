import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { router, Stack, useLocalSearchParams } from "expo-router";
import type { Food, ResolvedRecipe, Serving } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { defaultQuantity, QuantityEditor, type QuantityValue } from "@/components/QuantityEditor";
import { errorMessage } from "@/diaryActions";
import { rememberFoods } from "@/foodCache";
import { fmt } from "@/format";
import { deliverPickedIngredient, foodIngredient, foodServings, recipeIngredient, recipeServing } from "@/items";
import { usePalette, type Palette } from "@/theme";
import { Button } from "@/ui";

type Item = { kind: "food"; food: Food } | { kind: "recipe"; recipe: ResolvedRecipe };

/**
 * Escolhe um ingrediente (alimento ou outra receita) e a quantidade.
 * Quem abriu registra o retorno com onIngredientPicked (src/items.ts).
 */
export default function PickIngredientScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { call } = useAuth();
  const { exclude, title } = useLocalSearchParams<{ exclude?: string; title?: string }>();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Item | null>(null);
  const [value, setValue] = useState<QuantityValue | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    const rid = ++requestId.current;
    const q = encodeURIComponent(query.trim());
    const timer = setTimeout(
      async () => {
        setLoading(true);
        try {
          const [r, f] = await Promise.all([
            call<{ recipes: ResolvedRecipe[] }>(`/api/recipes?q=${q}`),
            call<{ foods: Food[] }>(`/api/foods/search?q=${q}`),
          ]);
          if (rid !== requestId.current) return;
          rememberFoods(f.foods);
          setItems([
            ...r.recipes.filter((x) => x._id !== exclude).slice(0, query.trim() ? 10 : 5).map((recipe) => ({ kind: "recipe" as const, recipe })),
            ...f.foods.map((food) => ({ kind: "food" as const, food })),
          ]);
          setError(null);
        } catch (e) {
          if (rid === requestId.current) setError(errorMessage(e));
        } finally {
          if (rid === requestId.current) setLoading(false);
        }
      },
      query.trim() ? 300 : 0,
    );
    return () => clearTimeout(timer);
  }, [query, call, exclude]);

  const servingsOf = (it: Item): Serving[] => (it.kind === "food" ? foodServings(it.food) : [recipeServing(it.recipe)]);

  const choose = (it: Item) => {
    setPicked(it);
    setValue(defaultQuantity(servingsOf(it)));
  };

  const confirm = () => {
    if (!picked || !value) return;
    deliverPickedIngredient(
      picked.kind === "food" ? foodIngredient(picked.food, value.grams, value.serving) : recipeIngredient(picked.recipe, value.grams, value.serving),
    );
    router.back();
  };

  const header = <Stack.Screen options={{ title: title ?? "Adicionar ingrediente" }} />;

  if (picked) {
    const name = picked.kind === "food" ? picked.food.name : picked.recipe.name;
    const per100g = picked.kind === "food" ? picked.food.per100g : picked.recipe.per100g;
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {header}
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
          <View>
            <Text style={s.title}>{name}</Text>
            <Text style={s.meta}>{picked.kind === "recipe" ? "Receita (pronta)" : picked.food.ownerId ? "Meu alimento" : "Nativo"}</Text>
          </View>
          <QuantityEditor per100g={per100g} servings={servingsOf(picked)} initial={value ?? { grams: 100 }} onChange={setValue} />
          <Button label={title === "Ingrediente extra" ? "Incluir no prato" : "Incluir na receita"} onPress={confirm} disabled={!value} />
          <Button label="Escolher outro" kind="link" onPress={() => setPicked(null)} />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={s.container}>
      {header}
      <TextInput
        style={s.input}
        value={query}
        onChangeText={setQuery}
        placeholder="Buscar alimento ou receita"
        placeholderTextColor={c.textMuted}
        accessibilityLabel="Buscar ingrediente"
        autoFocus
        autoCorrect={false}
        returnKeyType="search"
      />
      {loading && items.length === 0 && <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />}
      {error && <Text style={s.error}>{error}</Text>}
      {!loading && !error && items.length === 0 && (
        <Text style={s.hint}>{query.trim() ? "Nada encontrado." : "Busque pelo nome do alimento ou de uma receita sua."}</Text>
      )}
      <FlatList
        data={items}
        keyExtractor={(it) => (it.kind === "food" ? `f:${it.food._id}` : `r:${it.recipe._id}`)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable style={({ pressed }) => [s.item, pressed && { opacity: 0.6 }]} onPress={() => choose(item)} accessibilityRole="button">
            <Text style={s.name}>{item.kind === "food" ? item.food.name : item.recipe.name}</Text>
            <Text style={s.meta}>
              {item.kind === "recipe"
                ? `Receita · 1 porção = ${fmt(item.recipe.servingGrams, 0)} g · ${fmt((item.recipe.per100g.kcal * item.recipe.servingGrams) / 100, 0)} kcal/porção`
                : `${item.food.brand ? `${item.food.brand} · ` : ""}${fmt(item.food.per100g.kcal, 0)} kcal · C ${fmt(item.food.per100g.carbsTotal)} · G ${fmt(item.food.per100g.fat)} · P ${fmt(item.food.per100g.protein)} por 100 g${item.food.ownerId ? " · meu" : ""}`}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    container: { flex: 1, padding: 16, gap: 8 },
    input: { backgroundColor: c.surface, color: c.text, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, borderWidth: 1, borderColor: c.border },
    item: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
    name: { color: c.text, fontSize: 15, fontWeight: "500" },
    title: { color: c.text, fontSize: 18, fontWeight: "700" },
    meta: { color: c.textMuted, fontSize: 12, marginTop: 2 },
    hint: { color: c.textMuted, textAlign: "center", marginTop: 24 },
    error: { color: c.negative, textAlign: "center", marginTop: 12 },
  });
