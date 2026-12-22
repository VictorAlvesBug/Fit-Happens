import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { scaleNutrients, type Food, type Nutrients, type ResolvedRecipe } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { errorMessage } from "@/diaryActions";
import { rememberFoods } from "@/foodCache";
import { createdDate, fmt } from "@/format";
import { RECIPE_GROUP_TITLE, cardPortion, normalizeText, rankRecipes, type RecipeGroupId } from "@/items";
import { ResultGroupHeader } from "@/components/ResultGroupHeader";
import { FavoriteStar } from "@/components/FavoriteStar";
import { usePalette, type Palette } from "@/theme";
import { GroupFoodsSheet } from "@/components/GroupFoodsSheet";
import { Checkbox } from "@/components/DiarySheets";
import { Button, Icon, Sheet, useToast } from "@/ui";

type Tab = "foods" | "recipes";

/**
 * Meus itens: "Meus Alimentos" e "Minhas Receitas", com busca. Tocar abre a
 * edição; segurar oferece Criar cópia e Excluir (com Desfazer).
 */
export default function ItensScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { call } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("foods");
  const [query, setQuery] = useState("");
  const [foods, setFoods] = useState<Food[] | null>(null);
  const [recipes, setRecipes] = useState<ResolvedRecipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ kind: Tab; id: string; name: string } | null>(null);
  /** Item do menu ⋯ que espera a confirmação de exclusão. */
  const [confirmOne, setConfirmOne] = useState<{ kind: Tab; id: string; name: string } | null>(null);
  // Seleção de vários alimentos (para agrupar em receita ou excluir).
  const [selected, setSelected] = useState<string[] | null>(null);
  const [groupOpen, setGroupOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [f, r] = await Promise.all([call<{ foods: Food[] }>("/api/foods"), call<{ recipes: ResolvedRecipe[] }>("/api/recipes")]);
      rememberFoods(f.foods);
      setFoods(f.foods);
      setRecipes(r.recipes);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [call]);

  // Recarrega ao voltar para a aba (depois de criar/editar).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const q = normalizeText(query.trim());
  const match = (name: string) => !q || q.split(/\s+/).every((t) => normalizeText(name).includes(t));
  const shownFoods = (foods ?? []).filter((f) => match(f.name) || (!!f.brand && match(f.brand)));
  // Receitas: cada termo precisa estar no nome da receita ou no nome de algum ingrediente.
  const terms = q ? q.split(/\s+/) : [];
  const shownRecipes = (recipes ?? []).filter((r) => terms.every((t) => normalizeText(r.name).includes(t) || r.ingredients.some((i) => normalizeText(i.name).includes(t))));

  // Com busca: receitas pelo nome (começo, depois meio) e, em outro grupo recolhível, pelos ingredientes.
  const [closedGroups, setClosedGroups] = useState<Partial<Record<RecipeGroupId, boolean>>>({});
  const recipeRows = useMemo<({ recipe: ResolvedRecipe } | { header: RecipeGroupId; count: number })[]>(() => {
    if (!q) return shownRecipes.map((recipe) => ({ recipe }));
    const g = rankRecipes(shownRecipes, q);
    const out: ({ recipe: ResolvedRecipe } | { header: RecipeGroupId; count: number })[] = [];
    for (const [id, list] of [["name", g.byName], ["ingredient", g.byIngredient]] as const) {
      if (!list.length) continue;
      out.push({ header: id, count: list.length });
      if (!closedGroups[id]) out.push(...list.map((recipe) => ({ recipe })));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipes, q, closedGroups]);

  // Páginas de Alimentos e Receitas: dá para deslizar de lado entre elas.
  const pager = useRef<ScrollView>(null);
  const [pageW, setPageW] = useState(0);
  const [pageH, setPageH] = useState(0);
  const goTab = (t: Tab) => {
    setTab(t); // o destaque muda na hora; a página acompanha sem esperar animação
    pager.current?.scrollTo({ x: t === "foods" ? 0 : pageW, animated: false });
  };

  const remove = async (item: NonNullable<typeof menu>) => {
    setMenu(null);
    const base = item.kind === "foods" ? "/api/foods" : "/api/recipes";
    // Some da lista na hora; se o servidor recusar, volta e avisa.
    const keepFoods = foods;
    const keepRecipes = recipes;
    if (item.kind === "foods") setFoods((cur) => cur?.filter((f) => f._id !== item.id) ?? cur);
    else setRecipes((cur) => cur?.filter((r) => r._id !== item.id) ?? cur);
    try {
      await call(`${base}/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      void load();
      toast({
        message: `${item.name} excluído`,
        action: {
          label: "Desfazer",
          onPress: () => {
            call(`${base}/${encodeURIComponent(item.id)}/restore`, { method: "POST", body: {} })
              .then(load)
              .catch((e: unknown) => toast({ message: errorMessage(e) }));
          },
        },
      });
    } catch (e) {
      setFoods(keepFoods);
      setRecipes(keepRecipes);
      toast({ message: errorMessage(e) });
    }
  };

  const selectedFoods = (foods ?? []).filter((f) => selected?.includes(f._id));
  const toggle = (id: string) =>
    setSelected((cur) => {
      if (!cur) return cur;
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      return next.length ? next : null; // desmarcou o último: sai da seleção
    });

  const removeSelected = async () => {
    setConfirmDelete(false);
    const items = selectedFoods;
    setBusy(true);
    const results = await Promise.allSettled(items.map((f) => call(`/api/foods/${encodeURIComponent(f._id)}`, { method: "DELETE" })));
    setBusy(false);
    const done = items.filter((_, i) => results[i]!.status === "fulfilled");
    const failed = results.flatMap((r, i) => (r.status === "rejected" ? [`${items[i]!.name}: ${errorMessage(r.reason)}`] : []));
    setSelected(null);
    await load();
    toast({
      message: failed.length
        ? `${done.length} excluído${done.length === 1 ? "" : "s"}. Não foi possível excluir ${failed[0]}${failed.length > 1 ? ` (e mais ${failed.length - 1})` : ""}`
        : `${done.length} ${done.length === 1 ? "alimento excluído" : "alimentos excluídos"}`,
      duration: failed.length ? 10000 : 15000,
      ...(done.length
        ? {
            action: {
              label: "Desfazer",
              onPress: () => {
                Promise.allSettled(done.map((f) => call(`/api/foods/${encodeURIComponent(f._id)}/restore`, { method: "POST", body: {} })))
                  .then(load)
                  .catch((e: unknown) => toast({ message: errorMessage(e) }));
              },
            },
          }
        : {}),
    });
  };

  const group = async (input: { name: string; servings: number; grams: Record<string, number> }) => {
    setBusy(true);
    try {
      const { recipe } = await call<{ recipe: ResolvedRecipe }>("/api/recipes", {
        method: "POST",
        body: {
          name: input.name,
          servings: input.servings,
          ingredients: selectedFoods.map((f) => ({ type: "food", refId: f._id, grams: input.grams[f._id]! })),
        },
      });
      setGroupOpen(false);
      setSelected(null);
      await load();
      toast({ message: `Receita "${recipe.name}" criada` });
      router.push({ pathname: "/recipe/[id]", params: { id: recipe._id } });
    } catch (e) {
      toast({ message: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const open = (kind: Tab, id: string) =>
    router.push(kind === "foods" ? { pathname: "/food/[id]", params: { id } } : { pathname: "/recipe/[id]", params: { id } });

  // As duas páginas só são redesenhadas quando os dados mudam: trocar de aba (toque ou deslize) não mexe nas listas.
  const foodsPage = useMemo(
    () => (
        <FlatList
          data={shownFoods}
          keyExtractor={(f) => f._id}
          contentContainerStyle={s.list}
          initialNumToRender={8}
          windowSize={5}
          removeClippedSubviews
          ListEmptyComponent={
            <Text style={s.empty}>
              {q ? "Nenhum alimento encontrado." : "Cadastre os alimentos que você come e não estão na TACO (ex.: whey, pão de forma da sua marca)."}
            </Text>
          }
          renderItem={({ item }) => {
            const p = cardPortion(item);
            return (
              <ItemCard
                id={item._id}
                name={item.name}
                lines={[item.brand ? `${item.brand} · ${p.label}` : p.label, `Criado em ${createdDate(item.createdAt)}`]}
                n={scaleNutrients(item.per100g, p.grams)}
                unit="kcal"
                onPress={() => (selected ? toggle(item._id) : open("foods", item._id))}
                onLongPress={() => (selected ? toggle(item._id) : setMenu({ kind: "foods", id: item._id, name: item.name }))}
                selecting={selected != null}
                selected={selected?.includes(item._id) ?? false}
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
          contentContainerStyle={s.list}
          initialNumToRender={8}
          windowSize={5}
          removeClippedSubviews
          ListEmptyComponent={
            <Text style={s.empty}>{q ? "Nenhuma receita encontrada." : "Crie receitas com alimentos e outras receitas, ou agrupe itens do Diário."}</Text>
          }
          ListFooterComponent={shownRecipes.length ? <Text style={s.footnote}>Valores sempre por porção. Segure um card para Criar cópia ou Excluir.</Text> : null}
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
                `Rende ${fmt(entry.recipe.servings, 1)} · 1 porção = ${fmt(entry.recipe.servingGrams, 0)} g`,
                `${entry.recipe.ingredients.length} ${entry.recipe.ingredients.length === 1 ? "ingrediente" : "ingredientes"}${entry.recipe.fromDiary ? " · do Diário" : ""}`,
                `Criada em ${createdDate(entry.recipe.createdAt)}`,
              ]}
              n={scaleNutrients(entry.recipe.per100g, entry.recipe.servingGrams)}
              unit="kcal/porção"
              onPress={() => open("recipes", entry.recipe._id)}
              onLongPress={() => setMenu({ kind: "recipes", id: entry.recipe._id, name: entry.recipe.name })}
              s={s}
            />
            )
          }
        />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recipeRows, shownRecipes.length, q, selected, closedGroups, s],
  );

  const loading = foods == null || recipes == null;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      {selected && (
        <View style={s.selectionHeader}>
          <Text style={s.selectionCount} accessibilityRole="header">
            {selected.length} {selected.length === 1 ? "selecionado" : "selecionados"}
          </Text>
          <Pressable onPress={() => setSelected(shownFoods.map((f) => f._id))} accessibilityRole="button" hitSlop={8}>
            <Text style={{ color: c.primary, fontWeight: "600" }}>Todos</Text>
          </Pressable>
          <Pressable onPress={() => setSelected(null)} accessibilityRole="button" hitSlop={8}>
            <Text style={{ color: c.primary, fontWeight: "600" }}>Cancelar</Text>
          </Pressable>
        </View>
      )}
      <View style={[s.header, selected && { display: "none" }]}>
        <Text style={s.title} accessibilityRole="header">
          Meus itens
        </Text>
        <View style={s.search}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={tab === "foods" ? "Buscar nos meus alimentos" : "Buscar nas minhas receitas"}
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
        <View style={s.tabs}>
          {(
            [
              { id: "foods", label: "Meus Alimentos", n: foods?.length },
              { id: "recipes", label: "Minhas Receitas", n: recipes?.length },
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
              <Text style={[s.tabText, tab === t.id && { color: c.text, fontWeight: "700" }]}>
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
        <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />
      ) : (
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          scrollEnabled={!selected}
          showsHorizontalScrollIndicator={false}
          onLayout={(e) => {
            setPageW(e.nativeEvent.layout.width);
            setPageH(e.nativeEvent.layout.height);
          }}
          scrollEventThrottle={16}
          // A aba muda assim que a outra página passa da metade, sem esperar o fim do deslize.
          onScroll={(e) => pageW && setTab(e.nativeEvent.contentOffset.x / pageW > 0.5 ? "recipes" : "foods")}
          style={{ flex: 1 }}
        >
          {pageW > 0 && (
            <>
              <View style={{ width: pageW, height: pageH }}>{foodsPage}</View>
              <View style={{ width: pageW, height: pageH }}>{recipesPage}</View>
            </>
          )}
        </ScrollView>
      )}

      {selected ? (
        <View style={s.selectionBar}>
          <Button label="Agrupar como receita" kind="secondary" onPress={() => setGroupOpen(true)} style={{ flex: 1 }} />
          <Button label="Excluir" kind="danger" onPress={() => setConfirmDelete(true)} style={{ flex: 1 }} />
        </View>
      ) : (
      <Pressable
        onPress={() => router.push(tab === "foods" ? { pathname: "/food/[id]", params: { id: "new" } } : { pathname: "/recipe/[id]", params: { id: "new" } })}
        accessibilityRole="button"
        style={({ pressed }) => [s.fab, pressed && { opacity: 0.8 }]}
      >
        <Text style={s.fabText}>{tab === "foods" ? "+ Novo alimento" : "+ Nova receita"}</Text>
      </Pressable>
      )}

      <GroupFoodsSheet visible={groupOpen} foods={selectedFoods} busy={busy} onClose={() => setGroupOpen(false)} onConfirm={(input) => void group(input)} />
      <Sheet visible={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Excluir ${selectedFoods.length} ${selectedFoods.length === 1 ? "alimento" : "alimentos"}?`}>
        <View style={{ gap: 10 }}>
          <Text style={{ color: c.textMuted, fontSize: 14 }}>
            {selectedFoods.length <= 3 ? selectedFoods.map((f) => f.name).join(", ") : `${selectedFoods.slice(0, 3).map((f) => f.name).join(", ")} e mais ${selectedFoods.length - 3}`}. Os lançamentos
            já feitos no Diário não mudam. Alimento que é ingrediente de uma receita não é excluído. Dá para desfazer logo depois.
          </Text>
          <Button label="Excluir" kind="danger" onPress={() => void removeSelected()} busy={busy} />
          <Button label="Cancelar" kind="link" onPress={() => setConfirmDelete(false)} />
        </View>
      </Sheet>

      <Sheet visible={confirmOne != null} onClose={() => setConfirmOne(null)} title={`Excluir ${confirmOne?.kind === "recipes" ? "receita" : "alimento"}?`}>
        <View style={{ gap: 10 }}>
          <Text style={{ color: c.textMuted, fontSize: 14 }}>
            {confirmOne?.name}. Os lançamentos já feitos no Diário não mudam. Dá para desfazer logo depois.
          </Text>
          <Button
            label="Excluir"
            kind="danger"
            onPress={() => {
              const item = confirmOne;
              setConfirmOne(null);
              if (item) void remove(item);
            }}
          />
          <Button label="Cancelar" kind="link" onPress={() => setConfirmOne(null)} />
        </View>
      </Sheet>

      <Sheet visible={menu != null} onClose={() => setMenu(null)} title={menu?.name}>
        {menu && (
          <View>
            {[
              ...(menu.kind === "foods"
                ? [
                    {
                      icon: "list" as const,
                      label: "Selecionar vários",
                      hint: "Para agrupar em receita ou excluir de uma vez",
                      onPress: () => {
                        setMenu(null);
                        setSelected([menu.id]);
                      },
                    },
                  ]
                : []),
              {
                icon: "copy" as const,
                label: "Criar cópia",
                hint: menu.kind === "foods" ? "Abre um novo alimento com estes valores" : "Abre uma nova receita com estes ingredientes",
                onPress: () => {
                  setMenu(null);
                  router.push(
                    menu.kind === "foods"
                      ? { pathname: "/food/[id]", params: { id: "new", copyOf: menu.id } }
                      : { pathname: "/recipe/[id]", params: { id: "new", copyOf: menu.id } },
                  );
                },
              },
              { icon: "trash" as const, label: "Excluir", hint: "Sempre pede confirmação; dá para desfazer logo depois", danger: true, onPress: () => { setConfirmOne(menu); setMenu(null); } },
            ].map((a) => (
              <Pressable key={a.label} onPress={a.onPress} accessibilityRole="button" accessibilityLabel={a.label} style={({ pressed }) => [s.action, pressed && { opacity: 0.6 }]}>
                <Icon name={a.icon} size={22} color={a.danger ? c.negative : c.text} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.actionLabel, a.danger && { color: c.negative }]}>{a.label}</Text>
                  <Text style={s.actionHint}>{a.hint}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}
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
  onPress,
  onLongPress,
  selecting,
  selected,
  s,
}: {
  id: string;
  name: string;
  lines: string[];
  n: Nutrients;
  unit: string;
  onPress: () => void;
  onLongPress: () => void;
  selecting?: boolean;
  selected?: boolean;
  s: ReturnType<typeof styles>;
}) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      accessibilityState={selecting ? { checked: !!selected } : undefined}
      style={({ pressed }) => [s.card, selected && { borderColor: c.primary }, pressed && { opacity: 0.7 }]}
    >
      <View style={s.cardTop}>
        {selecting && <Checkbox on={!!selected} c={c} />}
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
        <View style={{ alignItems: "flex-end", width: 76 }}>
          <Text style={s.cardKcal}>{fmt(n.kcal, 0)}</Text>
          <Text style={s.cardLine}>{unit}</Text>
        </View>
      </View>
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
    </Pressable>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { backgroundColor: c.surface, paddingHorizontal: 16, paddingTop: 12, gap: 12 },
    title: { fontSize: 22, fontWeight: "700", color: c.text },
    search: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, paddingHorizontal: 12 },
    tabs: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.border },
    tab: { flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: "transparent", minHeight: 44 },
    tabText: { fontSize: 13, color: c.textMuted },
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
    fabText: { color: c.onPrimary, fontSize: 15, fontWeight: "600" },
    action: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, paddingVertical: 6 },
    actionLabel: { color: c.text, fontSize: 15, fontWeight: "600" },
    actionHint: { color: c.textMuted, fontSize: 12, marginTop: 1 },
  });
