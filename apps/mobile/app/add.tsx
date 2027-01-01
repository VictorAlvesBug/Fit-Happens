import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { ApiError, isAborted } from "@/api";
import { TextInput } from "@/components/TextInput";
import { router, useLocalSearchParams } from "expo-router";
import { useHasDraft } from "@/useFormDraft";
import { SafeAreaView } from "react-native-safe-area-context";
import { scaleNutrients, type FavoriteMeal, type Food, type ResolvedRecipe } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { foodPreview, useDiary } from "@/diary";
import { errorMessage } from "@/diaryActions";
import { RECIPE_GROUP_TITLE, onFoodAdded, rankRecipes, type RecipeGroupId } from "@/items";
import { ResultGroupHeader } from "@/components/ResultGroupHeader";
import { FavoriteStar } from "@/components/FavoriteStar";
import { PlaceSelector } from "@/components/PlaceSelector";
import { defaultQuantity, type QuantityValue } from "@/components/QuantityEditor";
import { rememberFoods, searchKnownFoods } from "@/foodCache";
import { useFavorites } from "@/favorites";
import { appliesTo, sortForMeal, useFavoriteMeals } from "@/favoriteMeals";
import { LaunchFavoriteMealSheet, MealFilterChips, useFavoriteMealLine, useLaunchItems } from "@/components/FavoriteMealSheets";
import { FoodFiltersSheet, filterCount, filterQuery, recipeOrigins, wantsRecipes, type FoodFilters } from "@/components/FoodFiltersSheet";
import { createdDate, dayEndISO, dayName, dayStartISO, fmt, foodOwner, macroLineShort, quantityLabel, todayISO } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { anchorFromEvent, Icon, useToast, SkeletonRows, type Anchor } from "@/ui";

type Tab = "all" | "mine" | "meals" | "recipes";
const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "Tudo" },
  { id: "mine", label: "Meus Alimentos" },
  { id: "meals", label: "Refeições Favoritas" },
  { id: "recipes", label: "Minhas Receitas" },
];

/** Item da lista: uma linha ou o cabeçalho de um grupo de receitas. */
type ListItem = Row | { header: RecipeGroupId; count: number };

interface SearchResponse {
  foods: Food[];
  total?: number;
  lastUsed?: Record<string, QuantityValue>;
}

/** Uma linha da lista: alimento ou receita (a receita aparece no formato de alimento). */
interface Row {
  food: Food;
  kind: "food" | "recipe";
  /** Grupo da busca de receitas (só com texto digitado). */
  group?: RecipeGroupId;
  /** Última quantidade lançada (só alimentos recentes). */
  last?: QuantityValue;
}

/** Receita no formato de alimento (porção = 1 porção da receita), para a lista e a Quantidade. */
const recipeAsFood = (r: ResolvedRecipe): Food =>
  ({
    _id: r._id,
    ownerId: r.ownerId,
    name: r.name,
    per100g: r.per100g,
    servings: [{ name: "porção", grams: r.servingGrams }],
    defaultServing: "porção",
    // Qualidade calculada pelos ingredientes (aparece no painel ampliado da Quantidade).
    quality: { protein: r.quality.protein, carbSpeed: r.quality.carbSpeed, fat: r.quality.fat },
    qualityNote: r.quality.proteinNote,
    source: "user",
    verified: false,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }) as unknown as Food;

/** Termos de uma busca, sem repetir, para sugerir "Com menos palavras". */
const termsOf = (q: string) => [...new Set(q.trim().toLowerCase().split(/\s+/).filter((t) => t.length >= 2))].slice(0, 4);

/**
 * Adicionar alimento: busca (seus alimentos, TACO e produtos já escaneados),
 * abas Tudo (recentes primeiro) / Meus Alimentos / Refeições Favoritas / Minhas Receitas e, no topo, a refeição e o
 * dia onde lançar. Tocar num item abre a Quantidade.
 */
export default function AddFoodScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { call, user } = useAuth();
  const params = useLocalSearchParams<{ date: string; meal: string; tab?: string }>();
  const [date, setDate] = useState(params.date);
  const [meal, setMeal] = useState(params.meal);
  const [tab, setTab] = useState<Tab>(params.tab === "meals" ? "meals" : "all");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [reload, setReload] = useState(0);
  const { add } = useDiary();
  const toast = useToast();
  const [adding, setAdding] = useState<string | null>(null);
  /** Item que acabou de ser lançado pelo "+": mostra um check por um instante. */
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (addedTimer.current) clearTimeout(addedTimer.current); }, []);
  const [loading, setLoading] = useState(true);
  // Sem conexão: a lista vem dos alimentos já vistos neste aparelho.
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fewer, setFewer] = useState<{ term: string; total: number }[]>([]);
  const requestId = useRef(0);
  const q = query.trim();
  const [filters, setFilters] = useState<FoodFilters>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filtersAnchor, setFiltersAnchor] = useState<Anchor | null>(null);
  const nFilters = filterCount(filters);
  const fq = filterQuery(filters, dayStartISO, dayEndISO);

  // A Quantidade avisa quando lança: a busca continua aqui, com o texto limpo, para lançar o próximo.
  useEffect(() => {
    onFoodAdded(() => {
      setQuery("");
      recentCache.current = null; // o item recém-lançado passa a ser o mais recente
      setReload((n) => n + 1);
    });
    return () => onFoodAdded(null);
  }, []);

  // "Recentes" não depende do texto: busca uma vez e reaproveita a cada letra digitada (um pedido a menos por busca).
  const recentCache = useRef<SearchResponse | null>(null);
  // Trocou de refeição no topo: os recentes são outros.
  useEffect(() => {
    recentCache.current = null;
  }, [meal]);
  useEffect(() => {
    const id = ++requestId.current;
    if (tab === "meals") {
      // As favoritas vêm das configurações do usuário, sem pedido à API.
      setRows([]);
      setError(null);
      setOffline(false);
      setLoading(false);
      return;
    }
    // Respostas de buscas antigas são ignoradas pelo número do pedido (não cancelamos o pedido na rede:
    // cancelar derrubava a conexão compartilhada e as buscas seguintes falhavam com "Sem conexão").
    const opt = {};
    setFewer([]);
    setLoading(true);
    const timer = setTimeout(
      async () => {
        try {
          const enc = encodeURIComponent(q);
          const foodFilters = fq ? `&${fq}` : "";
          const recipeFilters = filterQuery({ from: filters.from, to: filters.to, origins: recipeOrigins(filters) }, dayStartISO, dayEndISO);
          const wantRecipes = tab !== "mine" && wantsRecipes(filters); // só TACO, TBCA etc. marcados: receitas não entram
          const recipesReq = wantRecipes
            ? call<{ recipes: ResolvedRecipe[] }>(`/api/recipes?q=${enc}${recipeFilters ? `&${recipeFilters}` : ""}`, opt).then((r) => r.recipes)
            : Promise.resolve([] as ResolvedRecipe[]);
          const asRecipe = (r: ResolvedRecipe, group?: RecipeGroupId): Row => ({ food: recipeAsFood(r), kind: "recipe", ...(group ? { group } : {}) });
          // Com texto, as receitas vêm em dois grupos: pelo nome (começo, depois meio) e pelos ingredientes.
          const asRecipeRows = (list: ResolvedRecipe[]): Row[] => {
            if (!q) return list.map((r) => asRecipe(r));
            const g = rankRecipes(list, q);
            return [...g.byName.map((r) => asRecipe(r, "name")), ...g.byIngredient.map((r) => asRecipe(r, "ingredient"))];
          };
          let next: Row[];
          if (tab === "recipes") {
            next = asRecipeRows(await recipesReq);
            rememberFoods(next.map((r) => r.food)); // a tela de quantidade busca o item no cache
          } else if (tab === "mine") {
            const res = await call<SearchResponse>(`/api/foods/search?mine=1&q=${enc}${foodFilters}`, opt);
            rememberFoods(res.foods);
            next = res.foods.map((food) => ({ food, kind: "food" as const, ...(res.lastUsed?.[food._id] ? { last: res.lastUsed[food._id] } : {}) }));
          } else {
            // Tudo: recentes, depois meus alimentos e receitas, depois os nativos.
            const bare = !q && !fq;
            const [recent, found, native, recipes] = await Promise.all([
              recentCache.current
                ? Promise.resolve(recentCache.current)
                : // Os recentes seguem a refeição que está sendo preenchida (completam com os gerais se ela tem pouco histórico).
                  call<SearchResponse>(`/api/foods/search${meal ? `?meal=${encodeURIComponent(meal)}` : ""}`, opt).then((r) => (recentCache.current = r)),
              call<SearchResponse>(`/api/foods/search?q=${enc}${foodFilters}${bare ? "&owner=mine" : ""}`, opt),
              bare ? call<SearchResponse>("/api/foods/search?owner=system&limit=30") : Promise.resolve({ foods: [] as Food[] } as SearchResponse),
              recipesReq,
            ]);
            rememberFoods([...recent.foods, ...found.foods, ...native.foods, ...recipes.map((r) => recipeAsFood(r))]);
            const recentIds = new Set(recent.foods.map((f) => f._id));
            const pool = new Map<string, Food>();
            for (const f of [...found.foods, ...native.foods]) pool.set(f._id, f);
            const recentRows: Row[] = [];
            for (const f of recent.foods) {
              // Com busca, só os recentes que casam com ela.
              const food = bare ? f : pool.get(f._id);
              if (food) recentRows.push({ food, kind: "food", ...(bare ? {} : { group: "foods" as const }), ...(recent.lastUsed?.[f._id] ? { last: recent.lastUsed[f._id] } : {}) });
            }
            const rest = [...pool.values()].filter((f) => !recentIds.has(f._id));
            // Última porção usada (lançada ou como ingrediente), também nos itens que não são recentes.
            const lastOf = (id: string) => found.lastUsed?.[id] ?? native.lastUsed?.[id];
            // Com busca, os alimentos formam o primeiro grupo recolhível.
            const foodGroup = bare ? {} : { group: "foods" as const };
            const asFood = (food: Food) => ({ food, kind: "food" as const, ...foodGroup, ...(lastOf(food._id) ? { last: lastOf(food._id)! } : {}) });
            // Com texto ou filtro: todos os alimentos primeiro, depois as receitas (pelo nome e, por fim, pelos ingredientes).
            // Sem busca: as receitas ficam entre os meus alimentos e os nativos, para não sumirem no fim da lista.
            next = bare
              ? [...recentRows, ...rest.filter((f) => f.ownerId === user?._id).map(asFood), ...asRecipeRows(recipes), ...rest.filter((f) => f.ownerId !== user?._id).map(asFood)]
              : [...recentRows, ...rest.filter((f) => f.ownerId === user?._id).map(asFood), ...rest.filter((f) => f.ownerId !== user?._id).map(asFood), ...asRecipeRows(recipes)];
          }
          if (id !== requestId.current) return;
          setRows(next);
          setError(null);
          setOffline(false);
          // Nada encontrado com várias palavras: quantos acharia cada uma sozinha.
          const terms = termsOf(q);
          if (tab === "all" && next.length === 0 && terms.length > 1 && !fq) {
            const counts = await Promise.all(
              terms.map((term) =>
                call<SearchResponse>(`/api/foods/search?q=${encodeURIComponent(term)}&limit=1`, opt)
                  .then((r) => ({ term, total: r.total ?? r.foods.length }))
                  .catch(() => ({ term, total: 0 })),
              ),
            );
            if (id === requestId.current) setFewer(counts.filter((x) => x.total > 0));
          }
        } catch (e) {
          if (id === requestId.current && e instanceof ApiError && e.status === 0 && tab !== "recipes") {
            // Sem conexão: procura nos alimentos já vistos neste aparelho.
            const local = searchKnownFoods(q, { userId: user?._id, mineOnly: tab === "mine", limit: 40 });
            setRows(local.map((food) => ({ food, kind: "food" as const, ...(q ? { group: "foods" as const } : {}) })));
            setOffline(true);
            setError(null);
          } else if (id === requestId.current && !isAborted(e)) setError(e instanceof Error ? e.message : String(e));
        } finally {
          if (id === requestId.current) setLoading(false);
        }
      },
      q ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [q, tab, call, fq, reload, filters.from, filters.to, filters.origins, user?._id, meal]);

  const goQuick = () => router.push({ pathname: "/quick", params: { date, meal } });
  const goScan = () => router.push({ pathname: "/scan", params: { date, meal } });
  const goLabel = () => router.push({ pathname: "/scan", params: { date, meal, mode: "label" } });
  // Rascunho esperando: os botões avisam (outro nome e outra cor) que o formulário volta como foi deixado.
  const foodDraft = useHasDraft("food:new");
  const recipeDraft = useHasDraft("recipe:new");
  const goNewFood = () => router.push({ pathname: "/food/[id]", params: { id: "new", ...(q ? { name: q } : {}) } });
  const goNewRecipe = () => router.push({ pathname: "/recipe/[id]", params: { id: "new", ...(q ? { name: q } : {}) } });

  const openRow = (row: Row, portion: QuantityValue) =>
    router.push({
      pathname: "/quantity",
      params: {
        foodId: row.food._id,
        date,
        meal,
        ...(row.kind === "recipe" ? { type: "recipe" } : {}),
        ...(row.last
          ? {
              grams: String(portion.grams),
              ...(portion.serving ? { servingName: portion.serving.name, servingQty: String(portion.serving.quantity) } : {}),
            }
          : {}),
      },
    });

  /** "+": lança já com a última quantidade usada (ou a porção padrão) e continua na busca. */
  const quickAdd = useCallback(
    async (row: Row, portion: QuantityValue) => {
      if (adding) return;
      setAdding(row.food._id);
      // Responde na hora: o ✓ aparece já; se o servidor recusar, volta para o + e avisa.
      setJustAdded(row.food._id);
      if (addedTimer.current) clearTimeout(addedTimer.current);
      try {
        await add({ date, mealSlotId: meal, refId: row.food._id, type: row.kind, ...portion }, row.kind === "food" ? foodPreview(row.food) : undefined);
        const slot = user?.settings.mealSlots.find((m) => m.id === meal);
        toast({ message: `${row.food.name} adicionado em ${slot?.name ?? "refeição"}${date !== todayISO() ? ` de ${dayName(date)}` : ""}` });
        setQuery("");
        setReload((n) => n + 1);
        addedTimer.current = setTimeout(() => setJustAdded(null), 1800);
      } catch (e) {
        setJustAdded(null);
        toast({ message: errorMessage(e), kind: "error" });
      } finally {
        setAdding(null);
      }
    },
    [adding, add, date, meal, user, toast],
  );

  const favs = useFavorites();
  const favMeals = useFavoriteMeals();
  const favLine = useFavoriteMealLine();
  const [launching, setLaunching] = useState<FavoriteMeal | null>(null);
  const launchItems = useLaunchItems();
  const [quickBusy, setQuickBusy] = useState(false);
  const mealName = user?.settings.mealSlots.find((m) => m.id === meal)?.name ?? "refeição";
  // O + lança a favorita como foi salva, sem abrir a composição; tocar na faixa abre a janela para mudar quantidades.
  const launchAsSaved = async (m: FavoriteMeal) => {
    if (quickBusy) return;
    setQuickBusy(true);
    try {
      const { done } = await launchItems(m.items, date, meal, mealName);
      if (done) router.back();
    } finally {
      setQuickBusy(false);
    }
  };
  // Filtro por refeição: começa na refeição que está sendo preenchida; "Todas" mostra tudo.
  const [mealFilter, setMealFilter] = useState<string | null>(typeof meal === "string" && meal ? meal : null);
  const shownMeals = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = favMeals.meals.filter((m) => terms.every((t) => m.name.toLowerCase().includes(t) || m.items.some((i) => i.name.toLowerCase().includes(t))));
    return sortForMeal(list.filter((m) => appliesTo(m, mealFilter)), mealFilter);
  }, [favMeals.meals, q, mealFilter]);
  // Favoritos primeiro (a ordem de cada grupo se mantém).
  const foods = useMemo(() => {
    if (!favs.ids.size) return rows;
    const isFav = (r: Row) => favs.ids.has(r.food._id) && !r.group; // os grupos de receitas mantêm a ordem
    return [...rows.filter(isFav), ...rows.filter((r) => !isFav(r))];
  }, [rows, favs.ids]);
  // Grupos recolhidos e a lista com os cabeçalhos dos grupos de receitas.
  const [closedGroups, setClosedGroups] = useState<Partial<Record<RecipeGroupId, boolean>>>({});
  const listData = useMemo<ListItem[]>(() => {
    const out: ListItem[] = [];
    const counts = { foods: 0, name: 0, ingredient: 0 };
    for (const r of foods) if (r.group) counts[r.group]++;
    const seen = new Set<RecipeGroupId>();
    for (const r of foods) {
      if (r.group && !seen.has(r.group)) {
        seen.add(r.group);
        out.push({ header: r.group, count: counts[r.group] });
      }
      if (!r.group || !closedGroups[r.group]) out.push(r);
    }
    return out;
  }, [foods, closedGroups]);
  const noResults = tab === "all" && !!q && !fq && !loading && !error && foods.length === 0;

  const renderFood = ({ item: entry }: { item: ListItem }) => {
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
    const row = entry;
    const item = row.food;
    const portion = row.last ?? defaultQuantity(item.servings);
    const n = scaleNutrients(item.per100g, portion.grams);
    const owner = foodOwner(item, user);
    return (
      <View style={s.rowWrap}>
        <Pressable style={({ pressed }) => [s.row, { flex: 1 }, pressed && { opacity: 0.6 }]} onPress={() => openRow(row, portion)}>
          {/* 1ª linha: nome · 2ª: origem (azul) | marca · 3ª: sempre por 100 g, para comparar alimentos parecidos · 4ª: a porção que será lançada. */}
          <Text style={s.name} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={s.meta} numberOfLines={1}>
            <Text style={{ color: c.primary, fontWeight: "600" }}>{row.kind === "recipe" ? "Receita" : owner.label}</Text>
            {row.kind !== "recipe" && item.brand ? ` · ${item.brand}` : ""}
          </Text>
          <Text style={s.macros}>
            100 g · {fmt(item.per100g.kcal, 0)} kcal · {macroLineShort(item.per100g)}
          </Text>
          <Text style={[s.meta, { color: c.primary }]} numberOfLines={1}>
            Lançar: {quantityLabel(portion)}
          </Text>
        </Pressable>
        <FavoriteStar id={item._id} name={item.name} />
        <Pressable
          onPress={() => void quickAdd(row, portion)}
          disabled={adding != null}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={`Adicionar ${item.name}, ${quantityLabel(portion)}`}
          style={({ pressed }) => [
            s.plus,
            justAdded === item._id && { backgroundColor: c.primary, borderColor: c.primary },
            (pressed || adding === item._id) && { opacity: 0.5 },
          ]}
        >
          {justAdded === item._id ? <Icon name="check" size={22} color={c.onPrimary} /> : <Icon name="plus" size={22} color={c.primary} />}
        </Pressable>
      </View>
    );
  };

  const emptyText = () => {
    if (nFilters) return "Nenhum item com estes filtros. Toque em Filtros para mudar ou limpar.";
    if (tab === "mine") {
      return q ? `Nenhum alimento seu com "${q}".` : "Você ainda não tem alimentos próprios. Toque em Novo alimento.";
    }
    if (tab === "recipes") {
      return q ? `Nenhuma receita sua com "${q}".` : "Você ainda não tem receitas. Crie uma em Meus itens.";
    }
    return "Busque pelo nome. Seus alimentos e receitas aparecem primeiro, depois os nativos.";
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={s.root}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} style={s.back} accessibilityRole="button" accessibilityLabel="Voltar">
          <Icon name="chevronLeft" size={24} color={c.text} />
        </Pressable>
        <View style={s.headerPlace}>
          <Text style={s.headerText}>Adicionar ao</Text>
          <PlaceSelector compact date={date} meal={meal} onChangeDate={setDate} onChangeMeal={setMeal} />
        </View>
      </View>

      <View style={s.searchRow}>
        <View style={[s.search, !!q && { borderColor: c.primary, borderWidth: 2 }]}>
          <Icon name="search" size={18} color={c.textMuted} />
          <TextInput
            style={s.input}
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar alimento ou receita"
            placeholderTextColor={c.textMuted}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Buscar alimento"
          />
          {/* Buscando: o círculo aparece no campo mesmo quando a lista antiga ainda está na tela. */}
          {loading && <ActivityIndicator size="small" color={c.primary} accessibilityLabel="Buscando" />}
          {!!query && (
            <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityRole="button" accessibilityLabel="Limpar busca">
              <Icon name="close" size={18} color={c.textSubtle} />
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={(e) => {
            setFiltersAnchor(anchorFromEvent(e));
            setFiltersOpen(true);
          }}
          style={({ pressed }) => [s.camera, pressed && { opacity: 0.6 }]}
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
          onPress={goScan}
          style={({ pressed }) => [s.camera, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
          accessibilityLabel="Escanear código de barras"
        >
          <Icon name="barcode" size={24} color={c.text} />
        </Pressable>
      </View>

      <View style={s.tabs} accessibilityRole="tablist">
        {TABS.map((t) => {
          const on = t.id === tab;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTab(t.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[s.tab, on && { borderBottomColor: c.text }]}
            >
              <Text style={[s.tabText, on && { color: c.text, fontWeight: "700" }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flex: 1 }}>
        {tab === "meals" ? (
          <FlatList
            data={shownMeals}
            ListHeaderComponent={
              favMeals.meals.length ? (
                <View style={{ paddingTop: 4, paddingBottom: 8 }}>
                  <MealFilterChips value={mealFilter} onChange={setMealFilter} />
                </View>
              ) : null
            }
            keyExtractor={(m) => m.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
            ListEmptyComponent={
              <Text style={[s.hint, { textAlign: "center", marginTop: 24 }]}>
                {favMeals.meals.length
                  ? `Nenhuma refeição favorita com "${q}".`
                  : "Você ainda não tem refeições favoritas. No Diário, segure itens de uma refeição, marque os que quiser e toque em Favoritar."}
              </Text>
            }
            renderItem={({ item: m }) => (
              <View style={s.rowWrap}>
                <Pressable style={({ pressed }) => [s.row, { flex: 1 }, pressed && { opacity: 0.6 }]} onPress={() => setLaunching(m)} accessibilityRole="button" accessibilityLabel={`Lançar ${m.name}`}>
                  <Text style={s.name} numberOfLines={1}>
                    {m.name}
                  </Text>
                  <Text style={s.macros}>{favLine(m)}</Text>
                </Pressable>
                <Pressable onPress={() => void launchAsSaved(m)} disabled={quickBusy} hitSlop={4} accessibilityRole="button" accessibilityLabel={`Lançar ${m.name} como salva`} style={({ pressed }) => [s.plus, (pressed || quickBusy) && { opacity: 0.5 }]}>
                  <Icon name="plus" size={22} color={c.primary} />
                </Pressable>
              </View>
            )}
          />
        ) : noResults ? (
          <NoResults
            query={q}
            fewer={fewer}
            onSearch={setQuery}
            onQuick={goQuick}
            onScan={goScan}
            onLabel={goLabel}
            onNewFood={goNewFood}
            onNewRecipe={goNewRecipe}
            s={s}
          />
        ) : (
          <FlatList
            data={listData}
            keyExtractor={(r) => ("header" in r ? `h:${r.header}` : `${r.kind}:${r.food._id}`)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}
            renderItem={renderFood}
            ListHeaderComponent={
              <>
                {loading && foods.length === 0 && <SkeletonRows count={5} />}
                {offline && <Text style={s.hint}>Sem conexão: mostrando só os alimentos já vistos neste aparelho.</Text>}
                {error && <Text style={s.error}>{error}</Text>}
                {!loading && !error && foods.length === 0 && <Text style={[s.hint, { textAlign: "center", marginTop: 24 }]}>{emptyText()}</Text>}
              </>
            }
            ListFooterComponent={
              tab === "all" && !q && foods.length > 0 ? (
                <Text style={[s.hint, { paddingVertical: 12 }]}>
                  Os recentes vêm primeiro, depois os seus itens e os nativos. O + lança a última quantidade usada e continua na busca; tocar no
                  item abre a quantidade.
                </Text>
              ) : null
            }
          />
        )}
      </View>

      <LaunchFavoriteMealSheet
        meal={launching}
        date={date}
        mealSlotId={meal}
        mealName={mealName}
        onClose={() => setLaunching(null)}
        onDone={() => {
          setLaunching(null);
          router.back(); // a refeição inteira foi lançada: volta ao Diário
        }}
      />
      <FoodFiltersSheet
        visible={filtersOpen}
        anchor={filtersAnchor}
        value={filters}
        recipes={tab === "recipes"}
        onClose={() => setFiltersOpen(false)}
        onApply={(f) => {
          setFilters(f);
          setFiltersOpen(false);
        }}
      />

      <View style={s.bottom}>
        <Pressable onPress={goNewFood} style={({ pressed }) => [s.bottomBtn, foodDraft && s.bottomDraft, pressed && { opacity: 0.6 }]} accessibilityRole="button">
          <Icon name="food" size={22} color={foodDraft ? c.warning : c.primary} />
          <Text style={[s.bottomText, foodDraft && s.bottomDraftText]} numberOfLines={1} adjustsFontSizeToFit>{foodDraft ? "Rascunho alimento" : "Novo alimento"}</Text>
        </Pressable>
        <Pressable onPress={goNewRecipe} style={({ pressed }) => [s.bottomBtn, recipeDraft && s.bottomDraft, pressed && { opacity: 0.6 }]} accessibilityRole="button">
          <Icon name="recipe" size={22} color={recipeDraft ? c.warning : c.primary} />
          <Text style={[s.bottomText, recipeDraft && s.bottomDraftText]} numberOfLines={1} adjustsFontSizeToFit>{recipeDraft ? "Rascunho receita" : "Nova receita"}</Text>
        </Pressable>
        <Pressable onPress={goQuick} style={({ pressed }) => [s.bottomBtn, pressed && { opacity: 0.6 }]} accessibilityRole="button">
          <Icon name="bolt" size={22} color={c.primary} />
          <Text style={s.bottomText}>Adição rápida</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** Busca sem resultado: menos palavras e outros jeitos de registrar. */
function NoResults({
  query,
  fewer,
  onSearch,
  onQuick,
  onScan,
  onLabel,
  onNewFood,
  onNewRecipe,
  s,
}: {
  query: string;
  fewer: { term: string; total: number }[];
  onSearch: (q: string) => void;
  onQuick: () => void;
  onScan: () => void;
  onLabel: () => void;
  onNewFood: () => void;
  onNewRecipe: () => void;
  s: ReturnType<typeof styles>;
}) {
  const options: { label: string; hint: string; onPress?: () => void }[] = [
    { label: "Montar como receita", hint: "Junte ingredientes e salve como receita", onPress: onNewRecipe },
    { label: `Criar alimento "${query}"`, hint: "Cadastre com os valores da embalagem", onPress: onNewFood },
    { label: "Adição rápida", hint: "Só os macros, sem cadastrar nada", onPress: onQuick },
    { label: "Escanear código de barras", hint: "Se for um produto embalado", onPress: onScan },
    { label: "Fotografar a tabela nutricional", hint: "O app lê os valores e você só confere", onPress: onLabel },
  ];
  return (
    <FlatList
      data={options}
      keyExtractor={(o) => o.label}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 16, gap: 8 }}
      ListHeaderComponent={
        <View style={{ gap: 14, marginBottom: 6 }}>
          <View style={{ alignItems: "center", gap: 4, paddingTop: 8 }}>
            <Text style={s.emptyTitle}>Nada encontrado para "{query}"</Text>
            <Text style={[s.hint, { textAlign: "center" }]}>Procuramos nos seus alimentos, na TACO e nos produtos já escaneados.</Text>
          </View>
          {fewer.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={s.section}>Com menos palavras</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {fewer.map((f) => (
                  <Pressable
                    key={f.term}
                    onPress={() => onSearch(f.term)}
                    style={({ pressed }) => [s.fewer, pressed && { opacity: 0.6 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Buscar só ${f.term}`}
                  >
                    <Text style={s.fewerText}>
                      {f.term} ({f.total >= 1000 ? "1000+" : f.total})
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          <Text style={s.section}>Ou registre de outro jeito</Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          onPress={item.onPress}
          disabled={!item.onPress}
          accessibilityRole="button"
          accessibilityState={{ disabled: !item.onPress }}
          style={({ pressed }) => [s.option, !item.onPress && { opacity: 0.45 }, pressed && { opacity: 0.6 }]}
        >
          <Text style={s.optionLabel}>{item.label}</Text>
          <Text style={s.optionHint}>{item.hint}</Text>
        </Pressable>
      )}
    />
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.surface },
    header: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingTop: 8, paddingBottom: 8 },
    back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    headerPlace: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
    headerText: { color: c.text, fontSize: 15, fontWeight: "700" },
    searchRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 10 },
    search: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderWidth: 1,
      borderColor: c.borderStrong,
      borderRadius: 12,
      paddingHorizontal: 12,
      minHeight: 48,
    },
    input: { flex: 1, color: c.text, fontSize: 15, paddingVertical: 8 },
    camera: { width: 48, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" },
    tabs: { flexDirection: "row", paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.border },
    tab: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: "transparent" },
    tabText: { fontSize: 13, color: c.textMuted },
    rowWrap: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: c.surfaceAlt },
    row: { paddingVertical: 11, gap: 2 },
    star: { width: 36, height: 44, alignItems: "center", justifyContent: "center" },
    plus: { width: 44, height: 44, marginLeft: 4, borderRadius: 22, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" },
    rowTop: { flexDirection: "row", alignItems: "center", gap: 12 },
    name: { flex: 1, color: c.text, fontSize: 15 },
    portionLine: { flex: 1, flexDirection: "row", alignItems: "center", gap: 4, overflow: "hidden" },
    meta: { color: c.textMuted, fontSize: 12, flexShrink: 1 },
    mine: { color: c.primary, fontWeight: "600" },
    native: { backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border, borderRadius: 6, paddingHorizontal: 5 },
    nativeText: { color: c.textMuted, fontSize: 11, fontWeight: "600" },
    macros: { color: c.textMuted, fontSize: 12 },
    created: { color: c.textSubtle, fontSize: 11 },
    badge: { position: "absolute", top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: c.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
    badgeText: { color: c.onPrimary, fontSize: 10, fontWeight: "700" },
    hint: { color: c.textMuted, fontSize: 12, lineHeight: 18 },
    error: { color: c.negative, textAlign: "center", marginTop: 12 },
    emptyBox: { margin: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: c.borderStrong, gap: 6 },
    emptyTitle: { color: c.text, fontSize: 16, fontWeight: "700", textAlign: "center" },
    section: { color: c.textMuted, fontSize: 12, fontWeight: "600" },
    fewer: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: c.border, justifyContent: "center" },
    fewerText: { color: c.text, fontSize: 13 },
    option: { minHeight: 56, borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14, paddingVertical: 8, justifyContent: "center" },
    optionLabel: { color: c.text, fontSize: 14, fontWeight: "600" },
    optionHint: { color: c.textMuted, fontSize: 12 },
    bottom: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, borderTopWidth: 1, borderTopColor: c.border },
    bottomBtn: { flex: 1, minHeight: 60, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", gap: 2, paddingHorizontal: 4 },
    bottomDraft: { backgroundColor: c.warningSoft, borderColor: c.warning, borderWidth: 2 },
    bottomDraftText: { color: c.warning },
    bottomText: { color: c.text, fontSize: 14, fontWeight: "600" },
    bottomHint: { color: c.textMuted, fontSize: 11 },
  });
