import { useEffect, useMemo, useRef, useState } from "react";
import { useDiscardGuard } from "@/useDiscardGuard";
import { QUICK_ADD_NAME, recipeQuality, scaleNutrients, type Nutrients, type ResolvedIngredient, type ResolvedRecipe } from "@fit-happens/shared";
import { Animated, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/auth";
import { ConfirmDeleteSheet, DestinationSheet, type DestinationMode } from "@/components/DiarySheets";
import { QuantityEditor, type QuantityValue } from "@/components/QuantityEditor";
import { OutdatedEntriesSheet } from "@/components/OutdatedEntriesSheet";
import { DivergencesView } from "@/components/DivergencesView";
import { foodDivergences, recipeDivergences } from "@/divergences";
import { QuickEditor, type QuickValue } from "@/components/QuickEditor";
import { plateAgainstRecipe, plateAmount, plateIsValid } from "@/plate";
import { initialComposition, plateGrams, RecipeComposition, type CompositionState } from "@/components/RecipeComposition";
import type { Food } from "@fit-happens/shared";
import { useDiary } from "@/diary";
import { errorMessage, useDeleteWithUndo } from "@/diaryActions";
import { cachedFood, rememberFoods } from "@/foodCache";
import { dayName, entryNutrients, fmt, quantityLabel } from "@/format";
import { useMealContext } from "@/mealContext";
import { QualityCard } from "@/components/ItemForm";
import { usePalette, type Palette } from "@/theme";
import { PlaceSelector } from "@/components/PlaceSelector";
import { Button, Chip, Icon, KeyboardSpacer, Segmented, Sheet, useToast, type Anchor, type IconName } from "@/ui";
import { PanelHandle, usePanelGesture } from "@/ui/panelGesture";
import { ExpandedNutrients } from "@/components/ExpandedNutrients";

/**
 * Item lançado (painel sobre o Diário): quantidade, refeição e dia.
 * Trocar refeição/dia aqui edita o lançamento; copiar e o resto ficam no "⋯".
 */
/** Qualidade de um lançamento de receita: calculada pelos ingredientes congelados no lançamento. */
function RecipeQualityCard({ ingredients, per100g }: { ingredients: ResolvedIngredient[]; per100g: Nutrients }) {
  const q = recipeQuality(ingredients.filter((i) => !i.missing), per100g);
  return <QualityCard readOnly recipe quality={{ protein: q.protein, carbSpeed: q.carbSpeed, fat: q.fat }} note={q.proteinNote} per100g={per100g} />;
}

export default function EntryScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // Arrastar a alça: para baixo fecha, para cima amplia (igual aos outros painéis).
  const { translateY: panelY, expanded: panelExpanded, handleProps } = usePanelGesture(() => router.back());
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, call } = useAuth();
  const { findEntry, update, copy, setSelection, entriesByDate, refreshRecipe, refreshFood, explode, removeMany, restore } = useDiary();
  const toast = useToast();
  const deleteWithUndo = useDeleteWithUndo();
  // Guarda o item da abertura: depois de excluir, a tela ainda mostra o nome enquanto fecha.
  const [opened] = useState(() => findEntry(id));
  const entry = findEntry(id) ?? opened;

  const [value, setValue] = useState<QuantityValue | null>(
    entry ? { grams: entry.grams, ...(entry.serving ? { serving: entry.serving } : {}) } : null,
  );
  // Adição rápida: edita os macros (e a descrição) em vez da quantidade.
  const quickInitial: QuickValue | null = entry?.quick
    ? { ...entry.quick, name: entry.snapshot.name === QUICK_ADD_NAME ? "" : entry.snapshot.name }
    : null;
  const [quick, setQuick] = useState<QuickValue | null>(quickInitial);
  const [date, setDate] = useState(entry?.date ?? "");
  const [meal, setMeal] = useState(entry?.mealSlotId ?? "");
  const mealContext = useMealContext(date, meal, entry?._id);
  const [sheet, setSheet] = useState<"actions" | "delete" | DestinationMode | null>(null);
  const moreRef = useRef<View>(null);
  const [moreAnchor, setMoreAnchor] = useState<Anchor | null>(null);
  const [askOthers, setAskOthers] = useState(false);
  // Pede confirmação ao voltar com alterações não salvas (o resultado é calculado mais abaixo).
  const unsavedRef = useRef(false);
  const allowLeaving = useDiscardGuard(() => unsavedRef.current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isRecipe = entry?.type === "recipe";
  const isQuick = entry?.type === "quick";
  const [tab, setTab] = useState<"quantity" | "composition">("quantity");
  // Remonta o editor de quantidade quando a composição muda o peso do prato.
  const [quantityKey, setQuantityKey] = useState(0);
  const [composition, setComposition] = useState<CompositionState | null>(() => (entry && isRecipe ? initialComposition(entry) : null));
  // Compara com a receita salva: ingredientes dela que não estão neste lançamento aparecem desmarcados.
  // Sem receita (excluída ou sem conexão) fica só o que foi lançado.
  const [savedRecipe, setSavedRecipe] = useState<ResolvedRecipe | null>(null);
  useEffect(() => {
    if (!entry || !isRecipe || entry.recipeStatus === "deleted") return;
    let live = true;
    call<{ recipe: ResolvedRecipe }>(`/api/recipes/${encodeURIComponent(entry.refId)}`)
      .then(({ recipe }) => {
        if (live) setSavedRecipe(recipe);
        if (!live || !recipe.ingredients.length || recipe.totalWeightG <= 0) return;
        const scale = entry.grams / recipe.totalWeightG;
        setComposition((cur) => {
          if (!cur || cur.dirty) return cur;
          const merged = plateAgainstRecipe(cur.items, recipe.ingredients, scale, (g) => fmt(g, 1).replace(/\./g, ""));
          return { ...cur, items: merged.items, baseCount: merged.baseCount };
        });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?._id, entry?.refId]);
  // Alimento de origem: porções e se é meu (para "Editar alimento" ou "Criar cópia").
  const [food, setFood] = useState<Food | null>(() => (entry?.type === "food" ? (cachedFood(entry.refId) ?? null) : null));
  useEffect(() => {
    if (!entry || entry.type !== "food" || food) return;
    let alive = true;
    call<{ food: Food }>(`/api/foods/${encodeURIComponent(entry.refId)}`)
      .then(({ food: f }) => {
        rememberFoods([f]);
        if (alive) setFood(f);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.refId]);

  // Valores de agora do alimento, para as divergências (o cache pode estar velho).
  const [freshFood, setFreshFood] = useState<Food | null>(null);
  useEffect(() => {
    if (!entry || entry.type !== "food" || entry.foodStatus !== "outdated") return;
    let alive = true;
    call<{ food: Food }>(`/api/foods/${encodeURIComponent(entry.refId)}`)
      .then(({ food: f }) => alive && setFreshFood(f))
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.refId, entry?.foodStatus]);

  if (!entry || !user) {
    return (
      <View style={[s.backdrop, { justifyContent: "center", alignItems: "center" }]}>
        <Text style={s.error}>Lançamento não encontrado.</Text>
        <Button label="Voltar" kind="link" onPress={() => router.back()} />
      </View>
    );
  }

  const meals = [...user.settings.mealSlots].sort((a, b) => a.order - b.order);
  const mealName = (mid: string) => meals.find((m) => m.id === mid)?.name ?? "";
  // Porções: as do alimento (ou a porção da receita); senão só a porção salva.
  const recipeSnap = entry.snapshot.recipe;
  // Composição ajustada: o lançamento é o prato. Peso = soma crua × (peso pronto ÷ peso cru da receita).
  const rawOfRecipe = recipeSnap ? recipeSnap.ingredients.reduce((t, i) => t + i.grams, 0) : 0;
  const cookFactor = recipeSnap && rawOfRecipe > 0 && recipeSnap.totalWeightG > 0 ? recipeSnap.totalWeightG / rawOfRecipe : 1;
  const plateWeight = composition
    ? Math.round(composition.items.reduce((t, i) => t + (plateGrams(i) ?? 0), 0) * cookFactor * 10) / 10
    : 0;
  const servings = isQuick
    ? []
    : isRecipe
      ? recipeSnap
        ? [{ name: "porção", grams: composition?.dirty && plateWeight > 0 ? plateWeight : recipeSnap.servingGrams }]
        : []
      : (food?.servings ?? []);
  const mine = !isRecipe && !isQuick && food?.ownerId === user._id;
  const source = isQuick
    ? "Adição rápida"
    : isRecipe
      ? `Receita${entry.recipeStatus === "custom" && recipeSnap?.customized ? " · ajustada neste lançamento" : ""}`
      : mine
        ? "Meu alimento"
        : entry.refId.startsWith("taco:")
          ? "Nativo · TACO"
          : "Nativo";
  const quantityChanged =
    !isQuick &&
    value != null &&
    (value.grams !== entry.grams || JSON.stringify(value.serving) !== JSON.stringify(entry.serving));
  const quickChanged =
    isQuick && quick != null && (["name", "carbs", "fat", "protein", "alcohol"] as const).some((k) => quick[k] !== quickInitial?.[k]);
  const invalid = isQuick ? !quick : !value;
  const placeChanged = date !== entry.date || meal !== entry.mealSlotId;
  const compositionChanged = !!composition?.dirty;
  unsavedRef.current = quantityChanged || quickChanged || placeChanged || compositionChanged;
  // "Personalizado": a composição do lançamento difere da receita salva agora. Quem decide é o servidor, com a
  // mesma comparação do Diário; ter sido ajustado um dia não basta (voltou a ficar igual: sem etiqueta).
  const recipeCustom = isRecipe && entry.recipeStatus === "custom";
  const foodOutdated = entry.type === "food" && entry.foodStatus === "outdated";
  const foodDeleted = entry.type === "food" && entry.foodStatus === "deleted";
  const recipeDiff = recipeCustom && savedRecipe ? recipeDivergences(entry, savedRecipe) : null;
  const foodDiff = foodOutdated && freshFood ? foodDivergences(entry, freshFood) : null;
  const recipeDeleted = isRecipe && entry.recipeStatus === "deleted";
  // Alimento já excluído: não há o que abrir em "Detalhes". Receita que difere da salva abre a salva.
  const noDetails = foodDeleted;
  const compositionValid = !composition || plateIsValid(composition.items.map((i) => (i.off ? "" : i.text)));

  const run = async (action: () => Promise<unknown>, close = true) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      if (close) {
        allowLeaving();
        router.back();
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  /** Troca de aba mantendo as duas em sincronia: a quantidade segue a composição e vice-versa. */
  const changeTab = (next: "quantity" | "composition") => {
    if (next === tab || !composition) return setTab(next);
    if (next === "quantity" && composition.dirty && compositionValid && plateWeight > 0) {
      setValue({ grams: plateWeight, serving: { name: "porção", quantity: 1 } });
      setQuantityKey((k) => k + 1);
    }
    if (next === "composition" && value && plateWeight > 0 && Math.abs(value.grams - plateWeight) > 0.05) {
      // Mudou a quantidade: os ingredientes escalam juntos.
      const ratio = value.grams / plateWeight;
      setComposition({
        ...composition,
        items: composition.items.map((i) => ({ ...i, text: String(Math.round((plateAmount(i.text) ?? 0) * ratio * 10) / 10).replace(".", ",") })),
      });
    }
    setTab(next);
  };

  const save = () =>
    run(async () => {
      // Se a quantidade mudou depois de ajustar a composição, os ingredientes escalam juntos.
      // (Na aba Quantidade o valor foi sincronizado com o prato ao entrar; na Composição, o contrário.)
      const ratio = compositionChanged && tab === "quantity" && value && plateWeight > 0 ? value.grams / plateWeight : 1;
      const plate = compositionChanged
        ? composition!.items
            .filter((i) => (plateGrams(i) ?? 0) > 0)
            .map((i) => ({ type: i.type, refId: i.refId, grams: Math.round(plateGrams(i)! * ratio * 10) / 10 }))
        : undefined;
      const patch = {
        ...(quantityChanged ? { grams: value!.grams, serving: value!.serving ?? null } : {}),
        ...(quickChanged ? quick! : {}),
        ...(placeChanged ? { date, mealSlotId: meal } : {}),
        ...(plate ? { ingredients: plate } : {}),
      };
      if (!quickChanged && !plate) {
        // Quantidade, porção, dia e refeição já mudam na tela; fecha na hora e o servidor confirma depois.
        void update(entry._id, patch).catch((e: unknown) => toast({ message: errorMessage(e), kind: "error" }));
        return;
      }
      await update(entry._id, patch);
    });

  /** Troca este painel por outra tela (alimento/receita). */
  const openItem = (pathname: "/food/[id]" | "/recipe/[id]", params: Record<string, string>) => {
    setSheet(null);
    router.replace({ pathname, params } as never);
  };

  const onDestination = (mode: DestinationMode, target: { date: string; mealSlotId: string }) =>
    run(async () => {
      if (mode === "move") void update(entry._id, target).catch((e: unknown) => toast({ message: errorMessage(e), kind: "error" }));
      else await copy([entry._id], target);
      setSheet(null);
      toast({ message: `${mode === "move" ? "Movido" : "Copiado"} para ${mealName(target.mealSlotId)} de ${dayName(target.date)}` });
    });

  type Action = { icon: IconName; label: string; hint: string; onPress?: () => void; danger?: boolean };
  const actions = [
    { icon: "move", label: "Mover para…", hint: "Escolhe refeição e dia; sai daqui", onPress: () => setSheet("move") },
    { icon: "copy", label: "Copiar para…", hint: "Escolhe refeição e dia; fica aqui também", onPress: () => setSheet("copy") },
    // Adição rápida não tem alimento por trás: não dá para virar ingrediente de receita.
    ...(isQuick ? [] : [
    {
      icon: "group",
      label: "Agrupar como receita",
      hint: "Junto com outros itens, vira uma receita",
      onPress: () => {
        // Já marca os itens da mesma refeição; o usuário ajusta e toca em "Agrupar".
        const same = (entriesByDate[entry.date] ?? []).filter((e) => e.mealSlotId === entry.mealSlotId).map((e) => e._id);
        setSheet(null);
        setSelection(same.length ? same : [entry._id]);
        router.back();
        toast({ message: "Marque os itens e toque em Agrupar" });
      },
    }
    ]),
    // Receita lançada: troca por um lançamento por ingrediente (cada um vira editável).
    ...(isRecipe && entry?.snapshot.recipe
      ? [
          {
            icon: "list",
            label: "Explodir em ingredientes",
            hint: "Lança cada ingrediente separado, nas quantidades do prato",
            onPress: () => {
              setSheet(null);
              void run(async () => {
                const { created, removed, skipped } = await explode(entry._id);
                toast({
                  message: `${created.length} ingredientes lançados${skipped.length ? ` (${skipped.length} sem origem, ignorados)` : ""}`,
                  duration: 8000,
                  action: {
                    label: "Desfazer",
                    onPress: () => {
                      removeMany(created.map((c) => c._id))
                        .then(() => restore([removed._id]))
                        .catch((e: unknown) => toast({ message: errorMessage(e), kind: "error" }));
                    },
                  },
                });
              });
            },
          },
        ]
      : []),
    {
      icon: "trash",
      label: "Excluir",
      hint: "Sempre pede confirmação; dá para desfazer logo depois",
      danger: true,
      onPress: () => setSheet("delete"),
    },
  ] as Action[];

  /** Leva os valores deste lançamento para o alimento e pergunta pelos outros lançamentos dele. */
  const applyToFood = () =>
    run(async () => {
      await call(`/api/foods/${encodeURIComponent(entry.refId)}/apply-entry`, { method: "POST", body: { entryId: entry._id } });
      toast({ message: "Alimento atualizado com este lançamento" });
      setAskOthers(true);
    }, false);

  /** Leva os valores deste lançamento para a receita salva e pergunta pelos outros lançamentos dela. */
  const applyToRecipe = () =>
    run(async () => {
      await call(`/api/recipes/${encodeURIComponent(entry.refId)}/apply-entry`, { method: "POST", body: { entryId: entry._id } });
      toast({ message: "Receita atualizada com este lançamento" });
      setAskOthers(true);
    }, false);

  return (
    <View style={s.backdrop}>
      <Pressable style={{ flex: 1 }} onPress={() => router.back()} accessibilityLabel="Fechar" />
      <Animated.View style={[s.panel, { transform: [{ translateY: panelY }], paddingBottom: 16 + insets.bottom, maxHeight: windowHeight - insets.top - 24 }]}>
          <PanelHandle handleProps={handleProps} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }} style={{ maxHeight: panelExpanded ? windowHeight - insets.top - 80 : Math.min(560, windowHeight - insets.top - 80), flexShrink: 1 }}>
            <View style={s.titleRow}>
              {/* Lupa com papel à esquerda do nome (como nos outros painéis): abre valores, porções e qualidade do item.
                  Sem efeito quando o alimento original foi excluído. */}
              {!isQuick && !recipeDeleted && (
                <Pressable
                  onPress={noDetails ? undefined : () => openItem(isRecipe ? "/recipe/[id]" : "/food/[id]", { id: entry.refId, view: "1" })}
                  disabled={noDetails}
                  hitSlop={8}
                  style={[s.details, noDetails && { opacity: 0.35 }]}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: noDetails }}
                  accessibilityLabel={`Detalhes de ${entry.snapshot.name}`}
                >
                  <Icon name="details" size={22} color={c.primary} />
                </Pressable>
              )}
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{entry.snapshot.name}</Text>
                <Text style={s.source}>{source}</Text>
              </View>
              <Pressable
                ref={moreRef}
                onPress={() => {
                  // Layout largo: a janela de ações abre ao lado do botão; precisa da posição dele.
                  if (moreRef.current && typeof moreRef.current.measureInWindow === "function") {
                    moreRef.current.measureInWindow((x, y, w, h) => {
                      setMoreAnchor({ x, y, w, h });
                      setSheet("actions");
                    });
                  } else setSheet("actions");
                }}
                hitSlop={10}
                style={s.more}
                accessibilityRole="button"
                accessibilityLabel="Mais ações"
              >
                <Icon name="more" size={24} color={c.text} />
              </Pressable>
            </View>

            <PlaceSelector date={date} meal={meal} onChangeDate={setDate} onChangeMeal={setMeal} />

            {(recipeCustom || recipeDeleted) && (
              <View style={recipeDeleted ? s.outdated : s.custom}>
                {recipeDeleted ? (
                  <Text style={s.outdatedTitle}>Receita original excluída</Text>
                ) : (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Icon name="edit" size={18} color={c.primary} />
                    <Text style={s.customTitle}>Este lançamento difere da receita salva</Text>
                  </View>
                )}
                <Text style={s.outdatedText}>
                  {recipeDeleted
                    ? "Este lançamento guarda a composição da época. Você pode criar uma receita nova a partir dele."
                    : "Os ingredientes ou os valores deste lançamento são diferentes da receita salva."}
                </Text>
                {recipeDiff && <DivergencesView data={recipeDiff} savedLabel="Receita salva" />}
                <View style={s.outdatedActions}>
                  {!recipeDeleted && (
                    <Chip
                      label="Atualizar lançamento com a receita"
                      selected
                      onPress={() =>
                        void run(async () => {
                          await refreshRecipe(entry._id);
                          toast({ message: "Lançamento atualizado com a receita" });
                        })
                      }
                    />
                  )}
                  {!recipeDeleted && <Chip label="Atualizar a receita com este lançamento" onPress={() => void applyToRecipe()} />}
                  <Chip
                    label="Criar nova receita a partir deste lançamento"
                    onPress={() => {
                      setSheet(null);
                      router.replace({ pathname: "/recipe/[id]", params: { id: "new", fromEntry: entry._id } } as never);
                    }}
                  />
                </View>
              </View>
            )}

            {(foodOutdated || foodDeleted) && (
              <View style={s.outdated}>
                <Text style={s.outdatedTitle}>{foodDeleted ? "Alimento original excluído" : "Este lançamento difere do alimento salvo"}</Text>
                <Text style={s.outdatedText}>
                  {foodDeleted
                    ? "Este lançamento guarda os valores da época. Você pode criar um alimento novo a partir dele."
                    : "Os valores deste lançamento são diferentes dos do alimento salvo."}
                </Text>
                {foodDiff && <DivergencesView data={foodDiff} savedLabel="Alimento salvo" />}
                <View style={s.outdatedActions}>
                  {foodOutdated && (
                    <Chip
                      label="Atualizar lançamento com o alimento"
                      selected
                      onPress={() =>
                        void run(async () => {
                          await refreshFood(entry._id);
                          toast({ message: "Lançamento atualizado com o alimento" });
                        })
                      }
                    />
                  )}
                  {foodOutdated && <Chip label="Atualizar o alimento com este lançamento" onPress={() => void applyToFood()} />}
                  <Chip
                    label="Criar novo alimento a partir deste lançamento"
                    onPress={() => {
                      setSheet(null);
                      router.replace({ pathname: "/food/[id]", params: { id: "new", fromEntry: entry._id } } as never);
                    }}
                  />
                </View>
              </View>
            )}

            {isRecipe && composition && (
              <Segmented
                options={[
                  { value: "quantity", label: "Quantidade" },
                  { value: "composition", label: "Composição" },
                ]}
                value={tab}
                onChange={changeTab}
              />
            )}
            {isQuick ? (
              <QuickEditor initial={quickInitial ?? undefined} onChange={setQuick} meal={mealContext} />
            ) : tab === "composition" && composition ? (
              <RecipeComposition state={composition} onChange={setComposition} />
            ) : (
              <QuantityEditor
                key={`${servings.length}:${quantityKey}`}
                per100g={entry.snapshot.per100g}
                servings={servings}
                initial={value ?? { grams: entry.grams, ...(entry.serving ? { serving: entry.serving } : {}) }}
                onChange={setValue}
                meal={mealContext}
              />
            )}

            {/* Puxar o painel para cima mostra todos os nutrientes da quantidade escolhida. */}
            <ExpandedNutrients
              n={isQuick ? entryNutrients(entry) : scaleNutrients(entry.snapshot.per100g, value?.grams ?? entry.grams)} expanded={panelExpanded}
              tags={
                isQuick ? undefined : isRecipe ? (
                  recipeSnap ? <RecipeQualityCard ingredients={recipeSnap.ingredients} per100g={entry.snapshot.per100g} /> : undefined
                ) : (
                  <QualityCard readOnly quality={cachedFood(entry.refId)?.quality ?? {}} per100g={entry.snapshot.per100g} name={entry.snapshot.name} />
                )
              }
            />

            {error && <Text style={s.error}>{error}</Text>}
            <Button
              label="Salvar"
              onPress={save}
              disabled={invalid || !compositionValid || (!quantityChanged && !quickChanged && !placeChanged && !compositionChanged)}
              busy={busy}
            />
          </ScrollView>
          {/* Teclado aberto: o painel sobe acima dele. */}
          <KeyboardSpacer minus={4 + insets.bottom} />
      </Animated.View>

      {(isRecipe || entry.type === "food") && (
        <OutdatedEntriesSheet
          type={isRecipe ? "recipe" : "food"}
          recipeId={entry.refId}
          visible={askOthers}
          skipId={entry._id}
          onClose={() => {
            setAskOthers(false);
            allowLeaving();
            router.back();
          }}
        />
      )}
      <Sheet visible={sheet === "actions"} onClose={() => setSheet(null)} anchor={moreAnchor}>
        <Text style={s.hint}>
          {entry.snapshot.name} · {quantityLabel(entry)} · {mealName(entry.mealSlotId)} de {dayName(entry.date)}
        </Text>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            onPress={a.onPress}
            disabled={!a.onPress}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            accessibilityState={{ disabled: !a.onPress }}
            style={({ pressed }) => [s.action, !a.onPress && { opacity: 0.4 }, pressed && { opacity: 0.6 }]}
          >
            <Icon name={a.icon} size={22} color={a.danger ? c.negative : c.text} />
            <View style={{ flex: 1 }}>
              <Text style={[s.actionLabel, a.danger && { color: c.negative }]}>{a.label}</Text>
              <Text style={s.actionHint}>{a.hint}</Text>
            </View>
          </Pressable>
        ))}
      </Sheet>

      <ConfirmDeleteSheet
        visible={sheet === "delete"}
        entries={entry ? [entry] : []}
        onClose={() => setSheet(null)}
        onConfirm={() => {
          setSheet(null);
          if (entry) void run(() => deleteWithUndo([entry]));
        }}
      />
      <DestinationSheet
        visible={sheet === "move" || sheet === "copy"}
        mode={sheet === "copy" ? "copy" : "move"}
        count={1}
        meals={meals}
        defaultDate={entry.date}
        defaultMeal={entry.mealSlotId}
        busy={busy}
        onClose={() => setSheet(null)}
        onConfirm={onDestination}
      />
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: c.overlay },
    panel: { backgroundColor: c.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10 },
    grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 10 },
    titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
    name: { color: c.text, fontSize: 18, fontWeight: "700" },
    source: { color: c.textSubtle, fontSize: 12, marginTop: 2 },
    more: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    label: { color: c.textMuted, fontSize: 13, fontWeight: "600" },
    hint: { color: c.textMuted, fontSize: 13, lineHeight: 19 },
    details: { width: 36, height: 36, alignItems: "center", justifyContent: "center", marginLeft: -6 },
    outdated: { backgroundColor: c.warningSoft, borderRadius: 12, padding: 12, gap: 6 },
    outdatedTitle: { color: c.warning, fontSize: 14, fontWeight: "700" },
    custom: { backgroundColor: c.primarySoft, borderRadius: 12, padding: 12, gap: 6 },
    customTitle: { color: c.primary, fontSize: 14, fontWeight: "700" },
    outdatedText: { color: c.text, fontSize: 13, lineHeight: 19 },
    outdatedActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
    error: { color: c.negative, textAlign: "center" },
    action: { flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, paddingVertical: 6 },
    actionLabel: { color: c.text, fontSize: 15, fontWeight: "600" },
    actionHint: { color: c.textMuted, fontSize: 12, marginTop: 1 },
  });
