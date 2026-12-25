import { FavoriteStar } from "@/components/FavoriteStar";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDiscardGuard } from "@/useDiscardGuard";
import { useFormDraft } from "@/useFormDraft";
import { OutdatedEntriesSheet } from "@/components/OutdatedEntriesSheet";
import { UsageSheet } from "@/components/UsageSheet";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useHoldReorder } from "@/useHoldReorder";
import { useDoubleTap } from "@/useDoubleTap";
import { MacroRing } from "@/components/MacroRing";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CARB_LABELS,
  FAT_LABELS,
  PROTEIN_LABELS,
  recipeQuality,
  recipeTotals,
  scaleNutrients,
  type ResolvedIngredient,
  type ResolvedRecipe,
} from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { CalendarPicker } from "@/components/DiarySheets";
import { AlertsLine, CardTitle, Field, FormCard } from "@/components/ItemForm";
import { QuantityEditor, type QuantityValue } from "@/components/QuantityEditor";
import { useDiary } from "@/diary";
import { errorMessage } from "@/diaryActions";
import { cachedFood } from "@/foodCache";
import { createdDate, dayName, fmt, parseQuantity, todayISO } from "@/format";
import { foodServings, ingredientQty, macroLine, NUTRIENT_TABLE, onIngredientPicked, takeRecipeDraft } from "@/items";
import { usePalette, type Palette } from "@/theme";
import { Button, Chip, Icon, Sheet, useToast } from "@/ui";

/**
 * Receita: ingredientes (alimentos ou outras receitas), rendimento, peso da
 * receita inteira pronta e descritivo livre. Valores por porção calculados ao vivo.
 * id "new" cria (com copyOf, a partir de outra); view=1 abre só para ver.
 */
export default function RecipeScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; copyOf?: string; view?: string; name?: string; fromEntry?: string }>();
  const { id, copyOf, view, fromEntry } = params;
  const { call } = useAuth();
  const toast = useToast();
  const isNew = id === "new";

  const [original, setOriginal] = useState<ResolvedRecipe | null>(null);
  // Versão de quando a tela abriu: o aviso "outros lançamentos" compara com ela, mesmo depois de salvamentos automáticos.
  const firstOriginal = useRef<ResolvedRecipe | null>(null);
  const [loading, setLoading] = useState(!isNew || !!copyOf || !!fromEntry);
  const [readOnly, setReadOnly] = useState(!isNew && view === "1");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(isNew && !copyOf ? (params.name ?? "") : "");
  const [description, setDescription] = useState("");
  const [ingredients, setIngredients] = useState<ResolvedIngredient[]>([]);
  const rootRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const reorder = useHoldReorder({
    count: ingredients.length,
    rootRef,
    scrollBy: (dy) => {
      scrollY.current = Math.max(0, scrollY.current + dy);
      scrollRef.current?.scrollTo({ y: scrollY.current, animated: false });
    },
    onMove: (from, to) =>
      setIngredients((list) => {
        const next = [...list];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item!);
        return next;
      }),
  });
  const [servingsText, setServingsText] = useState("1");
  const [cookedText, setCookedText] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [usageOpen, setUsageOpen] = useState(false);
  const [askOthers, setAskOthers] = useState(false);
  // Rascunho a partir de um lançamento: receita idêntica que o usuário já tem (se houver).
  const [existing, setExisting] = useState<{ _id: string; name: string } | null>(null);

  // Receita aberta por "Agrupar" em Meus itens: nasce como rascunho, sem nome e com os ingredientes já colocados.
  useEffect(() => {
    if (!isNew || copyOf || fromEntry) return;
    const d = takeRecipeDraft();
    if (d) setIngredients(d.ingredients);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isNew || !fromEntry) return;
    let alive = true;
    type Draft = { name: string; description?: string | null; ingredients: ResolvedIngredient[]; servings: number; cookedWeightG?: number | null };
    call<{ draft: Draft; existing: { _id: string; name: string } | null }>(`/api/recipes/draft?entryId=${encodeURIComponent(fromEntry)}`)
      .then(({ draft, existing: same }) => {
        if (!alive) return;
        setName(draft.name);
        setDescription(draft.description ?? "");
        setIngredients(draft.ingredients.filter((i) => !i.missing));
        setServingsText(String(draft.servings).replace(".", ","));
        setCookedText(draft.cookedWeightG ? String(draft.cookedWeightG).replace(".", ",") : "");
        setExisting(same);
      })
      .catch((e: unknown) => alive && setError(errorMessage(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [fromEntry, isNew, call]);

  useEffect(() => {
    const source = isNew ? copyOf : id;
    if (!source) return;
    let alive = true;
    call<{ recipe: ResolvedRecipe }>(`/api/recipes/${encodeURIComponent(source)}`)
      .then(({ recipe }) => {
        if (!alive) return;
        setOriginal(recipe);
        if (!firstOriginal.current) firstOriginal.current = recipe;
        setName(isNew ? `${recipe.name} (cópia)` : recipe.name);
        setDescription(recipe.description ?? "");
        setIngredients(recipe.ingredients.filter((i) => !i.missing));
        setServingsText(String(recipe.servings).replace(".", ","));
        setCookedText(recipe.cookedWeightG ? String(recipe.cookedWeightG).replace(".", ",") : "");
      })
      .catch((e: unknown) => alive && setError(errorMessage(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id, copyOf, isNew, call]);

  const servings = parseQuantity(servingsText);
  const cooked = parseQuantity(cookedText);
  const totals = recipeTotals(ingredients, servings ?? 1, cooked);
  const quality = recipeQuality(ingredients, totals.per100g);
  const portion = scaleNutrients(totals.per100g, totals.servingGrams);
  const doubleTap = useDoubleTap(() => setReadOnly(false), readOnly && !isNew);

  // Mudanças ainda não salvas: o botão de lançar só existe na receita salva, para o lançamento
  // nunca sair com uma versão diferente da que está na tela.
  const dirty =
    !!original &&
    (name.trim() !== original.name ||
      description.trim() !== (original.description ?? "") ||
      servings !== original.servings ||
      (cooked ?? null) !== (original.cookedWeightG ?? null) ||
      JSON.stringify(ingredients.map((i) => [i.type, i.refId, i.grams])) !==
        JSON.stringify(original.ingredients.filter((i) => !i.missing).map((i) => [i.type, i.refId, i.grams])));

  // Alterações ainda não salvas (receita nova com algum conteúdo, ou receita salva editada).
  const unsaved = !readOnly && (original && !isNew ? dirty : !!name.trim() || !!description.trim() || ingredients.length > 0);
  // Rascunho no aparelho: se o app for para segundo plano com alterações, elas voltam ao reabrir esta tela.
  const clearDraft = useFormDraft({
    screenKey: `recipe:${isNew ? "new" : id}`,
    ready: !loading && !readOnly,
    dirty: !!unsaved,
    get: () => ({ name, description, ingredients, servingsText, cookedText }),
    apply: (d) => {
      setName(d.name);
      setDescription(d.description);
      setIngredients(d.ingredients);
      setServingsText(d.servingsText);
      setCookedText(d.cookedText);
    },
    onRestored: () => toast({ message: "Rascunho recuperado" }),
  });
  const allowLeaving = useDiscardGuard(unsaved, clearDraft);

  /**
   * Salva sozinho antes de a tela perder o foco (abrir os detalhes de um ingrediente, por exemplo):
   * só receita já existente, em edição, com alterações e dados válidos. Receita nova não é criada,
   * fica como rascunho; se não der para salvar, nada se perde.
   */
  const autoSave = async () => {
    if (isNew || readOnly || !dirty || busy) return;
    if (!name.trim() || ingredients.length === 0 || !servings) return;
    try {
      const { recipe } = await call<{ recipe: ResolvedRecipe }>(`/api/recipes/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: {
          name: name.trim(),
          description: description.trim() || null,
          ingredients: ingredients.map(({ type, refId, grams, serving }) => ({ type, refId, grams, ...(serving ? { serving } : {}) })),
          servings,
          cookedWeightG: cooked ?? null,
        },
      });
      setOriginal(recipe);
      clearDraft();
      toast({ message: "Receita salva" });
    } catch {
      /* continua como rascunho */
    }
  };

  const addIngredient = async () => {
    await autoSave();
    onIngredientPicked((ing) => setIngredients((list) => [...list, ing]));
    router.push({ pathname: "/pick-ingredient", params: isNew ? {} : { exclude: id } });
  };

  const save = async () => {
    if (!name.trim()) return setError("Dê um nome à receita.");
    if (ingredients.length === 0) return setError("Adicione pelo menos 1 ingrediente.");
    if (!servings) return setError("Informe quantas porções a receita rende.");
    const body = {
      name: name.trim(),
      description: description.trim() || null,
      ingredients: ingredients.map(({ type, refId, grams, serving }) => ({ type, refId, grams, ...(serving ? { serving } : {}) })),
      servings,
      cookedWeightG: cooked ?? null,
      ...(isNew && copyOf ? { copiedFrom: copyOf } : {}),
      ...(isNew && fromEntry ? { linkEntryId: fromEntry } : {}),
    };
    setBusy(true);
    setError(null);
    try {
      const { recipe } = isNew
        ? await call<{ recipe: ResolvedRecipe }>("/api/recipes", { body })
        : await call<{ recipe: ResolvedRecipe }>(`/api/recipes/${encodeURIComponent(id)}`, { method: "PATCH", body });
      allowLeaving();
      clearDraft();
      toast({ message: `${recipe.name} salva` });
      // Mudou ingredientes ou rendimento de uma receita já lançada: pergunta pelos outros lançamentos dela.
      const valuesChanged =
        !isNew &&
        !!(firstOriginal.current ?? original) &&
        (servings !== (firstOriginal.current ?? original)!.servings ||
          (cooked ?? null) !== ((firstOriginal.current ?? original)!.cookedWeightG ?? null) ||
          JSON.stringify(ingredients.map((i) => [i.type, i.refId, i.grams])) !==
            JSON.stringify((firstOriginal.current ?? original)!.ingredients.filter((i) => !i.missing).map((i) => [i.type, i.refId, i.grams])));
      if (valuesChanged) setAskOthers(true);
      else router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <Stack.Screen
      options={{
        title: isNew ? "Nova receita" : "Receita",
        headerRight:
          !isNew && original
            ? () => (
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <FavoriteStar id={original._id} name={original.name} />
                  <Button label="Criar cópia" kind="link" onPress={() => router.replace({ pathname: "/recipe/[id]", params: { id: "new", copyOf: original._id } })} />
                </View>
              )
            : undefined,
      }}
    />
  );

  if (loading || (!isNew && !original)) {
    return (
      <View style={s.center}>
        {header}
        {loading ? <ActivityIndicator color={c.primary} /> : <Text style={s.error}>{error ?? "Receita não encontrada."}</Text>}
      </View>
    );
  }

  const editingIng = editing != null ? ingredients[editing] : null;

  /** Tira o ingrediente da lista, com "Desfazer" para pôr de volta no mesmo lugar. */
  const removeIngredient = (index: number) => {
    const removed = ingredients[index];
    if (!removed) return;
    setIngredients((list) => list.filter((_, j) => j !== index));
    toast({
      message: `${removed.name} removido`,
      action: {
        label: "Desfazer",
        onPress: () =>
          setIngredients((list) => {
            const next = [...list];
            next.splice(Math.min(index, next.length), 0, removed);
            return next;
          }),
      },
    });
  };

  return (
    <KeyboardAvoidingView ref={rootRef} style={{ flex: 1 }} behavior="padding">
      {header}
      <ScrollView ref={scrollRef} onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" scrollEnabled={!reorder.drag} {...doubleTap}>
        <FormCard>
          {original && !isNew && (
            <Text style={{ color: c.textMuted, fontSize: 12 }} accessibilityLabel={`Criada em ${createdDate(original.createdAt)}`}>
              Criada em {createdDate(original.createdAt)}
            </Text>
          )}
          <Field label="Nome" a11y="Nome da receita" value={name} onChangeText={setName} editable={!readOnly} placeholder="Ex.: Marmita frango, arroz e feijão" autoFocus={isNew && !params.name && !copyOf && !fromEntry} />
          {ingredients.length > 0 && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={{ color: c.text, fontSize: 14 }}>Rende <Text style={{ fontWeight: "700" }}>{fmt(servings ?? 1, 0)}</Text> {(servings ?? 1) === 1 ? "porção" : "porções"}</Text>
                <Text style={{ color: c.text, fontSize: 14 }}>Porção: <Text style={{ fontWeight: "700" }}>{fmt(totals.servingGrams, 0)} g</Text></Text>
                <Text style={{ color: c.textMuted, fontSize: 12 }}>Peso total: {fmt(totals.totalWeightG, 0)} g</Text>
              </View>
              <View style={{ alignItems: "center", gap: 4 }}>
                <MacroRing kcal={totals.per100g.kcal} carbs={totals.per100g.carbsTotal} protein={totals.per100g.protein} fat={totals.per100g.fat} />
                <Text style={{ color: c.textMuted, fontSize: 11 }}>por 100 g</Text>
              </View>
            </View>
          )}
          <Field
            label="Descrição (opcional)"
            a11y="Descrição da receita"
            value={description}
            onChangeText={setDescription}
            editable={!readOnly}
            multiline
            placeholder="Descrição, ingredientes, modo de preparo ou observações"
          />
        </FormCard>

        <FormCard>
          <CardTitle title="Ingredientes" right={<Text style={s.muted}>{ingredients.length}</Text>} />
          {ingredients.length === 0 && <Text style={s.muted}>Adicione alimentos ou outras receitas suas.</Text>}
          {ingredients.map((ing, i) => {
            const n = scaleNutrients(ing.per100g, ing.grams);
            return (
              <View key={`${ing.type}:${ing.refId}:${i}`} ref={reorder.rowRef(i)} collapsable={false} style={reorder.drag?.from === i ? { opacity: 0.35 } : undefined}>
              {reorder.drag?.gapBefore === i && <DropLine c={c} />}
              <Pressable
                onPress={readOnly ? undefined : () => setEditing(i)}
                style={({ pressed }) => [s.ingRow, pressed && { opacity: 0.6 }]}
                accessibilityRole={readOnly ? undefined : "button"}
                accessibilityLabel={`${ing.name} · ${ingredientQty(ing)}`}
              >
                {!readOnly && ingredients.length > 1 && (
                  <View {...reorder.handleProps(i)} accessible accessibilityLabel={`Arrastar ${ing.name}`} hitSlop={8} style={{ width: 28, height: 40, alignItems: "center", justifyContent: "center", marginLeft: -6 }}>
                    <Icon name="menu" size={18} color={c.textSubtle} />
                  </View>
                )}
                <Pressable
                  onPress={async () => {
                    await autoSave();
                    router.push({ pathname: ing.type === "recipe" ? "/recipe/[id]" : "/food/[id]", params: { id: ing.refId, view: "1" } } as never);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Detalhes de ${ing.name}`}
                  style={({ pressed }) => ({ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
                >
                  <Icon name="details" size={19} color={c.textSubtle} />
                </Pressable>
                {/* 1ª linha: nome · 2ª: peso selecionado · 3ª: calorias, C, G e P desse peso. */}
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={s.ingName}>{ing.name}</Text>
                  <Text style={s.ingQty}>
                    {ing.type === "recipe" ? "Receita · " : ""}
                    {ingredientQty(ing)}
                  </Text>
                  <Text style={s.small}>
                    {fmt(n.kcal, 0)} kcal · {macroLine(n)}
                  </Text>
                </View>
                {!readOnly && (
                  <Pressable
                    onPress={() => removeIngredient(i)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Remover ${ing.name}`}
                    style={({ pressed }) => ({ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
                  >
                    <Icon name="trash" size={18} color={c.negative} />
                  </Pressable>
                )}
              </Pressable>
              </View>
            );
          })}
          {reorder.drag?.gapBefore === ingredients.length && <DropLine c={c} />}
          {!readOnly && (
            <Pressable onPress={addIngredient} accessibilityRole="button" accessibilityLabel="Adicionar ingrediente" style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={s.link}>+ Adicionar</Text>
            </Pressable>
          )}
        </FormCard>

        <FormCard>
          <CardTitle title="Rendimento" right={<Text style={s.muted}>Soma dos ingredientes <Text style={{ fontWeight: "700", color: c.text }}>{fmt(totals.totalRawG, 0)} g</Text></Text>} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Field label="Rende quantas porções" a11y="Porções que a receita rende" value={servingsText} onChangeText={setServingsText} keyboardType="decimal-pad" editable={!readOnly} style={{ flex: 1 }} center />
            <Field
              label="Peso da receita INTEIRA pronta (g)"
              a11y="Peso da receita inteira pronta"
              value={cookedText}
              onChangeText={setCookedText}
              keyboardType="decimal-pad"
              editable={!readOnly}
              placeholder={fmt(totals.totalRawG, 0)}
              style={{ flex: 1.4 }}
              center
            />
          </View>
          <Text style={s.small}>Sem o peso pronto, vale a soma dos ingredientes crus. Pese a panela pronta para o cálculo por grama ficar certo.</Text>
          <Text style={[s.link, { fontSize: 15 }]}>1 porção = {fmt(totals.servingGrams, 0)} g</Text>
        </FormCard>

        <FormCard>
          <CardTitle title={`Por porção (${fmt(totals.servingGrams, 0)} g)`} right={<Text style={[s.kcal, { fontSize: 17 }]}>{fmt(portion.kcal, 0)} kcal</Text>} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[
              { label: "Carboidratos", v: portion.carbsTotal },
              { label: "Gorduras", v: portion.fat },
              { label: "Proteínas", v: portion.protein },
            ].map((m) => (
              <View key={m.label} style={s.macroBox}>
                <Text style={s.small}>{m.label}</Text>
                <Text style={{ fontWeight: "700", color: c.text, fontSize: 15 }}>{fmt(m.v, 0)} g</Text>
              </View>
            ))}
          </View>
          {quality.protein && (
            <Text style={s.small}>
              Proteína {PROTEIN_LABELS[quality.protein].toLowerCase()}
              {quality.proteinNote ? `: ${quality.proteinNote}.` : "."}
            </Text>
          )}
          {(quality.carbSpeed || quality.fat) && (
            <Text style={s.small}>
              {[quality.carbSpeed && `Carboidrato ${CARB_LABELS[quality.carbSpeed].toLowerCase()}`, quality.fat && `Gorduras ${FAT_LABELS[quality.fat].toLowerCase()}`]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          )}
          <AlertsLine per100g={totals.per100g} />
          <Text style={[s.small, { color: c.textSubtle }]}>Qualidade estimada: proteína ponderada pela proteína de cada ingrediente.</Text>
        </FormCard>

        <FormCard>
          <CardTitle title="Nutrientes" right={<Text style={s.muted}>100 g · 1 porção</Text>} />
          {NUTRIENT_TABLE.filter((f) => f.key !== "kcal").map((f) => {
            const per100 = totals.per100g[f.key] as number | null | undefined;
            const perPortion = portion[f.key] as number | null | undefined;
            const unit = f.unit === "mg" ? "mg" : "g";
            const show = (v: number | null | undefined) => (v == null ? "—" : `${fmt(v, unit === "mg" ? 0 : 1)} ${unit}`);
            return (
              <View key={f.key} style={s.nutrientRow} accessible accessibilityLabel={`${f.label}: ${show(per100)} em 100 g, ${show(perPortion)} por porção`}>
                <Text style={{ flex: 1, color: f.sub ? c.textMuted : c.text, fontSize: f.sub ? 13 : 14, paddingLeft: f.sub ? 16 : 0 }}>{f.label}</Text>
                <Text style={s.nutrientValue}>{show(per100)}</Text>
                <Text style={[s.nutrientValue, { fontWeight: "700" }]}>{show(perPortion)}</Text>
              </View>
            );
          })}
          <Text style={[s.small, { color: c.textSubtle }]}>Soma dos ingredientes que informam cada nutriente; "—" quando nenhum informa.</Text>
        </FormCard>

        {isNew && fromEntry && existing && (
          <View style={{ backgroundColor: c.warningSoft, borderRadius: 12, padding: 12, gap: 8 }}>
            <Text style={{ color: c.text, fontSize: 13, lineHeight: 19 }}>Você já tem a receita “{existing.name}” igual a esta.</Text>
            <Button
              label="Usar a existente"
              kind="secondary"
              onPress={() =>
                void (async () => {
                  try {
                    await call(`/api/diary/${encodeURIComponent(fromEntry)}/relink`, { method: "POST", body: { recipeId: existing._id } });
                    toast({ message: "Lançamento ligado à receita existente" });
                    allowLeaving();
                    clearDraft();
                    router.back();
                  } catch (e) {
                    setError(errorMessage(e));
                  }
                })()
              }
            />
          </View>
        )}
        {!isNew && original && <Button label="Onde foi usado" kind="secondary" onPress={() => setUsageOpen(true)} />}
        {!isNew && original && !readOnly && !dirty && <Button label="Lançar no Diário" kind="secondary" onPress={() => setLogOpen(true)} />}
        {!isNew && original && !readOnly && dirty && <Text style={[s.small, { color: c.textSubtle }]}>Salve as mudanças para lançar esta receita no Diário.</Text>}
        {error && <Text style={s.error}>{error}</Text>}
      </ScrollView>

      <View style={[s.footer, { paddingBottom: 10 + insets.bottom }]}>
        {readOnly ? <Button label="Editar receita" onPress={() => setReadOnly(false)} /> : <Button label="Salvar receita" onPress={save} busy={busy} />}
      </View>

      <Sheet visible={editingIng != null} onClose={() => setEditing(null)} title={editingIng?.name}>
        {editingIng && (
          <View style={{ gap: 12 }}>
            <QuantityEditor
              per100g={editingIng.per100g}
              servings={ingredientServings(editingIng, original)}
              initial={{ grams: editingIng.grams, ...(editingIng.serving ? { serving: editingIng.serving } : {}) }}
              onChange={(v: QuantityValue | null) => {
                if (!v || editing == null) return;
                setIngredients((list) => list.map((x, j) => (j === editing ? { ...x, grams: v.grams, serving: v.serving } : x)));
              }}
            />
            <Button label="Pronto" onPress={() => setEditing(null)} />
            <Button
              label="Remover ingrediente"
              kind="danger"
              onPress={() => {
                setIngredients((list) => list.filter((_, j) => j !== editing));
                setEditing(null);
              }}
            />
          </View>
        )}
      </Sheet>

      {original && <UsageSheet visible={usageOpen} onClose={() => setUsageOpen(false)} type="recipe" id={original._id} title={original.name} />}
      {original && (
        <OutdatedEntriesSheet
          recipeId={original._id}
          visible={askOthers}
          onClose={() => {
            setAskOthers(false);
            router.back();
          }}
        />
      )}
      {original && <LogRecipeSheet visible={logOpen} recipe={original} onClose={() => setLogOpen(false)} />}
      {reorder.drag && ingredients[reorder.drag.from] && (
        <View pointerEvents="none" style={[s.ghost, { top: reorder.drag.y - 26, transform: [{ scale: 1.03 }] }]}>
          <Icon name="move" size={18} color={c.primary} />
          <Text style={{ flex: 1, color: c.text, fontWeight: "600", fontSize: 14 }} numberOfLines={1}>
            {ingredients[reorder.drag.from]!.name} · {ingredientQty(ingredients[reorder.drag.from]!)}
          </Text>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** Porções de um ingrediente: as do alimento (se estiver no cache) ou a porção da receita. */
/** Marcador de onde o ingrediente vai cair: bolinha e linha fina, sem ocupar espaço na lista. */
function DropLine({ c }: { c: ReturnType<typeof usePalette> }) {
  return (
    <View pointerEvents="none" style={{ height: 0, zIndex: 20 }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: -6, flexDirection: "row", alignItems: "center" }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.primary }} />
        <View style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: c.primary, marginLeft: -2 }} />
      </View>
    </View>
  );
}

function ingredientServings(ing: ResolvedIngredient, parent: ResolvedRecipe | null) {
  if (ing.type === "food") {
    const food = cachedFood(ing.refId);
    return food ? foodServings(food) : [];
  }
  // Porção da receita aninhada: a salva (gramas ÷ quantidade) quando houver.
  if (ing.serving) return [{ name: ing.serving.name, grams: ing.grams / ing.serving.quantity }];
  void parent;
  return [];
}

/** Lança a receita no Diário: quantidade (porções ou gramas), refeição e dia. */
function LogRecipeSheet({ visible, recipe, onClose }: { visible: boolean; recipe: ResolvedRecipe; onClose: () => void }) {
  const c = usePalette();
  const { user } = useAuth();
  const { add } = useDiary();
  const toast = useToast();
  const meals = useMemo(() => [...(user?.settings.mealSlots ?? [])].sort((a, b) => a.order - b.order), [user]);
  const [value, setValue] = useState<QuantityValue | null>(null);
  const [meal, setMeal] = useState(meals[0]?.id ?? "");
  const [date, setDate] = useState(todayISO());
  const [calendar, setCalendar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initial = useMemo(() => ({ grams: recipe.servingGrams, serving: { name: "porção", quantity: 1 } }), [recipe.servingGrams]);
  useEffect(() => {
    if (!visible) return;
    setValue(initial);
    setDate(todayISO());
    setCalendar(false);
    setError(null);
  }, [visible, initial]);
  const mealName = meals.find((m) => m.id === meal)?.name ?? "";

  const submit = async () => {
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      await add({ date, mealSlotId: meal, type: "recipe", refId: recipe._id, grams: value.grams, ...(value.serving ? { serving: value.serving } : {}) });
      toast({ message: `${recipe.name} lançada em ${mealName} de ${dayName(date)}` });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Lançar no Diário">
      <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: "600" }}>Refeição</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {meals.map((m) => (
            <Chip key={m.id} label={m.name} selected={m.id === meal} onPress={() => setMeal(m.id)} />
          ))}
        </View>
        <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: "600" }}>Dia</Text>
        <Pressable
          onPress={() => setCalendar((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel="Escolher dia do lançamento"
          style={{ alignSelf: "flex-start", minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: c.border, justifyContent: "center" }}
        >
          <Text style={{ color: c.text }}>{dayName(date)} ▾</Text>
        </Pressable>
        {calendar && (
          <CalendarPicker
            value={date}
            onChange={(d) => {
              setDate(d);
              setCalendar(false);
            }}
          />
        )}
        {visible && <QuantityEditor per100g={recipe.per100g} servings={[{ name: "porção", grams: recipe.servingGrams }]} initial={initial} onChange={setValue} />}
        {error && <Text style={{ color: c.negative, textAlign: "center" }}>{error}</Text>}
        <Button label="Lançar" onPress={submit} busy={busy} disabled={!value || !meal} />
      </ScrollView>
    </Sheet>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: c.background },
    body: { padding: 12, gap: 10, paddingBottom: 24 },
    muted: { color: c.textMuted, fontSize: 13 },
    small: { color: c.textMuted, fontSize: 12 },
    ingQty: { color: c.textMuted, fontSize: 13 },
    ghost: {
      position: "absolute",
      left: 20,
      right: 20,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: c.surface,
      borderWidth: 1.5,
      borderColor: c.primary,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 11,
      elevation: 10,
      shadowColor: "#000",
      shadowOpacity: 0.25,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
    },
    link: { color: c.primary, fontWeight: "600", fontSize: 13 },
    error: { color: c.negative, textAlign: "center" },
    ingRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
    ingName: { color: c.text, fontSize: 14 },
    kcal: { color: c.text, fontWeight: "700" },
    macroBox: { flex: 1, backgroundColor: c.surfaceAlt, borderRadius: 10, padding: 8, gap: 2 },
    nutrientRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 30 },
    nutrientValue: { width: 78, textAlign: "right", color: c.textMuted, fontSize: 14 },
    footer: { paddingHorizontal: 16, paddingTop: 10, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border },
  });
