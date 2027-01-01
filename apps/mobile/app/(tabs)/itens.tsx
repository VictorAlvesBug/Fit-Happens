import { SelectionHeader } from "@/components/SelectionHeader";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { router, useFocusEffect, useNavigation, type Href } from "expo-router";
import { NavPressable } from "@/components/NavPressable";
import { useHasDraft, usePendingDrafts } from "@/useFormDraft";
import { SafeAreaView } from "react-native-safe-area-context";
import { scaleNutrients, type Food, type Nutrients, type ResolvedRecipe } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { errorMessage } from "@/diaryActions";
import { rememberFoods } from "@/foodCache";
import { createdDate, dayEndISO, dayStartISO, editedDate, fmt, todayISO } from "@/format";
import { RECIPE_GROUP_TITLE, cardPortion, foodIngredient, normalizeText, rankRecipes, recipeIngredient, setRecipeDraft, type RecipeGroupId } from "@/items";
import { ResultGroupHeader } from "@/components/ResultGroupHeader";
import { FavoriteStar } from "@/components/FavoriteStar";
import { usePalette, type Palette } from "@/theme";
import { Checkbox } from "@/components/DiarySheets";
import { SelectionBar } from "@/components/SelectionBar";
import { setItemsSelecting } from "@/itemsSelection";
import { useUpdateSettings } from "@/settings";
import { LaunchFavoriteMealSheet, ManageFavoriteMealSheet, MealFilterSheet, useFavoriteMealLine } from "@/components/FavoriteMealSheets";
import { appliesTo, useFavoriteMeals } from "@/favoriteMeals";
import type { FavoriteMeal } from "@fit-happens/shared";
import { Button, Icon, Sheet, useToast, SkeletonRows, anchorFromEvent, type Anchor } from "@/ui";
import { FoodFiltersSheet, MY_FOOD_ORIGINS, filterCount, filterQuery, type FoodFilters } from "@/components/FoodFiltersSheet";
import { ItemSortSheet } from "@/components/ItemSortSheet";
import { DEFAULT_SORT, loadItemsView, saveItemsView, sortQuery, type ItemsSort } from "@/itemsView";

type Tab = "foods" | "recipes" | "meals";
const TAB_ORDER: Tab[] = ["foods", "recipes", "meals"];

/**
 * Meus itens: "Meus Alimentos" e "Minhas Receitas", com busca. Tocar abre a
 * edição; segurar seleciona (Favoritar, Criar cópia, Agrupar e Excluir na barra de ações, com Desfazer).
 */
export default function ItensScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { call, user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("foods");
  const pending = usePendingDrafts();
  const hasDraft = useHasDraft(tab === "foods" ? "food:new" : "recipe:new");
  const [query, setQuery] = useState("");
  const [foods, setFoods] = useState<Food[] | null>(null);
  const [recipes, setRecipes] = useState<ResolvedRecipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Ordem e filtros (guardados no aparelho): valem para a lista inteira, a API ordena e filtra antes de fatiar a página.
  const [sort, setSort] = useState<ItemsSort>(DEFAULT_SORT);
  const [foodFilters, setFoodFilters] = useState<FoodFilters>({});
  const [recipeFilters, setRecipeFilters] = useState<FoodFilters>({});
  const [viewReady, setViewReady] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [mealFilterOpen, setMealFilterOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [popAnchor, setPopAnchor] = useState<Anchor | null>(null);
  useEffect(() => {
    if (!user?._id) return;
    let live = true;
    void loadItemsView(user._id).then((v) => {
      if (!live) return;
      if (v.sort) setSort(v.sort);
      // Filtros guardados por versões antigas podem ter origens que não existem em Meus Alimentos (TACO etc.).
      if (v.foods) setFoodFilters({ ...v.foods, origins: v.foods.origins?.filter((o) => MY_FOOD_ORIGINS.includes(o)).length ? v.foods.origins.filter((o) => MY_FOOD_ORIGINS.includes(o)) : undefined });
      if (v.recipes) setRecipeFilters(v.recipes);
      setViewReady(true);
    });
    return () => {
      live = false;
    };
  }, [user?._id]);
  const activeFilters = tab === "recipes" ? recipeFilters : foodFilters;
  const nFilters = filterCount(activeFilters);
  // Seleção (segurar um card): só de alimentos ou só de receitas; a barra de ações cobre o menu de baixo.
  const [selected, setSelected] = useState<string[] | null>(null);
  const [selKind, setSelKind] = useState<Tab>("foods");
  const updateSettings = useUpdateSettings();
  useEffect(() => {
    setItemsSelecting(selected != null);
    return () => setItemsSelecting(false);
  }, [selected != null]); // eslint-disable-line react-hooks/exhaustive-deps
  // A seleção nunca sobrevive à saída da aba (senão o menu de baixo ficaria escondido nas outras abas)
  // e o Voltar do Android só a cancela.
  const navigation = useNavigation();
  useEffect(() => navigation.addListener("blur", () => setSelected(null)), [navigation]);
  useEffect(() => {
    if (selected == null) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setSelected(null);
      return true;
    });
    return () => sub.remove();
  }, [selected == null]); // eslint-disable-line react-hooks/exhaustive-deps
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const favMeals = useFavoriteMeals();
  const [managing, setManaging] = useState<FavoriteMeal | null>(null);
  const [launching, setLaunching] = useState<FavoriteMeal | null>(null);
  const [mealFilter, setMealFilter] = useState<string | null>(null);
  const favLine = useFavoriteMealLine();

  // Listas longas chegam aos poucos (50 por vez, com `limit`/`cursor` da API) e o resto vem ao rolar até o fim.
  // Uma API sem paginação devolve tudo e não manda `nextCursor`: a lista já vem completa.
  const PAGE = 50;
  const foodsCursor = useRef<string | null>(null);
  const recipesCursor = useRef<string | null>(null);
  const loadingMore = useRef(false);
  // Total da lista inteira (a API manda `total` junto com a página); sem ele vale o que já chegou.
  const [totals, setTotals] = useState<{ foods?: number; recipes?: number }>({});
  const counts = useRef({ foods: 0, recipes: 0 });
  counts.current = { foods: foods?.length ?? 0, recipes: recipes?.length ?? 0 };

  const foodsQs = `${sortQuery(sort)}${filterQuery(foodFilters, dayStartISO, dayEndISO) ? `&${filterQuery(foodFilters, dayStartISO, dayEndISO)}` : ""}`;
  const recipesQs = `${sortQuery(sort)}${filterQuery(recipeFilters, dayStartISO, dayEndISO) ? `&${filterQuery(recipeFilters, dayStartISO, dayEndISO)}` : ""}`;
  // Trocou a ordem ou um filtro: a lista recomeça do topo (e não repete o que já estava carregado).
  const fresh = useRef(false);
  const lastQs = useRef(`${foodsQs}|${recipesQs}`);
  useEffect(() => {
    const now = `${foodsQs}|${recipesQs}`;
    if (now === lastQs.current) return;
    lastQs.current = now;
    fresh.current = true;
    setFoods(null);
    setRecipes(null);
    setTotals({});
  }, [foodsQs, recipesQs]);

  const fetchFoods = useCallback(
    async (cursor: string | null) => {
      const r = await call<{ foods: Food[]; nextCursor?: string | null; total?: number }>(`/api/foods?limit=${PAGE}&${foodsQs}${cursor ? `&cursor=${cursor}` : ""}`);
      foodsCursor.current = r.nextCursor ?? null;
      if (r.total != null) setTotals((t) => ({ ...t, foods: r.total }));
      return r.foods;
    },
    [call, foodsQs],
  );
  const fetchRecipes = useCallback(
    async (cursor: string | null) => {
      const r = await call<{ recipes: ResolvedRecipe[]; nextCursor?: string | null; total?: number }>(`/api/recipes?limit=${PAGE}&${recipesQs}${cursor ? `&cursor=${cursor}` : ""}`);
      recipesCursor.current = r.nextCursor ?? null;
      if (r.total != null) setTotals((t) => ({ ...t, recipes: r.total }));
      return r.recipes;
    },
    [call, recipesQs],
  );

  const load = useCallback(async () => {
    try {
      // Ao voltar para a aba, recarrega pelo menos o que já estava na tela (não volta ao topo da lista).
      const had = fresh.current ? { foods: 0, recipes: 0 } : counts.current;
      fresh.current = false;
      const [f, r] = await Promise.all([
        (async () => {
          let all = await fetchFoods(null);
          while (foodsCursor.current && all.length < had.foods) all = all.concat(await fetchFoods(foodsCursor.current));
          return all;
        })(),
        (async () => {
          let all = await fetchRecipes(null);
          while (recipesCursor.current && all.length < had.recipes) all = all.concat(await fetchRecipes(recipesCursor.current));
          return all;
        })(),
      ]);
      rememberFoods(f);
      setFoods(f);
      setRecipes(r);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [fetchFoods, fetchRecipes]);

  const loadMore = useCallback(
    async (kind: "foods" | "recipes") => {
      if (loadingMore.current) return;
      const cursor = kind === "foods" ? foodsCursor.current : recipesCursor.current;
      if (!cursor) return;
      loadingMore.current = true;
      try {
        if (kind === "foods") {
          const more = await fetchFoods(cursor);
          rememberFoods(more);
          setFoods((cur) => (cur ? [...cur, ...more.filter((m) => !cur.some((x) => x._id === m._id))] : more));
        } else {
          const more = await fetchRecipes(cursor);
          setRecipes((cur) => (cur ? [...cur, ...more.filter((m) => !cur.some((x) => x._id === m._id))] : more));
        }
      } catch {
        // Falha de rede ao rolar: tenta de novo na próxima vez que chegar ao fim.
      } finally {
        loadingMore.current = false;
      }
    },
    [fetchFoods, fetchRecipes],
  );

  // Recarrega ao voltar para a aba (depois de criar/editar).
  useFocusEffect(
    useCallback(() => {
      if (viewReady) void load();
    }, [load, viewReady]),
  );
  // A ordem e os filtros escolhidos ficam guardados.
  useEffect(() => {
    if (viewReady && user?._id) void saveItemsView(user._id, { sort, foods: foodFilters, recipes: recipeFilters });
  }, [viewReady, user?._id, sort, foodFilters, recipeFilters]);

  const q = normalizeText(query.trim());
  // A busca e a ordenação por relevância trabalham sobre a lista completa: ao buscar, carrega o que falta.
  useEffect(() => {
    if (!q) return;
    let cancelled = false;
    void (async () => {
      for (const kind of ["foods", "recipes"] as const) {
        while (!cancelled && (kind === "foods" ? foodsCursor.current : recipesCursor.current)) {
          if (loadingMore.current) await new Promise((r) => setTimeout(r, 150));
          else await loadMore(kind);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [q, loadMore]);
  const match = (name: string) => !q || q.split(/\s+/).every((t) => normalizeText(name).includes(t));
  const shownFoods = (foods ?? []).filter((f) => match(f.name) || (!!f.brand && match(f.brand)));
  // Receitas: cada termo precisa estar no nome da receita ou no nome de algum ingrediente.
  const terms = q ? q.split(/\s+/) : [];
  const shownRecipes = (recipes ?? []).filter((r) => terms.every((t) => normalizeText(r.name).includes(t) || r.ingredients.some((i) => normalizeText(i.name).includes(t))));

  // Com busca: receitas pelo nome (começo, depois meio) e, em outro grupo recolhível, pelos ingredientes.
  const [closedGroups, setClosedGroups] = useState<Partial<Record<RecipeGroupId, boolean>>>({});
  const recipeRows = useMemo<({ recipe: ResolvedRecipe } | { header: RecipeGroupId; count: number })[]>(() => {
    if (!q) return shownRecipes.map((recipe) => ({ recipe }));
    const g = rankRecipes(shownRecipes, q, !(sort.key === "name" && sort.dir === "asc"));
    const out: ({ recipe: ResolvedRecipe } | { header: RecipeGroupId; count: number })[] = [];
    for (const [id, list] of [["name", g.byName], ["ingredient", g.byIngredient]] as const) {
      if (!list.length) continue;
      out.push({ header: id, count: list.length });
      if (!closedGroups[id]) out.push(...list.map((recipe) => ({ recipe })));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipes, q, closedGroups, sort]);

  // Páginas de Alimentos e Receitas: dá para deslizar de lado entre elas.
  const pager = useRef<ScrollView>(null);
  const [pageW, setPageW] = useState(0);
  const [pageH, setPageH] = useState(0);
  // A página só vale depois de posicionada na aba escolhida: ao remontar (a lista recarrega) ela nasce
  // na primeira página, e esse deslize falso não pode trocar a aba selecionada.
  const tabRef = useRef<Tab>(tab);
  tabRef.current = tab;
  const pagerReady = useRef(false);
  const goTab = (t: Tab) => {
    setTab(t); // o destaque muda na hora; a página acompanha sem esperar animação
    pager.current?.scrollTo({ x: TAB_ORDER.indexOf(t) * pageW, animated: false });
  };

  const selectedFoods = selKind === "foods" ? (foods ?? []).filter((f) => selected?.includes(f._id)) : [];
  const selectedRecipes = selKind === "recipes" ? (recipes ?? []).filter((r) => selected?.includes(r._id)) : [];
  const startSelect = (kind: Tab, id: string) => {
    setSelKind(kind);
    setSelected([id]);
  };
  const toggle = (id: string) =>
    setSelected((cur) => {
      if (!cur) return cur;
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      return next.length ? next : null; // desmarcou o último: sai da seleção
    });

  const removeSelected = async () => {
    setConfirmDelete(false);
    const isFoods = selKind === "foods";
    const items: { _id: string; name: string }[] = isFoods ? selectedFoods : selectedRecipes;
    const base = isFoods ? "/api/foods" : "/api/recipes";
    setBusy(true);
    const results = await Promise.allSettled(items.map((f) => call(`${base}/${encodeURIComponent(f._id)}`, { method: "DELETE" })));
    setBusy(false);
    const done = items.filter((_, i) => results[i]!.status === "fulfilled");
    const failed = results.flatMap((r, i) => (r.status === "rejected" ? [`${items[i]!.name}: ${errorMessage(r.reason)}`] : []));
    setSelected(null);
    await load();
    const noun = isFoods ? (done.length === 1 ? "alimento" : "alimentos") : done.length === 1 ? "receita" : "receitas";
    toast({
      message: failed.length
        ? `${done.length} excluído${done.length === 1 ? "" : "s"}. Não foi possível excluir ${failed[0]}${failed.length > 1 ? ` (e mais ${failed.length - 1})` : ""}`
        : `${done.length} ${noun} ${done.length === 1 ? "excluído" : "excluídos"}`,
      duration: failed.length ? 10000 : 15000,
      ...(done.length
        ? {
            action: {
              label: "Desfazer",
              onPress: () => {
                Promise.allSettled(done.map((f) => call(`${base}/${encodeURIComponent(f._id)}/restore`, { method: "POST", body: {} })))
                  .then(load)
                  .catch((e: unknown) => toast({ message: errorMessage(e), kind: "error" }));
              },
            },
          }
        : {}),
    });
  };

  /** Favoritar (ou desfavoritar, se todos já são favoritos) os itens marcados, em uma só alteração. */
  const favoriteSelected = () => {
    const ids = selected ?? [];
    const favs = new Set(user?.settings.favorites ?? []);
    const allFav = ids.length > 0 && ids.every((id) => favs.has(id));
    for (const id of ids) {
      if (allFav) favs.delete(id);
      else favs.add(id);
    }
    setSelected(null);
    updateSettings({ favorites: [...favs] })
      .then(() => toast({ message: allFav ? "Removido dos favoritos" : ids.length === 1 ? "Adicionado aos favoritos" : `${ids.length} itens nos favoritos` }))
      .catch((e: unknown) => toast({ message: errorMessage(e), kind: "error" }));
  };

  const copySelected = () => {
    const id = selected?.[0];
    if (!id || selected!.length !== 1) return;
    setSelected(null);
    router.push(selKind === "foods" ? { pathname: "/food/[id]", params: { id: "new", copyOf: id } } : { pathname: "/recipe/[id]", params: { id: "new", copyOf: id } });
  };

  // "Agrupar": abre uma receita nova como rascunho, sem nome e com os itens escolhidos já como ingredientes
  // (cada um na porção do card); dá para ajustar, incluir ou tirar ingredientes antes de salvar.
  const group = () => {
    const ingredients =
      selKind === "recipes"
        ? selectedRecipes.map((r) => recipeIngredient(r, r.servingGrams))
        : selectedFoods.map((f) => foodIngredient(f, cardPortion(f).grams));
    if (!ingredients.length) return;
    setRecipeDraft({ ingredients });
    setSelected(null);
    router.push({ pathname: "/recipe/[id]", params: { id: "new" } });
  };

  const itemHref = (kind: Tab, id: string): Href => (kind === "foods" ? { pathname: "/food/[id]", params: { id } } : { pathname: "/recipe/[id]", params: { id } });

  // As duas páginas só são redesenhadas quando os dados mudam: trocar de aba (toque ou deslize) não mexe nas listas.
  const foodsPage = useMemo(
    () => (
        <FlatList
          data={shownFoods}
          keyExtractor={(f) => f._id}
          onEndReached={() => void loadMore("foods")}
          onEndReachedThreshold={0.6}
          contentContainerStyle={s.list}
          initialNumToRender={8}
          windowSize={5}
          removeClippedSubviews
          ListEmptyComponent={
            <Text style={s.empty}>
              {q || foodFilters.origins?.length || foodFilters.from || foodFilters.to || foodFilters.editFrom || foodFilters.editTo ? "Nenhum alimento encontrado." : "Cadastre os alimentos que você come e não estão na TACO (ex.: whey, pão de forma da sua marca)."}
            </Text>
          }
          renderItem={({ item }) => {
            const p = cardPortion(item);
            return (
              <ItemCard
                id={item._id}
                name={item.name}
                lines={[item.brand ? `${item.brand} · ${p.label}` : p.label, `Criado em ${createdDate(item.createdAt)}`, ...(editedDate(item.createdAt, item.updatedAt) ? [`Editado em ${editedDate(item.createdAt, item.updatedAt)}`] : []), ...(pending.has(`food:${item._id}`) ? ["✎ Edição pendente"] : [])]}
                n={scaleNutrients(item.per100g, p.grams)}
                unit="kcal"
                href={itemHref("foods", item._id)}
                onToggle={() => toggle(item._id)}
                onLongPress={() => (selected ? toggle(item._id) : startSelect("foods", item._id))}
                selecting={selected != null && selKind === "foods"}
                selected={(selKind === "foods" && selected?.includes(item._id)) ?? false}
                s={s}
              />
            );
          }}
        />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shownFoods, q, selected, s],
  );
  const recipesPage = useMemo(
    () => (
        <FlatList
          data={recipeRows}
          keyExtractor={(r) => ("header" in r ? `h:${r.header}` : r.recipe._id)}
          onEndReached={() => void loadMore("recipes")}
          onEndReachedThreshold={0.6}
          contentContainerStyle={s.list}
          initialNumToRender={8}
          windowSize={5}
          removeClippedSubviews
          ListEmptyComponent={
            <Text style={s.empty}>{q || recipeFilters.origins?.length || recipeFilters.from || recipeFilters.to || recipeFilters.editFrom || recipeFilters.editTo ? "Nenhuma receita encontrada." : "Crie receitas com alimentos e outras receitas, ou agrupe itens do Diário."}</Text>
          }
          ListFooterComponent={shownRecipes.length ? <Text style={s.footnote}>Valores sempre por porção. Segure um card para selecionar.</Text> : null}
          renderItem={({ item: entry }) =>
            "header" in entry ? (
              <ResultGroupHeader
                title={RECIPE_GROUP_TITLE[entry.header]}
                count={entry.count}
                open={!closedGroups[entry.header]}
                onToggle={() => setClosedGroups((cur) => ({ ...cur, [entry.header]: !cur[entry.header] }))}
              />
            ) : (
            <ItemCard
              id={entry.recipe._id}
              name={entry.recipe.name}
              lines={[
                `Rende ${fmt(entry.recipe.servings, 1)} ${entry.recipe.servings === 1 ? "porção" : "porções"} de ${fmt(entry.recipe.servingGrams, 0)} g`,
                `Criada em ${createdDate(entry.recipe.createdAt)}${entry.recipe.fromDiary ? " · do Diário" : ""}`,
                ...(editedDate(entry.recipe.createdAt, entry.recipe.updatedAt) ? [`Editada em ${editedDate(entry.recipe.createdAt, entry.recipe.updatedAt)}`] : []),
                ...(pending.has(`recipe:${entry.recipe._id}`) ? ["✎ Edição pendente"] : []),
              ]}
              n={scaleNutrients(entry.recipe.per100g, entry.recipe.servingGrams)}
              unit="kcal"
              href={itemHref("recipes", entry.recipe._id)}
              onToggle={() => toggle(entry.recipe._id)}
              onLongPress={() => (selected ? toggle(entry.recipe._id) : startSelect("recipes", entry.recipe._id))}
              selecting={selected != null && selKind === "recipes"}
              selected={(selKind === "recipes" && selected?.includes(entry.recipe._id)) ?? false}
              s={s}
            />
            )
          }
        />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recipeRows, shownRecipes.length, q, selected, closedGroups, s],
  );

  // Refeições favoritas sempre em ordem alfabética nesta aba.
  const shownMeals = favMeals.meals
    .filter((m) => appliesTo(m, mealFilter) && (match(m.name) || m.items.some((i) => match(i.name))))
    .sort((x, y) => x.name.localeCompare(y.name, "pt-BR"));
  const mealsPage = (
    <FlatList
      data={shownMeals}
      keyExtractor={(m) => m.id}
      contentContainerStyle={s.list}
      ListEmptyComponent={
        <Text style={s.empty}>
          {q || mealFilter ? "Nenhuma refeição favorita encontrada." : "No Diário, segure itens de uma refeição, marque os que quiser e toque em Favoritar para salvar uma refeição favorita."}
        </Text>
      }
      renderItem={({ item: m }) => (
        <Pressable onPress={() => setManaging(m)} accessibilityRole="button" accessibilityLabel={`Abrir ${m.name}`} style={({ pressed }) => [s.card, pressed && { opacity: 0.7 }]}>
          <View style={s.cardTop}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={s.cardName} numberOfLines={1}>
                {m.name}
              </Text>
              <Text style={s.cardLine}>{favLine(m)}</Text>
            </View>
            <Pressable
              onPress={() => setLaunching(m)}
              accessibilityRole="button"
              accessibilityLabel={`Lançar ${m.name} no Diário`}
              style={({ pressed }) => ({ backgroundColor: c.primary, borderRadius: 999, paddingHorizontal: 16, minHeight: 40, justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
            >
              <Text style={{ color: c.onPrimary, fontWeight: "700", fontSize: 14 }}>Lançar</Text>
            </Pressable>
          </View>
        </Pressable>
      )}
    />
  );

  const loading = foods == null || recipes == null;
  if (loading) pagerReady.current = false;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      {selected && (
        <SelectionHeader
          count={selected.length}
          allSelected={selected.length > 0 && selected.length === (selKind === "foods" ? shownFoods.length : shownRecipes.length)}
          onToggleAll={() => {
            const all = selKind === "foods" ? shownFoods.map((f) => f._id) : shownRecipes.map((r) => r._id);
            setSelected(selected.length === all.length ? [] : all);
          }}
          onCancel={() => setSelected(null)}
        />
      )}
      <View style={[s.header, selected && { display: "none" }]}>
        <Text style={s.title} accessibilityRole="header">
          Meus itens
        </Text>
        <View style={s.searchRow}>
          <View style={s.search}>
            <Icon name="search" size={18} color={c.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={tab === "foods" ? "Buscar nos meus alimentos" : tab === "meals" ? "Buscar nas refeições favoritas" : "Buscar nas minhas receitas"}
              placeholderTextColor={c.textMuted}
              accessibilityLabel="Buscar nos meus itens"
              autoCorrect={false}
              style={{ flex: 1, color: c.text, fontSize: 15, minHeight: 44 }}
            />
            {!!query && (
              <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="Limpar busca" style={{ width: 32, height: 44, alignItems: "center", justifyContent: "center" }}>
                <Icon name="close" size={16} color={c.textMuted} />
              </Pressable>
            )}
          </View>
          {tab === "meals" && favMeals.meals.length > 0 && (
            <Pressable
              onPress={(e) => {
                setPopAnchor(anchorFromEvent(e));
                setMealFilterOpen(true);
              }}
              style={({ pressed }) => [s.iconBtn, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={mealFilter ? "Filtrar por refeição, 1 ligado" : "Filtrar por refeição"}
            >
              <Icon name="filter" size={22} color={mealFilter ? c.primary : c.text} />
              {!!mealFilter && (
                <View style={s.badge}>
                  <Text style={s.badgeText}>1</Text>
                </View>
              )}
            </Pressable>
          )}
          {tab !== "meals" && (
            <>
              <Pressable
                onPress={(e) => {
                  setPopAnchor(anchorFromEvent(e));
                  setFiltersOpen(true);
                }}
                style={({ pressed }) => [s.iconBtn, pressed && { opacity: 0.6 }]}
                accessibilityRole="button"
                accessibilityLabel={nFilters ? `Filtros, ${nFilters} ligados` : "Filtros"}
              >
                <Icon name="filter" size={22} color={nFilters ? c.primary : c.text} />
                {nFilters > 0 && (
                  <View style={s.badge}>
                    <Text style={s.badgeText}>{nFilters}</Text>
                  </View>
                )}
              </Pressable>
              <Pressable
                onPress={(e) => {
                  setPopAnchor(anchorFromEvent(e));
                  setSortOpen(true);
                }}
                style={({ pressed }) => [s.iconBtn, pressed && { opacity: 0.6 }]}
                accessibilityRole="button"
                accessibilityLabel="Ordenar"
              >
                <Icon name="sort" size={22} color={sort.key === DEFAULT_SORT.key && sort.dir === DEFAULT_SORT.dir ? c.text : c.primary} />
              </Pressable>
            </>
          )}
        </View>
        <View style={s.tabs}>
          {(
            [
              { id: "foods", label: "Meus Alimentos", n: foods == null ? undefined : Math.max(totals.foods ?? 0, foods.length) },
              { id: "recipes", label: "Minhas Receitas", n: recipes == null ? undefined : Math.max(totals.recipes ?? 0, recipes.length) },
              { id: "meals", label: "Refeições Favoritas", n: favMeals.meals.length },
            ] as const
          ).map((t) => (
            <Pressable
              key={t.id}
              onPress={() => goTab(t.id)}
              accessibilityRole="tab"
              accessibilityLabel={t.label}
              accessibilityState={{ selected: tab === t.id }}
              style={[s.tab, tab === t.id && { borderBottomColor: c.text }]}
            >
              <Text style={[s.tabText, tab === t.id && { color: c.text, fontWeight: "700" }]} numberOfLines={2}>
                {t.label}
                {t.n != null ? ` (${t.n})` : ""}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {error && (
        <Pressable onPress={load} style={{ padding: 16, alignItems: "center" }}>
          <Text style={{ color: c.negative }}>{error}</Text>
          <Text style={{ color: c.primary, fontWeight: "600" }}>Tentar de novo</Text>
        </Pressable>
      )}
      {loading && !error ? (
        <SkeletonRows count={6} />
      ) : Platform.OS === "web" ? (
        // Na web as páginas não deslizam: só a aba escolhida é desenhada (o deslize horizontal não troca a lista no navegador).
        <View
          style={{ flex: 1 }}
          onLayout={(e) => {
            setPageW(e.nativeEvent.layout.width);
            setPageH(e.nativeEvent.layout.height);
          }}
        >
          {pageW > 0 && <View style={{ width: pageW, height: pageH }}>{tab === "foods" ? foodsPage : tab === "recipes" ? recipesPage : mealsPage}</View>}
        </View>
      ) : (
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          scrollEnabled={!selected}
          showsHorizontalScrollIndicator={false}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            setPageW(w);
            setPageH(e.nativeEvent.layout.height);
            pager.current?.scrollTo({ x: TAB_ORDER.indexOf(tabRef.current) * w, animated: false });
            setTimeout(() => (pagerReady.current = true), 60);
          }}
          scrollEventThrottle={16}
          // A aba muda assim que a outra página passa da metade, sem esperar o fim do deslize.
          onScroll={(e) => pageW && pagerReady.current && setTab(TAB_ORDER[Math.min(TAB_ORDER.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / pageW)))]!)}
          style={{ flex: 1 }}
        >
          {pageW > 0 && (
            <>
              <View style={{ width: pageW, height: pageH }}>{foodsPage}</View>
              <View style={{ width: pageW, height: pageH }}>{recipesPage}</View>
              <View style={{ width: pageW, height: pageH }}>{mealsPage}</View>
            </>
          )}
        </ScrollView>
      )}

      {selected ? (
        <SelectionBar
          actions={[
            {
              icon: "star",
              label: selected.every((id) => user?.settings.favorites?.includes(id)) ? "Desfavoritar" : "Favoritar",
              onPress: favoriteSelected,
            },
            { icon: "copy", label: "Criar cópia", onPress: copySelected, disabled: selected.length !== 1 },
            { icon: "group", label: "Agrupar", onPress: group, disabled: !selected?.length },
            { icon: "trash", label: "Excluir", onPress: () => setConfirmDelete(true), disabled: busy, danger: true },
          ]}
        />
      ) : tab === "meals" ? null : (
      <NavPressable
        href={tab === "foods" ? { pathname: "/food/[id]", params: { id: "new" } } : { pathname: "/recipe/[id]", params: { id: "new" } }}
        accessibilityRole="button"
        style={({ pressed }) => [s.fab, hasDraft && s.fabDraft, pressed && { opacity: 0.8 }]}
      >
        <Text style={[s.fabText, hasDraft && s.fabDraftText]} numberOfLines={1}>
          {tab === "foods" ? (hasDraft ? "Continuar rascunho" : "+ Novo alimento") : hasDraft ? "Continuar rascunho" : "+ Nova receita"}
        </Text>
      </NavPressable>
      )}

      <ManageFavoriteMealSheet meal={managing} onClose={() => setManaging(null)} />
      <FoodFiltersSheet
        visible={filtersOpen}
        anchor={popAnchor}
        value={activeFilters}
        recipes={tab === "recipes"}
        myFoods={tab !== "recipes"}
        withEdit
        onClose={() => setFiltersOpen(false)}
        onApply={(f) => {
          (tab === "recipes" ? setRecipeFilters : setFoodFilters)(f);
          setFiltersOpen(false);
        }}
      />
      <MealFilterSheet visible={mealFilterOpen} anchor={popAnchor} value={mealFilter} onClose={() => setMealFilterOpen(false)} onChange={setMealFilter} />
      <ItemSortSheet visible={sortOpen} anchor={popAnchor} value={sort} onClose={() => setSortOpen(false)} onChange={setSort} />
      <LaunchFavoriteMealSheet meal={launching} choose date={todayISO()} mealSlotId="" mealName="" onClose={() => setLaunching(null)} onDone={() => setLaunching(null)} />
      <Sheet visible={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Excluir ${selected?.length ?? 0} ${selKind === "foods" ? ((selected?.length ?? 0) === 1 ? "alimento" : "alimentos") : (selected?.length ?? 0) === 1 ? "receita" : "receitas"}?`}>
        <View style={{ gap: 10 }}>
          <Text style={{ color: c.textMuted, fontSize: 14 }}>
            {(selKind === "foods" ? selectedFoods : selectedRecipes).slice(0, 3).map((f) => f.name).join(", ")}
            {(selected?.length ?? 0) > 3 ? ` e mais ${(selected?.length ?? 0) - 3}` : ""}. Os lançamentos já feitos no Diário não mudam.
            {selKind === "foods" ? " Alimento que é ingrediente de uma receita não é excluído." : ""} Dá para desfazer logo depois.
          </Text>
          <Button label="Excluir" kind="danger" onPress={() => void removeSelected()} busy={busy} />
          <Button label="Cancelar" kind="link" onPress={() => setConfirmDelete(false)} />
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

/** Card de alimento/receita: kcal à direita e C/G/P sempre na mesma posição. */
function ItemCard({
  id,
  name,
  lines,
  n,
  unit,
  href,
  onToggle,
  onLongPress,
  selecting,
  selected,
  s,
}: {
  id: string;
  name: string;
  lines: string[];
  /** Sem calorias (receitas): a coluna da direita some. */
  n?: Nutrients;
  unit?: string;
  /** Tela do item (na web o card é um link: botão do meio abre em outra aba). */
  href: Href;
  /** Na seleção, tocar na caixa marca/desmarca; o resto do card abre o item. */
  onToggle: () => void;
  onLongPress: () => void;
  selecting?: boolean;
  selected?: boolean;
  s: ReturnType<typeof styles>;
}) {
  const c = usePalette();
  return (
    <NavPressable
      href={selecting ? undefined : href}
      onPress={selecting ? onToggle : undefined}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityState={selecting ? { checked: !!selected } : undefined}
      style={({ pressed }) => [s.card, selected && { borderColor: c.primary }, pressed && { opacity: 0.7 }]}
    >
      <View style={s.cardTop}>
        {selecting && (
          <Pressable
            onPress={onToggle}
            hitSlop={10}
            accessibilityRole="checkbox"
            accessibilityLabel={`Selecionar ${name}`}
            accessibilityState={{ checked: !!selected }}
            style={{ minWidth: 36, minHeight: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Checkbox on={!!selected} c={c} />
          </Pressable>
        )}
        {!selecting && <FavoriteStar id={id} name={name} style={{ marginLeft: -6, marginRight: -6, alignSelf: "flex-start" }} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.cardName} numberOfLines={1}>
            {name}
          </Text>
          {lines.map((l) => (
            <Text key={l} style={s.cardLine}>
              {l}
            </Text>
          ))}
        </View>
        {n && (
          <View style={{ alignItems: "flex-end", width: 76 }}>
            <Text style={s.cardKcal}>{fmt(n.kcal, 0)}</Text>
            <Text style={s.cardLine}>{unit}</Text>
          </View>
        )}
      </View>
      {n && (
        <View style={s.macros}>
          {[
            ["C", n.carbsTotal],
            ["G", n.fat],
            ["P", n.protein],
          ].map(([k, v]) => (
            <Text key={k as string} style={s.macro}>
              {k} {fmt(v as number, 1)} g
            </Text>
          ))}
        </View>
      )}
    </NavPressable>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { backgroundColor: c.surface, paddingHorizontal: 16, paddingTop: 12, gap: 12 },
    title: { fontSize: 22, fontWeight: "700", color: c.text },
    searchRow: { flexDirection: "row", gap: 8, alignItems: "center" },
    iconBtn: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, borderColor: c.borderStrong, alignItems: "center", justifyContent: "center" },
    badge: { position: "absolute", top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: c.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
    badgeText: { color: c.onPrimary, fontSize: 10, fontWeight: "700" },
    search: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, paddingHorizontal: 12 },
    tabs: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.border },
    tab: { flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: "transparent", minHeight: 44 },
    tabText: { fontSize: 13, color: c.textMuted, textAlign: "center" },
    list: { padding: 12, gap: 8, paddingBottom: 96 },
    empty: { color: c.textMuted, textAlign: "center", marginTop: 24, paddingHorizontal: 24, lineHeight: 20 },
    footnote: { color: c.textMuted, fontSize: 12, textAlign: "center", marginTop: 4 },
    card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
    cardTop: { flexDirection: "row", gap: 12 },
    cardName: { fontSize: 15, color: c.text },
    cardLine: { fontSize: 12, color: c.textMuted },
    cardKcal: { fontSize: 17, fontWeight: "700", color: c.text },
    macros: { flexDirection: "row", gap: 8 },
    macro: { flex: 1, backgroundColor: c.surfaceAlt, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, color: c.text },
    selectionHeader: { flexDirection: "row", alignItems: "center", gap: 20, backgroundColor: c.surface, paddingHorizontal: 16, minHeight: 56, borderBottomWidth: 1, borderBottomColor: c.border },
    selectionCount: { flex: 1, fontSize: 17, fontWeight: "700", color: c.text },
    selectionBar: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", gap: 10, padding: 12, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border },
    fab: { position: "absolute", right: 16, bottom: 16, minHeight: 52, paddingHorizontal: 20, borderRadius: 26, backgroundColor: c.primary, justifyContent: "center" },
    fabDraft: { backgroundColor: c.warningSoft, borderWidth: 2, borderColor: c.warning },
    fabDraftText: { color: c.warning },
    fabText: { color: c.onPrimary, fontSize: 15, fontWeight: "600" },
    action: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, paddingVertical: 6 },
    actionLabel: { color: c.text, fontSize: 15, fontWeight: "600" },
    actionHint: { color: c.textMuted, fontSize: 12, marginTop: 1 },
  });
