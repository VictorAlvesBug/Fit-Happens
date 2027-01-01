import { FavoriteStar } from "@/components/FavoriteStar";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDiscardGuard } from "@/useDiscardGuard";
import { copyNameFor, nameConflict, useMyNames } from "@/myNames";
import { useFormDraft } from "@/useFormDraft";
import { Checkbox } from "@/components/DiarySheets";
import { OutdatedEntriesSheet } from "@/components/OutdatedEntriesSheet";
import { UsageSheet } from "@/components/UsageSheet";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useHoldReorder } from "@/useHoldReorder";
import { useDoubleTap } from "@/useDoubleTap";
import { MacroPanel } from "@/components/MacroPanel";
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
  type DiaryEntry,
  type Nutrients,
  type ResolvedIngredient,
  type ResolvedRecipe,
} from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { PlaceSelector } from "@/components/PlaceSelector";
import { AdjustIngredients, useAdjustIngredients } from "@/components/AdjustIngredients";
import { useMealContext } from "@/mealContext";
import { useShowItemMacros } from "@/plan";
import { AlertsLine, CardTitle, EnterEditContext, Field, FormCard, ReadOnlyNoticeContext } from "@/components/ItemForm";
import { QuantityEditor, type QuantityValue } from "@/components/QuantityEditor";
import { useDiary } from "@/diary";
import { errorMessage } from "@/diaryActions";
import { cachedFood } from "@/foodCache";
import { createdDate, editedDate, dayName, fit4, fmt, mealForNow, nameWithoutBrand, originParts, originText, parseQuantity, todayISO } from "@/format";
import { foodServings, ingredientQty, macroLine, NUTRIENT_FIELDS, NUTRIENT_TABLE, onIngredientPicked, takeRecipeDraft } from "@/items";
import { usePalette, type Palette } from "@/theme";
import { Button, Chip, Icon, Sheet, SkeletonItemScreen, useToast, webSwitch } from "@/ui";
import { NavPressable } from "@/components/NavPressable";

/**
 * Receita: ingredientes (alimentos ou outras receitas), rendimento, peso da
 * receita inteira pronta e descritivo livre. Valores por porção calculados ao vivo.
 * id "new" cria (com copyOf, a partir de outra); abre sempre só para ver; "Editar receita" libera a edição.
 */
export default function RecipeScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; edit?: string; copyOf?: string; view?: string; name?: string; fromEntry?: string }>();
  const { id, copyOf, fromEntry } = params;
  const { call, user } = useAuth();
  const showItemMacros = useShowItemMacros();
  const toast = useToast();
  const isNew = id === "new";

  const [original, setOriginal] = useState<ResolvedRecipe | null>(null);
  // Versão de quando a tela abriu: o aviso "outros lançamentos" compara com ela, mesmo depois de salvamentos automáticos.
  const firstOriginal = useRef<ResolvedRecipe | null>(null);
  const [loading, setLoading] = useState(!isNew || !!copyOf || !!fromEntry);
  const [readOnly, setReadOnly] = useState(!isNew && params.edit !== "1");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(isNew && !copyOf ? (params.name ?? "") : "");
  const [description, setDescription] = useState("");
  // Nomes que eu já uso: avisam de repetição enquanto digito e dão o nome certo à cópia.
  const myNames = useMyNames();
  // A lista de nomes pode já estar carregada quando a receita chega: o nome da cópia precisa dela na hora.
  const myNamesRef = useRef(myNames);
  myNamesRef.current = myNames;
  const copyBase = useRef<string | null>(null);
  const autoCopyName = useRef<string | null>(null);
  const [ingredients, setIngredients] = useState<ResolvedIngredient[]>([]);
  // "Agrupar" no Diário: ao salvar a receita nova, estes lançamentos são trocados por ela.
  const replaceEntries = useRef<DiaryEntry[] | null>(null);
  const [fromDiaryGroup, setFromDiaryGroup] = useState(false);
  // Só existe quando a receita nasce do Agrupar do Diário: ligado, salvar troca os itens pela receita.
  const [replaceInDiary, setReplaceInDiary] = useState(true);
  const diary = useDiary();
  const rootRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const reorder = useHoldReorder({
    count: ingredients.length,
    rootRef,
    getScrollY: () => scrollY.current,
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
    if (d) {
      setIngredients(d.ingredients);
      replaceEntries.current = d.replaceEntries ?? null;
      setFromDiaryGroup(!!d.replaceEntries?.length);
    }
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

  // A lista dos meus nomes chega depois da receita: se o nome da cópia ainda é o que eu sugeri, troca pelo primeiro livre.
  useEffect(() => {
    const base = copyBase.current;
    if (!base || !myNames) return;
    const better = copyNameFor(myNames, "recipe", base, "");
    // Guarda o nome sugerido antes: a função de setName roda depois e já veria o novo valor da referência.
    const suggested = autoCopyName.current;
    setName((cur) => (cur === suggested ? better : cur));
    autoCopyName.current = better;
  }, [myNames]);

  useEffect(() => {
    const source = isNew ? copyOf : id;
    if (!source) return;
    let alive = true;
    call<{ recipe: ResolvedRecipe }>(`/api/recipes/${encodeURIComponent(source)}`)
      .then(({ recipe }) => {
        if (!alive) return;
        setOriginal(recipe);
        if (!firstOriginal.current) firstOriginal.current = recipe;
        if (isNew) {
          copyBase.current = recipe.name;
          autoCopyName.current = copyNameFor(myNamesRef.current, "recipe", recipe.name, "");
          setName(autoCopyName.current);
        } else {
          setName(recipe.name);
        }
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
  // Calorias e macros da receita vêm dos ingredientes: tocar neles explica como mudar.
  const clickToEdit = Platform.OS === "web" && readOnly && !isNew ? () => setReadOnly(false) : null;
  const macrosNotice = useMemo(() => () => toast({ message: "Altere os ingredientes para mudar estes valores." }), [toast]);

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
    screenKey: `recipe:${isNew ? (copyOf ? `copy:${copyOf}` : fromEntry ? `entry:${fromEntry}` : "new") : id}`,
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
  const allowLeaving = useDiscardGuard(unsaved, clearDraft, { active: !isNew && !readOnly, go: () => setReadOnly(true) });

  /**
   * Antes de a tela perder o foco (abrir os detalhes de um ingrediente, por exemplo) as alterações só
   * ficam guardadas como rascunho: nada é salvo na receita. Ao voltar, continuam na tela e ainda podem
   * ser salvas ou descartadas.
   */
  const autoSave = async () => {
    if (isNew || readOnly || !dirty) return;
    clearDraft.stash();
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
    // Nada alterado: salvar só volta à visualização.
    if (!isNew && !dirty) return setReadOnly(true);
    setBusy(true);
    setError(null);
    try {
      const { recipe } = isNew
        ? await call<{ recipe: ResolvedRecipe }>("/api/recipes", { body })
        : await call<{ recipe: ResolvedRecipe }>(`/api/recipes/${encodeURIComponent(id)}`, { method: "PATCH", body });
      if (isNew) allowLeaving();
      clearDraft();
      const group = isNew && replaceInDiary ? replaceEntries.current : null;
      if (group?.length) {
        replaceEntries.current = null;
        const first = group[0]!;
        try {
          await diary.removeMany(group.map((e) => e._id));
          await diary.add({
            date: first.date,
            mealSlotId: first.mealSlotId,
            type: "recipe",
            refId: recipe._id,
            grams: recipe.totalWeightG,
            serving: { name: "porção", quantity: recipe.servings },
          });
        } catch (e) {
          toast({ message: `${recipe.name} salva, mas não deu para trocar os itens no Diário: ${errorMessage(e)}`, kind: "error" });
          router.back();
          return;
        }
      }
      toast({ message: `${recipe.name} salva` });
      // Mudou a composição (macros ou micronutrientes por 100 g) de uma receita já lançada: pergunta pelos outros lançamentos dela.
      // Mudar a ordem, o rendimento ou trocar por um ingrediente igual, sem alterar a composição, não pergunta.
      const key = (n: Nutrients) => JSON.stringify(Object.entries(n).filter(([, v]) => v != null).map(([k, v]) => [k, Math.round(Number(v) * 1000) / 1000]).sort());
      const before = firstOriginal.current ?? original;
      const valuesChanged = !isNew && !!before && key(before.per100g) !== key(recipe.per100g);
      if (!isNew) {
        setOriginal(recipe);
        setReadOnly(true);
      }
      if (valuesChanged) setAskOthers(true);
      else if (isNew) router.back();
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
        headerTitle: !isNew && original ? () => (
          <View>
            <Text numberOfLines={1} style={{ color: c.text, fontSize: 17, fontWeight: "700" }}>Receita</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{readOnly ? "Visualizando..." : "Editando"}</Text>
          </View>
        ) : undefined,
        headerRight:
          !isNew && original
            ? () => (
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <FavoriteStar id={original._id} name={original.name} />
                  <Pressable
                    onPress={() => router.replace({ pathname: "/recipe/[id]", params: { id: "new", copyOf: original._id } })}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Criar cópia"
                    style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
                  >
                    <Icon name="copy" size={22} color={c.textMuted} />
                  </Pressable>
                </View>
              )
            : undefined,
      }}
    />
  );

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background }}>
        {header}
        <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }} scrollEnabled={false}>
          <SkeletonItemScreen />
        </ScrollView>
      </View>
    );
  }
  if (!isNew && !original) {
    return (
      <View style={s.center}>
        {header}
        <Text style={s.error}>{error ?? "Receita não encontrada."}</Text>
      </View>
    );
  }

  const editingIng = editing != null ? ingredients[editing] : null;
  const portionRows = (["kcal", "carbsTotal", "fat", "protein"] as const).map((k) => {
    const f = NUTRIENT_FIELDS.find((x) => x.key === k)!;
    return { key: k, label: f.label, unit: f.unit, value: fit4(portion[k] as number) };
  });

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

  /** A linha de um ingrediente. O card flutuante do arrasto usa esta mesma função (`floating`), então fica idêntico ao repousado. */
  const ingredientRow = (ing: ResolvedIngredient, i: number, n: Nutrients, floating = false) => (
              <Pressable
                onPress={readOnly || floating ? undefined : () => setEditing(i)}
                style={({ pressed }) => [s.ingRow, pressed && { opacity: 0.6 }]}
                accessibilityRole={readOnly ? undefined : "button"}
                accessibilityLabel={`${ing.name} · ${ingredientQty(ing)}`}
              >
                {!readOnly && ingredients.length > 1 && (
                  <View {...reorder.handleProps(i)} accessible accessibilityLabel={`Arrastar ${ing.name}`} hitSlop={8} style={{ width: 28, height: 40, alignItems: "center", justifyContent: "center", marginLeft: -6 }}>
                    <Icon name="menu" size={18} color={c.textSubtle} />
                  </View>
                )}
                <NavPressable
                  before={autoSave}
                  href={{ pathname: ing.type === "recipe" ? "/recipe/[id]" : "/food/[id]", params: { id: ing.refId, view: "1" } } as never}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Detalhes de ${ing.name}`}
                  style={({ pressed }) => ({ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
                >
                  <Icon name="details" size={19} color={c.textSubtle} />
                </NavPressable>
                {/* 1ª linha: nome · 2ª: peso selecionado · 3ª: calorias, C, G e P desse peso. */}
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={s.ingName}>{nameWithoutBrand(ing.name, ing.origin?.brand)}</Text>
                  {originText(originParts(ing.type, ing.origin, user)) && <Text style={s.small}>{originText(originParts(ing.type, ing.origin, user))}</Text>}
                  <Text style={s.ingQty}>{ingredientQty(ing)}</Text>
                  <Text style={s.small}>
                    {fmt(n.kcal, 0)} kcal{showItemMacros ? ` · ${macroLine(n)}` : ""}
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
  );

  return (
    <KeyboardAvoidingView ref={rootRef} style={{ flex: 1 }} behavior="padding">
      {header}
      {!isNew && !readOnly && (
        <View style={s.editBand}>
          <Text style={s.editBandText}>✎ Modo de edição · alterações ainda não salvas</Text>
        </View>
      )}
      <EnterEditContext.Provider value={clickToEdit}>
      <ScrollView ref={scrollRef} onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)} scrollEventThrottle={16} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" scrollEnabled={!reorder.drag} {...doubleTap}>
        <FormCard>
          {original && !isNew && (
            <Text style={{ color: c.textMuted, fontSize: 12 }} accessibilityLabel={`Criada em ${createdDate(original.createdAt)}`}>
              Criada em {createdDate(original.createdAt)}
            </Text>
          )}
          {original && !isNew && editedDate(original.createdAt, original.updatedAt) && (
            <Text style={{ color: c.textMuted, fontSize: 12 }}>Editada em {editedDate(original.createdAt, original.updatedAt)}</Text>
          )}
          <Field label="Nome" a11y="Nome da receita" value={name} onChangeText={setName} editable={!readOnly} warning={!readOnly && nameConflict(myNames, "recipe", name, "", isNew ? undefined : id) ? "Você já tem um alimento ou receita com esse nome. Use outro nome." : null} placeholder="Ex.: Marmita frango, arroz e feijão" autoFocus={isNew && !params.name && !copyOf && !fromEntry} />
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

        {user?.creatorSince && original && !isNew && <PublishCard recipe={original} onChange={setOriginal} />}

        <FormCard>
          <CardTitle title={`Por porção (${fmt(totals.servingGrams, 0)} g)`} />
          <ReadOnlyNoticeContext.Provider value={macrosNotice}>
            <MacroPanel rows={portionRows} ring={{ kcal: portion.kcal, carbs: portion.carbsTotal, protein: portion.protein, fat: portion.fat }} />
          </ReadOnlyNoticeContext.Provider>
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
          <CardTitle title="Rendimento" right={<Text style={s.muted}>Soma dos ingredientes <Text style={{ fontWeight: "700", color: c.text }}>{fmt(totals.totalRawG, 0)} g</Text></Text>} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Field label="Rende quantas porções" a11y="Porções que a receita rende" value={servingsText} onChangeText={setServingsText} keyboardType="decimal-pad" editable={!readOnly} style={{ flex: 1 }} center />
            <Field
              label="Peso de toda a receita pronta (g)"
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
          <CardTitle title="Ingredientes" right={<Text style={s.muted}>{ingredients.length}</Text>} />
          {ingredients.length === 0 && <Text style={s.muted}>Adicione alimentos ou outras receitas suas.</Text>}
          {ingredients.map((ing, i) => {
            const n = scaleNutrients(ing.per100g, ing.grams);
            return (
              <View key={`${ing.type}:${ing.refId}:${i}`} ref={reorder.rowRef(i)} collapsable={false} style={reorder.drag?.from === i ? { display: "none" } : undefined}>
              {reorder.drag?.gapBefore === i && <Gap h={reorder.drag.h} c={c} />}
              {ingredientRow(ing, i, n)}
              </View>
            );
          })}
          {reorder.drag?.gapBefore === ingredients.length && <Gap h={reorder.drag.h} c={c} />}
          {!readOnly && (
            <Pressable onPress={addIngredient} accessibilityRole="button" accessibilityLabel="Adicionar ingrediente" style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={s.link}>+ Adicionar</Text>
            </Pressable>
          )}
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
        {isNew && fromDiaryGroup && (
          <Pressable
            onPress={() => setReplaceInDiary((r) => !r)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: replaceInDiary }}
            accessibilityLabel="Substituir no Diário"
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}
          >
            <Checkbox on={replaceInDiary} c={c} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 15 }}>Substituir no Diário</Text>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>
                {replaceInDiary ? "Os itens agrupados são trocados por 1 lançamento desta receita." : "Os itens agrupados ficam como estão no Diário."}
              </Text>
            </View>
          </Pressable>
        )}
        {!isNew && original && <Button label="Onde foi usado" kind="secondary" onPress={() => setUsageOpen(true)} />}
        {/* Só na visualização: editando, o botão sai (salve primeiro e volte a ver a receita para lançar). */}
        {!isNew && original && readOnly && !dirty && <Button label="Lançar no Diário" kind="secondary" onPress={() => setLogOpen(true)} />}
        
        {error && <Text style={s.error}>{error}</Text>}
      </ScrollView>
      </EnterEditContext.Provider>

      {readOnly ? (
        <Pressable onPress={() => setReadOnly(false)} accessibilityRole="button" accessibilityLabel="Editar receita" style={[s.fab, { bottom: 20 + insets.bottom }]}>
          <Icon name="edit" size={20} color="#fff" />
          <Text style={s.fabText}>Editar</Text>
        </Pressable>
      ) : (
        <Pressable onPress={save} disabled={busy} accessibilityRole="button" accessibilityLabel="Salvar receita" style={[s.fab, { bottom: 20 + insets.bottom }, busy && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color="#fff" /> : <Icon name="save" size={20} color="#fff" />}
          <Text style={s.fabText}>Salvar</Text>
        </Pressable>
      )}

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
          </View>
        )}
      </Sheet>

      {original && <UsageSheet visible={usageOpen} onClose={() => setUsageOpen(false)} type="recipe" id={original._id} title={original.name} />}
      {original && (
        <OutdatedEntriesSheet
          recipeId={original._id}
          visible={askOthers}
          onClose={() => setAskOthers(false)}
        />
      )}
      {original && <LogRecipeSheet visible={logOpen} recipe={original} onClose={() => setLogOpen(false)} />}
      {reorder.drag && ingredients[reorder.drag.from] && (
        <View
          pointerEvents="none"
          style={[s.ghost, { top: reorder.drag.y - reorder.drag.h / 2, left: reorder.drag.x, width: reorder.drag.w, height: reorder.drag.h }]}
        >
          {ingredientRow(ingredients[reorder.drag.from]!, reorder.drag.from, scaleNutrients(ingredients[reorder.drag.from]!.per100g, ingredients[reorder.drag.from]!.grams), true)}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** Porções de um ingrediente: as do alimento (se estiver no cache) ou a porção da receita. */
/** Vão cinza do tamanho do card arrastado: onde ele vai cair (fica logo abaixo do card flutuante, como uma sombra). */
/** Publicação no perfil: só para criador aprovado, nas receitas dele. Ligar pede confirmação; despublicar é direto. */
function PublishCard({ recipe, onChange }: { recipe: ResolvedRecipe; onChange: (r: ResolvedRecipe) => void }) {
  const c = usePalette();
  const { call } = useAuth();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const published = !!recipe.publishedAt;
  const run = async (method: "POST" | "DELETE") => {
    setBusy(true);
    try {
      const res = await call<{ recipe: ResolvedRecipe }>(`/api/recipes/${recipe._id}/publish`, { method });
      onChange(res.recipe);
      setConfirm(false);
      toast({ message: method === "POST" ? "Receita publicada no seu perfil." : "Receita tirada do seu perfil." });
    } catch (e) {
      setConfirm(false);
      toast({ message: e instanceof Error ? e.message : "Não foi possível alterar a publicação.", kind: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <FormCard>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 }}>
        <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>Publicação</Text>
        {published && (
          <View style={{ backgroundColor: c.positiveSoft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text style={{ color: c.positive, fontSize: 12, fontWeight: "600" }}>Pública</Text>
          </View>
        )}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>Publicar no meu perfil</Text>
          <Text style={{ fontSize: 12, color: c.textMuted, lineHeight: 17 }}>
            {published ? `Publicada em ${createdDate(recipe.publishedAt!)}.` : "Outras pessoas logadas podem ver e copiar esta receita."}
          </Text>
        </View>
        <Switch
          value={published}
          disabled={busy}
          onValueChange={(on) => (on ? setConfirm(true) : void run("DELETE"))}
          accessibilityLabel="Publicar no meu perfil"
          trackColor={{ false: "#71717A", true: "#2563EB" }}
          thumbColor="#fff"
          {...webSwitch}
        />
      </View>
      <Sheet visible={confirm} onClose={() => setConfirm(false)} title={`Publicar "${recipe.name}"?`}>
        <View style={{ gap: 12 }}>
          <Text style={{ color: c.textMuted, fontSize: 14, lineHeight: 20 }}>
            Ela aparece na lista de receitas do seu perfil para qualquer pessoa logada, com seu nome e @usuário. Quem copiar fica com uma cópia própria. Você pode despublicar quando quiser.
          </Text>
          <Text style={{ color: c.textMuted, fontSize: 13, lineHeight: 19 }}>Seu perfil público precisa estar ligado em Conta › Perfil público.</Text>
          <Button label="Publicar" onPress={() => void run("POST")} busy={busy} />
          <Button label="Cancelar" kind="secondary" onPress={() => setConfirm(false)} />
        </View>
      </Sheet>
    </FormCard>
  );
}

function Gap({ h, c }: { h: number; c: ReturnType<typeof usePalette> }) {
  return <View pointerEvents="none" style={{ height: h, borderRadius: 10, backgroundColor: c.border }} />;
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
  const [meal, setMeal] = useState(mealForNow(meals));
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initial = useMemo(() => ({ grams: recipe.servingGrams, serving: { name: "porção", quantity: 1 } }), [recipe.servingGrams]);
  // "Ajustar ingredientes": o prato pode diferir da receita só neste lançamento (vira "Personalizado").
  const adj = useAdjustIngredients(visible ? recipe : null);
  const mealContext = useMealContext(date, meal);
  useEffect(() => {
    if (!visible) return;
    adj.reset(initial.grams);
    adj.onQuantity(initial.grams);
    adj.setOpen(false);
    setValue(initial);
    setMeal(mealForNow(meals));
    setDate(todayISO());
    setError(null);
  }, [visible, initial]);
  const mealName = meals.find((m) => m.id === meal)?.name ?? "";

  const launch = adj.launch;
  const submit = async () => {
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      await add({
        date,
        mealSlotId: meal,
        type: "recipe",
        refId: recipe._id,
        grams: launch ? launch.grams : value.grams,
        ...(!launch && value.serving ? { serving: value.serving } : {}),
        ...(launch?.ingredients ? { ingredients: launch.ingredients } : {}),
      });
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
        <PlaceSelector date={date} meal={meal} onChangeDate={setDate} onChangeMeal={setMeal} />
        {visible && (
          <QuantityEditor
            key={adj.quantityKey}
            per100g={adj.per100g ?? recipe.per100g}
            servings={adj.servingsOverride ?? [{ name: "porção", grams: recipe.servingGrams }]}
            initial={adj.initialOverride ?? initial}
            onChange={(v) => {
              setValue(v);
              if (v) adj.onQuantity(v.grams);
            }}
            meal={mealContext}
          />
        )}
        {visible && (
          <AdjustIngredients
            adj={adj}
            onReset={() => {
              adj.reset(initial.grams);
              setValue(initial);
            }}
          />
        )}
        {error && <Text style={{ color: c.negative, textAlign: "center" }}>{error}</Text>}
        <Button label="Lançar" onPress={submit} busy={busy} disabled={!value || !meal || (!!launch && !adj.valid)} />
      </ScrollView>
    </Sheet>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: c.background },
    body: { padding: 12, gap: 10, paddingBottom: 100 },
    muted: { color: c.textMuted, fontSize: 13 },
    small: { color: c.textMuted, fontSize: 12 },
    ingQty: { color: c.textMuted, fontSize: 13 },
    ghost: {
      position: "absolute",
      justifyContent: "center",
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.primary,
      borderRadius: 10,
      paddingHorizontal: 0,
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
    fab: { position: "absolute", right: 16, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.primary, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 14, elevation: 6 },
    fabText: { color: "#fff", fontWeight: "700", fontSize: 15 },
    editBand: { backgroundColor: c.warningSoft, paddingHorizontal: 14, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.border },
    editBandText: { color: c.warning, fontSize: 12, fontWeight: "600" },
  });
