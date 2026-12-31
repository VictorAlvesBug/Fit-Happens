import { isAborted } from "@/api";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsWide } from "@/useAppWidth";
import { PanelHandle, usePanelGesture } from "@/ui/panelGesture";
import type { Food, ResolvedRecipe, Serving } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { defaultQuantity, QuantityEditor, type QuantityValue } from "@/components/QuantityEditor";
import { errorMessage } from "@/diaryActions";
import { rememberFoods } from "@/foodCache";
import { FoodFiltersSheet, filterCount, filterQuery, recipeOrigins, wantsRecipes, type FoodFilters } from "@/components/FoodFiltersSheet";
import { dayEndISO, dayStartISO, fmt } from "@/format";
import { RECIPE_GROUP_TITLE, clearIngredientPicker, deliverPickedIngredient, foodIngredient, foodServings, onFoodScanned, rankRecipes, recipeIngredient, recipeServing, type RecipeGroupId } from "@/items";
import { ResultGroupHeader } from "@/components/ResultGroupHeader";
import { FavoriteStar } from "@/components/FavoriteStar";
import { usePalette, type Palette } from "@/theme";
import { Button, Chip, Icon, KeyboardSpacer, useToast, SkeletonRows } from "@/ui";

type Item = { kind: "food"; food: Food; group?: RecipeGroupId } | { kind: "recipe"; recipe: ResolvedRecipe; group?: RecipeGroupId };
type ListItem = Item | { header: RecipeGroupId; count: number };

type Filter = "all" | "mine" | "recipes" | "native";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Tudo" },
  { id: "mine", label: "Meus alimentos" },
  { id: "recipes", label: "Minhas receitas" },
  { id: "native", label: "Nativos" },
];

/**
 * Escolhe um ingrediente (alimento ou outra receita) e a quantidade.
 * Quem abriu registra o retorno com onIngredientPicked (src/items.ts).
 */
/** Painel que sobe de baixo (arrastar a alça para baixo fecha), com a tela anterior escurecida ao fundo. */
export default function PickIngredientPanel() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { translateY, handleProps } = usePanelGesture(() => router.back());
  const wide = useIsWide();
  // Layout largo (web): janela no meio da tela, com o fundo escurecido.
  if (wide)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: c.overlay }}>
        <Pressable style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => router.back()} accessibilityLabel="Fechar" />
        <View style={{ width: 560, maxWidth: "100%", height: Math.min(640, windowHeight - 80), backgroundColor: c.background, borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: c.border }}>
          <PickIngredientScreen />
        </View>
      </View>
    );
  return (
    <View style={{ flex: 1, backgroundColor: c.overlay }}>
      <Pressable style={{ flex: 1 }} onPress={() => router.back()} accessibilityLabel="Fechar" />
      {/* Mesma altura máxima dos outros painéis (600); com o teclado aberto o painel encolhe e sobe. */}
      <Animated.View
        style={{
          height: Math.min(600, windowHeight - insets.top - 80),
          flexShrink: 1,
          transform: [{ translateY }],
          backgroundColor: c.background,
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          overflow: "hidden",
        }}
      >
        <PanelHandle handleProps={handleProps} />
        <PickIngredientScreen />
      </Animated.View>
      <KeyboardSpacer minus={insets.bottom} />
    </View>
  );
}

function PickIngredientScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { call } = useAuth();
  const toast = useToast();
  const { exclude, title } = useLocalSearchParams<{ exclude?: string; title?: string }>();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Item | null>(null);
  const [value, setValue] = useState<QuantityValue | null>(null);
  const requestId = useRef(0);
  // Última porção usada de cada alimento (lançada ou como ingrediente).
  const lastUsed = useRef<Record<string, QuantityValue>>({});
  // Filtros de origem e data de criação (o dono já é escolhido nas abas Tudo / Meus / Nativos).
  const [filters, setFilters] = useState<FoodFilters>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const nFilters = filterCount(filters);
  const foodQ = filterQuery(filters, dayStartISO, dayEndISO);
  const recipeQ = filterQuery({ from: filters.from, to: filters.to, origins: recipeOrigins(filters) }, dayStartISO, dayEndISO);

  useEffect(() => {
    const rid = ++requestId.current;
    // Respostas de buscas antigas são ignoradas pelo número do pedido (não cancelamos o pedido na rede:
    // cancelar derrubava a conexão compartilhada e as buscas seguintes falhavam com "Sem conexão").
    const opt = {};
    const q = encodeURIComponent(query.trim());
    const timer = setTimeout(
      async () => {
        setLoading(true);
        try {
          const wantRecipes = (filter === "all" || filter === "recipes") && wantsRecipes(filters); // só TACO, TBCA etc. marcados: receitas não entram
          const wantFoods = filter !== "recipes";
          const [r, f] = await Promise.all([
            wantRecipes ? call<{ recipes: ResolvedRecipe[] }>(`/api/recipes?q=${q}${recipeQ ? `&${recipeQ}` : ""}`, opt) : Promise.resolve({ recipes: [] as ResolvedRecipe[] }),
            wantFoods ? call<{ foods: Food[]; lastUsed?: Record<string, QuantityValue> }>(`/api/foods/search?q=${q}${filter === "mine" ? "&mine=1" : ""}${foodQ ? `&${foodQ}` : ""}`, opt) : Promise.resolve({ foods: [] as Food[], lastUsed: {} as Record<string, QuantityValue> }),
          ]);
          if (rid !== requestId.current) return;
          rememberFoods(f.foods);
          lastUsed.current = { ...lastUsed.current, ...(f.lastUsed ?? {}) };
          const foods = filter === "native" ? f.foods.filter((x) => !x.ownerId) : filter === "mine" ? f.foods.filter((x) => !!x.ownerId) : f.foods;
          const recipes = r.recipes.filter((x) => x._id !== exclude);
          const limit = filter === "recipes" ? 50 : query.trim() ? 10 : 5;
          // Com texto: receitas pelo nome (começo, depois meio) e, em outro grupo, pelos ingredientes.
          const ranked = query.trim() ? rankRecipes(recipes, query) : null;
          const recipeItems: Item[] = ranked
            ? [...ranked.byName.map((recipe) => ({ kind: "recipe" as const, recipe, group: "name" as const })), ...ranked.byIngredient.map((recipe) => ({ kind: "recipe" as const, recipe, group: "ingredient" as const }))].slice(0, limit)
            : recipes.slice(0, limit).map((recipe) => ({ kind: "recipe" as const, recipe }));
          // Alimentos primeiro; depois as receitas (pelo nome e, por fim, pelos ingredientes).
          setItems([
            ...foods.map((food) => ({ kind: "food" as const, food, ...(filter === "all" && query.trim() ? { group: "foods" as const } : {}) })),
            ...recipeItems,
          ]);
          setError(null);
        } catch (e) {
          if (rid === requestId.current && !isAborted(e)) setError(errorMessage(e));
        } finally {
          if (rid === requestId.current) setLoading(false);
        }
      },
      query.trim() ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [query, filter, call, exclude, foodQ, recipeQ, filters.origins]);

  const [closedGroups, setClosedGroups] = useState<Partial<Record<RecipeGroupId, boolean>>>({});
  const listData = useMemo<ListItem[]>(() => {
    const counts = { foods: 0, name: 0, ingredient: 0 };
    for (const it of items) if (it.group) counts[it.group]++;
    const seen = new Set<RecipeGroupId>();
    const out: ListItem[] = [];
    for (const it of items) {
      const g = it.group;
      if (g && !seen.has(g)) {
        seen.add(g);
        out.push({ header: g, count: counts[g] });
      }
      if (!g || !closedGroups[g]) out.push(it);
    }
    return out;
  }, [items, closedGroups]);

  const servingsOf = (it: Item): Serving[] => (it.kind === "food" ? foodServings(it.food) : [recipeServing(it.recipe)]);

  const startQuantity = (it: Item): QuantityValue => (it.kind === "food" ? lastUsed.current[it.food._id] : undefined) ?? defaultQuantity(servingsOf(it));
  const choose = (it: Item) => {
    setPicked(it);
    setValue(startQuantity(it));
  };

  // Alimento lido pela câmera vira a escolha.
  useEffect(() => () => onFoodScanned(null), []);
  const scan = () => {
    onFoodScanned((food) => choose({ kind: "food", food }));
    router.push({ pathname: "/scan", params: { pick: "1" } });
  };

  // Ao sair da busca, ninguém mais recebe os ingredientes.
  useEffect(() => () => clearIngredientPicker(), []);

  /** Inclui o ingrediente e continua na busca (com o texto limpo), para escolher o próximo. */
  const include = (it: Item, v: QuantityValue) => {
    deliverPickedIngredient(it.kind === "food" ? foodIngredient(it.food, v.grams, v.serving) : recipeIngredient(it.recipe, v.grams, v.serving));
    toast({ message: `${it.kind === "food" ? it.food.name : it.recipe.name} ${title === "Ingrediente extra" ? "incluído no prato" : "incluído na receita"}` });
    setQuery("");
    setPicked(null);
  };

  const confirm = () => {
    if (!picked || !value) return;
    include(picked, value);
  };

  const header = <Text style={{ fontSize: 18, fontWeight: "700", color: c.text, paddingHorizontal: 16, paddingBottom: 6 }}>{title ?? "Adicionar ingrediente"}</Text>;

  if (picked) {
    const name = picked.kind === "food" ? picked.food.name : picked.recipe.name;
    const per100g = picked.kind === "food" ? picked.food.per100g : picked.recipe.per100g;
    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {header}
        <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {/* Lupa com papel: abre os detalhes do item antes de incluir. */}
            <Pressable
              onPress={() =>
                router.push({
                  pathname: picked.kind === "recipe" ? "/recipe/[id]" : "/food/[id]",
                  params: { id: picked.kind === "recipe" ? picked.recipe._id : picked.food._id, view: "1" },
                } as never)
              }
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Detalhes de ${name}`}
              style={({ pressed }) => ({ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
            >
              <Icon name="details" size={22} color={c.primary} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={s.title}>{name}</Text>
              <Text style={s.meta}>{picked.kind === "recipe" ? "Receita (pronta)" : picked.food.ownerId ? "Meu alimento" : "Nativo"}</Text>
            </View>
          </View>
          <QuantityEditor per100g={per100g} servings={servingsOf(picked)} initial={value ?? { grams: 100 }} onChange={setValue} autoFocus />
          <Button label={title === "Ingrediente extra" ? "Incluir no prato" : "Incluir na receita"} onPress={confirm} disabled={!value} />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={s.container}>
      {header}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <View style={{ flex: 1, justifyContent: "center" }}>
        <TextInput
          style={[s.input, { paddingRight: loading ? 72 : 40 }]}
          value={query}
          onChangeText={setQuery}
          placeholder="Buscar alimento ou receita"
          placeholderTextColor={c.textMuted}
          accessibilityLabel="Buscar ingrediente"
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
        />
        {loading && <ActivityIndicator size="small" color={c.primary} accessibilityLabel="Buscando" style={{ position: "absolute", right: query ? 44 : 12 }} />}
        {!!query && (
          <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="Limpar busca" style={{ position: "absolute", right: 8, width: 32, height: 32, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={16} color={c.textMuted} />
          </Pressable>
        )}
      </View>
        <Pressable
          onPress={() => setFiltersOpen(true)}
          style={s.scan}
          accessibilityRole="button"
          accessibilityLabel={nFilters ? `Filtros, ${nFilters} ligados` : "Filtros"}
        >
          <Icon name="filter" size={22} color={nFilters ? c.primary : c.text} />
        </Pressable>
        <Pressable onPress={scan} style={s.scan} accessibilityRole="button" accessibilityLabel="Escanear código de barras">
          <Icon name="barcode" size={22} color={c.text} />
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 6, paddingVertical: 6, alignItems: "center" }} keyboardShouldPersistTaps="handled">
        {FILTERS.map((f) => (
          <Chip key={f.id} compact label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </ScrollView>
      <FoodFiltersSheet
        visible={filtersOpen}
        value={filters}
        recipes={filter === "recipes"}
        onClose={() => setFiltersOpen(false)}
        onApply={(f) => {
          setFilters(f);
          setFiltersOpen(false);
        }}
      />
      {loading && items.length === 0 && <SkeletonRows count={5} />}
      {error && <Text style={s.error}>{error}</Text>}
      {!loading && !error && items.length === 0 && (
        <Text style={s.hint}>{query.trim() ? "Nada encontrado." : filter === "recipes" ? "Você ainda não tem receitas." : filter === "mine" ? "Você ainda não cadastrou alimentos." : "Busque pelo nome do alimento ou de uma receita sua."}</Text>
      )}
      <FlatList
        data={listData}
        keyExtractor={(it) => ("header" in it ? `h:${it.header}` : it.kind === "food" ? `f:${it.food._id}` : `r:${it.recipe._id}`)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: entry }) => {
          if ("header" in entry) {
            return (
              <ResultGroupHeader
                title={RECIPE_GROUP_TITLE[entry.header]}
                count={entry.count}
                open={!closedGroups[entry.header]}
                onToggle={() => setClosedGroups((cur) => ({ ...cur, [entry.header]: !cur[entry.header] }))}
              />
            );
          }
          const item = entry;
          return (
          <View style={s.itemRow}>
          <Pressable style={({ pressed }) => [s.item, { flex: 1 }, pressed && { opacity: 0.6 }]} onPress={() => choose(item)} accessibilityRole="button">
            <Text style={s.name}>{item.kind === "food" ? item.food.name : item.recipe.name}</Text>
            <Text style={s.meta}>
              {item.kind === "recipe"
                ? `Receita · 1 porção = ${fmt(item.recipe.servingGrams, 0)} g · ${fmt((item.recipe.per100g.kcal * item.recipe.servingGrams) / 100, 0)} kcal/porção`
                : `${item.food.brand ? `${item.food.brand} · ` : ""}${fmt(item.food.per100g.kcal, 0)} kcal · C ${fmt(item.food.per100g.carbsTotal)} · G ${fmt(item.food.per100g.fat)} · P ${fmt(item.food.per100g.protein)} por 100 g${item.food.ownerId ? " · meu" : ""}`}
            </Text>
          </Pressable>
          <FavoriteStar id={item.kind === "food" ? item.food._id : item.recipe._id} name={item.kind === "food" ? item.food.name : item.recipe.name} />
          <Pressable
            onPress={() => include(item, startQuantity(item))}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`Incluir ${item.kind === "food" ? item.food.name : item.recipe.name}`}
            style={({ pressed }) => [s.plus, pressed && { opacity: 0.5 }]}
          >
            <Icon name="plus" size={22} color={c.primary} />
          </Pressable>
          </View>
          );
        }}
      />
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    container: { flex: 1, padding: 16, gap: 8 },
    input: { backgroundColor: c.surface, color: c.text, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, borderWidth: 1, borderColor: c.border },
    scan: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, alignItems: "center", justifyContent: "center" },
    itemRow: { flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
    item: { paddingVertical: 12 },
    plus: { width: 44, height: 44, marginLeft: 4, borderRadius: 22, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" },
    name: { color: c.text, fontSize: 15, fontWeight: "500" },
    title: { color: c.text, fontSize: 18, fontWeight: "700" },
    meta: { color: c.textMuted, fontSize: 12, marginTop: 2 },
    hint: { color: c.textMuted, textAlign: "center", marginTop: 24 },
    error: { color: c.negative, textAlign: "center", marginTop: 12 },
  });
