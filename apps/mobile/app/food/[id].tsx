import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scaleNutrients, type Food, type FoodQuality, type Nutrients, type Serving } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { CardTitle, EnterEditContext, Field, FormCard, QualityCard, ReadOnlyNoticeContext } from "@/components/ItemForm";
import { errorMessage } from "@/diaryActions";
import { FavoriteStar } from "@/components/FavoriteStar";
import { rememberFoods } from "@/foodCache";
import { createdDate, editedDate, fmt, mealForNow, todayISO, userHandle } from "@/format";
import { macroLine, NUTRIENT_FIELDS, NUTRIENT_TABLE } from "@/items";
import { usePalette, type Palette } from "@/theme";
import { Button, Chip, Icon, Sheet, SkeletonItemScreen, Tag, useToast } from "@/ui";
import { MacroPanel } from "@/components/MacroPanel";
import { useDoubleTap } from "@/useDoubleTap";
import { Checkbox } from "@/components/DiarySheets";
import { useDiscardGuard } from "@/useDiscardGuard";
import { copyNameFor, nameConflict, useMyNames } from "@/myNames";
import { useFormDraft } from "@/useFormDraft";
import { OutdatedEntriesSheet } from "@/components/OutdatedEntriesSheet";
import { UsageSheet } from "@/components/UsageSheet";

/**
 * Alimento (cadastro, edição e "Informações nutricionais").
 * - id "new": novo alimento (com copyOf, começa com os dados de outro: "Criar cópia");
 * - alimento meu: edição; de terceiros (TACO) ou view=1: só leitura, por 100 g.
 * Os valores são digitados para uma porção de referência (ex.: 30 g) e guardados por 100 g.
 */

type Values = Partial<Record<keyof Nutrients, string>>;

/** Número sem separador de milhar, com vírgula (para campos editáveis). */
const numText = (n: number | null | undefined, decimals = 2) => {
  if (n == null) return "";
  const f = 10 ** decimals;
  return String(Math.round(n * f) / f).replace(".", ",");
};
const parseNum = (t: string | undefined): number | null => {
  if (t == null || !t.trim()) return null;
  const n = Number(t.trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const valuesFor = (per100g: Nutrients, grams: number, decimals = 2): Values => {
  const scaled = scaleNutrients(per100g, grams);
  const out: Values = {};
  for (const f of NUTRIENT_FIELDS) out[f.key] = numText(scaled[f.key] as number | null | undefined, decimals);
  return out;
};

export default function FoodScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; edit?: string; copyOf?: string; view?: string; name?: string; barcode?: string; fromEntry?: string }>();
  const { id, copyOf, view, fromEntry } = params;
  const { call, user } = useAuth();
  const toast = useToast();
  const isNew = id === "new";

  const [original, setOriginal] = useState<Food | null>(null);
  const [mine, setMine] = useState(isNew);
  const [usageOpen, setUsageOpen] = useState(false);
  const [loading, setLoading] = useState(!isNew || !!copyOf || !!fromEntry);
  const [askOthers, setAskOthers] = useState(false);
  // Rascunho a partir de um lançamento: alimento seu com os mesmos valores, se já existir.
  const [existing, setExisting] = useState<{ _id: string; name: string } | null>(null);
  const [readOnly, setReadOnly] = useState(!isNew && params.edit !== "1");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Novo alimento vindo da busca sem resultado ou da câmera: começa com o nome digitado ou o código lido.
  const [name, setName] = useState(isNew && !copyOf ? (params.name ?? "") : "");
  const [brand, setBrand] = useState("");
  const [barcode, setBarcode] = useState(isNew && !copyOf ? (params.barcode ?? "") : "");
  const [refText, setRefText] = useState("100");
  const [values, setValues] = useState<Values>({});
  const [showMore, setShowMore] = useState(false);
  const [servings, setServings] = useState<Serving[]>([]);
  const [defaultServing, setDefaultServing] = useState<string | undefined>();
  const [quality, setQuality] = useState<FoodQuality>({});
  const [portion, setPortion] = useState<{ index: number | null } | null>(null);
  // Nomes que eu já uso: avisam de repetição enquanto digito e dão o nome certo à cópia.
  const myNames = useMyNames();
  // A lista de nomes pode já estar carregada quando o alimento chega: o nome da cópia precisa dela na hora.
  const myNamesRef = useRef(myNames);
  myNamesRef.current = myNames;
  const copyBase = useRef<{ name: string; brand: string } | null>(null);
  const autoCopyName = useRef<string | null>(null);

  /** Preenche o formulário: os valores aparecem para a porção padrão do alimento (sem porção padrão, para 100 g). */
  const fill = (food: Food) => {
    const ref = food.servings.find((sv) => sv.name === food.defaultServing)?.grams ?? 100;
    setName(food.name);
    setBrand(food.brand ?? "");
    setBarcode(food.barcode ?? "");
    setRefText(numText(ref));
    setValues(valuesFor(food.per100g, ref));
    setServings(food.servings.filter((sv) => !/^100\s*g$/i.test(sv.name)));
    setDefaultServing(food.defaultServing);
    setQuality(food.quality ?? {});
    setShowMore(NUTRIENT_FIELDS.some((f) => !f.main && f.key !== "fiber" && food.per100g[f.key] != null));
  };

  useEffect(() => {
    if (!isNew || !fromEntry) return;
    let alive = true;
    call<{ draft: Food; existing: { _id: string; name: string } | null }>(`/api/foods/draft?entryId=${encodeURIComponent(fromEntry)}`)
      .then(({ draft, existing: same }) => {
        if (!alive) return;
        fill(draft);
        setBarcode("");
        setExisting(same);
      })
      .catch((e: unknown) => alive && setError(errorMessage(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromEntry, isNew, call]);

  // A lista dos meus nomes chega depois do alimento: se o nome da cópia ainda é o que eu sugeri, troca pelo primeiro livre.
  useEffect(() => {
    const base = copyBase.current;
    if (!base || !myNames) return;
    const better = copyNameFor(myNames, "food", base.name, base.brand);
    // Guarda o nome sugerido antes: a função de setName roda depois e já veria o novo valor da referência.
    const suggested = autoCopyName.current;
    setName((cur) => (cur === suggested ? better : cur));
    autoCopyName.current = better;
  }, [myNames]);

  useEffect(() => {
    const source = isNew ? copyOf : id;
    if (!source) return;
    let alive = true;
    call<{ food: Food; mine: boolean }>(`/api/foods/${encodeURIComponent(source)}`)
      .then(({ food, mine: own }) => {
        if (!alive) return;
        rememberFoods([food]);
        setOriginal(food);
        if (isNew) {
          fill(food);
          if (copyOf) {
            copyBase.current = { name: food.name, brand: food.brand ?? "" };
            autoCopyName.current = copyNameFor(myNamesRef.current, "food", food.name, food.brand ?? "");
            setName(autoCopyName.current);
          }
          setBarcode("");
        } else {
          setMine(own);
          // Todo alimento abre só para ver; "Editar" (nos que são meus) libera os campos.
          setReadOnly(true);
          fill(food);
        }
      })
      .catch((e: unknown) => alive && setError(errorMessage(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, copyOf, view, call]);

  const ref = parseNum(refText);
  /** Nutrientes por 100 g a partir do formulário (null se faltar algum obrigatório). */
  const per100g = useMemo((): Nutrients | null => {
    if (!ref || ref <= 0) return null;
    const factor = 100 / ref;
    const n: Partial<Nutrients> = {};
    for (const f of NUTRIENT_FIELDS) {
      const v = parseNum(values[f.key]);
      if (f.main && v == null) return null;
      if (f.key === "fiber") n.fiber = v == null ? null : v * factor;
      else if (v != null) (n as Record<string, number>)[f.key] = v * factor;
    }
    return n as Nutrients;
  }, [values, ref]);

  const normalize = () => {
    if (!ref || ref === 100) return;
    const factor = 100 / ref;
    const next: Values = {};
    for (const f of NUTRIENT_FIELDS) {
      const v = parseNum(values[f.key]);
      next[f.key] = v == null ? "" : numText(v * factor, 1);
    }
    setValues(next);
    setRefText("100");
  };

  // Alterações não salvas: o formulário é comparado com o que ele tinha ao abrir (ou ao começar a editar).
  const formKey = JSON.stringify([name, brand, barcode, refText, values, servings, defaultServing ?? null, quality]);
  const [baseline, setBaseline] = useState<string | null>(null);
  useEffect(() => {
    if (!loading && !readOnly && baseline === null) setBaseline(formKey);
  }, [loading, readOnly, baseline, formKey]);
  const foodDirty = !readOnly && baseline !== null && formKey !== baseline;
  // Rascunho no aparelho: se o app for para segundo plano com alterações, elas voltam ao reabrir esta tela.
  const clearDraft = useFormDraft({
    screenKey: `food:${isNew ? (copyOf ? `copy:${copyOf}` : fromEntry ? `entry:${fromEntry}` : "new") : id}`,
    ready: baseline !== null && !readOnly,
    dirty: foodDirty,
    get: () => [name, brand, barcode, refText, values, servings, defaultServing ?? null, quality],
    apply: (d) => {
      const [n, b, bc, rt, v, sv, ds, q] = d as [string, string, string, string, Values, Serving[], string | null, FoodQuality];
      setName(n);
      setBrand(b);
      setBarcode(bc);
      setRefText(rt);
      setValues(v);
      setServings(sv);
      setDefaultServing(ds ?? undefined);
      setQuality(q);
    },
    onRestored: () => toast({ message: "Rascunho recuperado" }),
  });
  /** Volta à visualização (sem sair da tela), com os valores salvos. */
  const goView = (f: Food | null) => {
    if (f) {
      setOriginal(f);
      fill(f);
    }
    setBaseline(null);
    setError(null);
    setReadOnly(true);
  };
  const allowLeaving = useDiscardGuard(foodDirty, clearDraft, { active: !isNew && !readOnly, go: () => goView(original) });

  const startEditing = () => {
    if (original) fill(original);
    setBaseline(null);
    setReadOnly(false);
  };

  const save = async () => {
    if (!name.trim()) return setError("Dê um nome ao alimento.");
    if (!per100g) return setError("Preencha a porção, as calorias, os carboidratos, as gorduras e as proteínas.");
    // Valores que, levados para 100 g, não cabem: normalmente a porção ("Valores para") não combina com os números.
    for (const f of NUTRIENT_FIELDS) {
      const v = per100g[f.key];
      const max = f.unit === "kcal" ? 1000 : f.unit === "g" ? 101 : 100000;
      if (typeof v === "number" && v > max) {
        return setError(
          `${f.label}: ${values[f.key]} ${f.unit === "kcal" ? "kcal" : f.unit} em ${refText} g dá ${fmt(v, 0)} por 100 g, mais do que cabe em 100 g. ` +
            "Confira o campo “Valores para” (a porção da tabela) e os números.",
        );
      }
    }
    if (barcode.trim() && !/^\d{8,14}$/.test(barcode.trim())) {
      return setError(`Código de barras com ${barcode.trim().length} dígitos: use de 8 a 14 dígitos (os números embaixo das barras).`);
    }
    const body = {
      name: name.trim(),
      brand: brand.trim() || null,
      barcode: barcode.trim() || null,
      per100g,
      referenceGrams: ref && ref !== 100 ? ref : null,
      servings,
      defaultServing: defaultServing ?? null,
      quality: Object.keys(quality).length ? quality : null,
      ...(isNew && copyOf ? { copiedFrom: copyOf } : {}),
      ...(isNew && fromEntry ? { linkEntryId: fromEntry } : {}),
    };
    // Nada alterado: salvar só volta à visualização.
    if (!isNew && !foodDirty) return goView(original);
    setBusy(true);
    setError(null);
    try {
      const { food } = isNew
        ? await call<{ food: Food }>("/api/foods", { body })
        : await call<{ food: Food }>(`/api/foods/${encodeURIComponent(id)}`, { method: "PATCH", body });
      rememberFoods([food]);
      if (isNew) allowLeaving();
      clearDraft();
      toast({ message: `${food.name} salvo` });
      // Mudou valores de um alimento já lançado: pergunta pelos lançamentos que usam os valores antigos.
      const key = (n: Nutrients) => JSON.stringify(Object.entries(n).filter(([, v]) => v != null).map(([k, v]) => [k, Math.round(Number(v) * 1000) / 1000]).sort());
      if (!isNew && original && key(original.per100g) !== key(food.per100g)) {
        setAskOthers(true);
        goView(food);
      } else if (isNew) router.back();
      else goView(food);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = () => router.replace({ pathname: "/food/[id]", params: { id: "new", copyOf: original?._id ?? id } });

  const viewing = !isNew && readOnly;
  const editingExisting = !isNew && !readOnly;
  // Hook antes de qualquer retorno antecipado (senão: "Rendered more hooks than during the previous render").
  const doubleTap = useDoubleTap(startEditing, viewing && !!mine);
  // Alimento de outra pessoa (ou nativo): tocar num campo explica por que não dá para editar.
  const notMineNotice = useMemo(
    () => (viewing && !mine ? () => toast({ message: "Este alimento não é seu. Crie uma cópia para ter a sua versão." }) : null),
    [viewing, mine, toast],
  );
  // Na web, clicar num campo de um alimento meu entra no modo de edição.
  const clickToEdit = Platform.OS === "web" && viewing && mine ? startEditing : null;
  const header = (
    <Stack.Screen
      options={{
        title: isNew ? "Novo alimento" : (original?.name ?? "Alimento"),
        headerTitle: !isNew && original ? () => (
          <View>
            <Text numberOfLines={1} style={{ color: c.text, fontSize: 17, fontWeight: "700" }}>{original.name}</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>{viewing ? "Visualizando..." : "Editando"}</Text>
          </View>
        ) : undefined,
        headerRight:
          isNew && !copyOf && !fromEntry
            ? () => (
                <Pressable
                  onPress={() => router.push({ pathname: "/scan", params: { date: todayISO(), meal: mealForNow(user?.settings.mealSlots ?? []), mode: "label" } })}
                  accessibilityRole="button"
                  accessibilityLabel="Ler tabela nutricional"
                  style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 999, paddingHorizontal: 12 }}
                >
                  <Icon name="camera" size={16} color={c.text} />
                  <Text style={{ color: c.text, fontSize: 13, fontWeight: "600" }}>Ler tabela</Text>
                </Pressable>
              )
            : !isNew && original
            ? () => (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <FavoriteStar id={original._id} name={original.name} />
                  <Pressable onPress={copy} hitSlop={8} accessibilityRole="button" accessibilityLabel="Criar cópia" style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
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
        <Text style={s.error}>{error ?? "Alimento não encontrado."}</Text>
      </View>
    );
  }

  const sourceLabel = original && !isNew ? (original.ownerId === user?._id ? userHandle(user?.name ?? "", user?.handle) : original.source === "taco" ? "Nativo · TACO" : "Nativo") : null;
  const extraFields = NUTRIENT_TABLE.filter((f) => !f.main);
  const num = (k: keyof Nutrients) => parseNum(values[k]) ?? 0;
  const ring = { kcal: num("kcal"), carbs: num("carbsTotal"), protein: num("protein"), fat: num("fat") };
  // Ordem dos campos compactos: calorias, carboidratos, gorduras, proteínas (como no desenho).
  const MACRO_ORDER = ["kcal", "carbsTotal", "fat", "protein"];
  const macroRows = MACRO_ORDER.map((k) => NUTRIENT_FIELDS.find((x) => x.key === k)!).map((f) => ({
    key: f.key as "kcal" | "carbsTotal" | "fat" | "protein",
    label: f.label,
    unit: f.unit,
    value: values[f.key] ?? "",
    onChange: readOnly ? undefined : (t: string) => setValues((v) => ({ ...v, [f.key]: t })),
  }));
  const portionPreview = (grams: number) => (per100g ? scaleNutrients(per100g, grams) : null);

  return (
    <EnterEditContext.Provider value={clickToEdit}>
    <ReadOnlyNoticeContext.Provider value={clickToEdit ?? notMineNotice}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      {header}
      {editingExisting && (
        <View style={s.editBand}>
          <Text style={s.editBandText}>✎ Modo de edição · alterações ainda não salvas</Text>
        </View>
      )}
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" {...doubleTap}>
        <FormCard>
          {sourceLabel && (
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              {original?.ownerId === user?._id ? <Text style={{ color: c.primary, fontWeight: "600", fontSize: 12 }}>{sourceLabel}</Text> : <Tag label={sourceLabel} />}
              {original && (original.ownerId != null || original.source === "off") && (
                <Text style={{ color: c.textMuted, fontSize: 12 }}>· Criado em {createdDate(original.createdAt)}</Text>
              )}
            </View>
          )}
          {original && original.ownerId != null && editedDate(original.createdAt, original.updatedAt) && (
            <Text style={{ color: c.textMuted, fontSize: 12 }}>Editado em {editedDate(original.createdAt, original.updatedAt)}</Text>
          )}
          <Field label="Nome" a11y="Nome do alimento" value={name} onChangeText={setName} editable={!readOnly} warning={!readOnly && nameConflict(myNames, "food", name, brand, isNew ? undefined : id) ? "Você já tem esse alimento com essa marca. Use outro nome ou outra marca." : null} placeholder="Ex.: Pasta de amendoim" autoFocus={isNew && !params.name && !copyOf && !fromEntry} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Field label="Marca (opcional)" a11y="Marca" value={brand} onChangeText={setBrand} editable={!readOnly} style={{ flex: 1 }} />
            <Field
              label="Código de barras"
              a11y="Código de barras"
              value={barcode}
              onChangeText={(t) => setBarcode(t.replace(/\D/g, ""))}
              keyboardType="number-pad"
              editable={!readOnly}
              placeholder="Opcional"
              style={{ flex: 1 }}
            />
          </View>
        </FormCard>

        <FormCard>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={s.cardTitle}>Valores para</Text>
            <Field label="" a11y="Gramas da porção de referência" value={refText} onChangeText={setRefText} keyboardType="decimal-pad" editable={!readOnly} style={{ width: 88 }} center />
            <Text style={{ color: c.textMuted }}>g</Text>
            {!readOnly && ref !== 100 && (
              <Pressable onPress={normalize} hitSlop={6} accessibilityRole="button" style={{ marginLeft: "auto", minHeight: 44, justifyContent: "center" }}>
                <Text style={s.link}>Normalizar para 100 g</Text>
              </Pressable>
            )}
          </View>
          <MacroPanel rows={macroRows} ring={ring} />
          <Pressable onPress={() => setShowMore((m) => !m)} accessibilityRole="button" style={{ minHeight: 36, justifyContent: "center" }}>
            <Text style={s.link}>
              {showMore ? "− Outros nutrientes" : `+ Outros nutrientes (${extraFields.length})`}
            </Text>
          </Pressable>
          {showMore && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {extraFields.map((f) => (
                <Field
                  key={f.key}
                  label={f.short}
                  a11y={`${f.label} da porção`}
                  value={values[f.key] ?? ""}
                  onChangeText={(t) => setValues((v) => ({ ...v, [f.key]: t }))}
                  keyboardType="decimal-pad"
                  editable={!readOnly}
                  placeholder="–"
                  style={{ width: "31%" }}
                  center
                />
              ))}
            </View>
          )}
        </FormCard>

        <FormCard>
          <CardTitle
            title="Porções"
            right={
              !readOnly && (
                <Pressable onPress={() => setPortion({ index: null })} hitSlop={6} accessibilityRole="button" accessibilityLabel="Adicionar porção" style={{ minHeight: 40, justifyContent: "center" }}>
                  <Text style={s.link}>+ Porção</Text>
                </Pressable>
              )
            }
          />
          {servings.length === 0 && <Text style={s.hint}>Só em gramas. Adicione porções como "colher de sopa" ou "unidade".</Text>}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {servings.map((sv, i) => (
              <Chip
                key={sv.name}
                label={`${sv.name} · ${fmt(sv.grams)} g${sv.name === defaultServing ? " · padrão" : ""}`}
                onPress={readOnly ? undefined : () => setPortion({ index: i })}
              />
            ))}
          </View>
        </FormCard>

        {(per100g || readOnly) && (
          <QualityCard quality={quality} per100g={per100g ?? original!.per100g} name={name} onChange={setQuality} readOnly={readOnly} />
        )}
        {isNew && fromEntry && existing && (
          <View style={{ backgroundColor: c.warningSoft, borderRadius: 12, padding: 12, gap: 8 }}>
            <Text style={{ color: c.text, fontSize: 13, lineHeight: 19 }}>Você já tem o alimento “{existing.name}” com estes valores.</Text>
            <Button
              label="Usar o existente"
              kind="secondary"
              onPress={() =>
                void (async () => {
                  try {
                    await call(`/api/diary/${encodeURIComponent(fromEntry)}/relink`, { method: "POST", body: { foodId: existing._id } });
                    toast({ message: "Lançamento ligado ao alimento existente" });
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
        {/* Só na visualização: abre o painel de quantidade (hoje, na refeição do horário atual; dá para trocar refeição e dia lá). */}
        {viewing && original && (
          <Button
            label="Lançar no Diário"
            kind="secondary"
            onPress={() => {
              rememberFoods([original]);
              router.push({ pathname: "/quantity", params: { foodId: original._id, date: todayISO(), meal: mealForNow(user?.settings.mealSlots ?? []) } });
            }}
          />
        )}
        {error && <Text style={s.error}>{error}</Text>}
      </ScrollView>

      {!readOnly && (
        <Pressable
          onPress={save}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={isNew ? "Salvar alimento" : "Salvar alterações"}
          style={[s.fab, { bottom: 20 + insets.bottom }, busy && { opacity: 0.6 }]}
        >
          {busy ? <ActivityIndicator color="#fff" /> : <Icon name="save" size={20} color="#fff" />}
          <Text style={s.fabText}>Salvar</Text>
        </Pressable>
      )}
      {viewing && mine && (
        <Pressable onPress={startEditing} accessibilityRole="button" accessibilityLabel="Editar alimento" style={[s.fab, { bottom: 20 + insets.bottom }]}>
          <Icon name="edit" size={20} color="#fff" />
          <Text style={s.fabText}>Editar</Text>
        </Pressable>
      )}

      {original && (
        <OutdatedEntriesSheet
          type="food"
          recipeId={original._id}
          visible={askOthers}
          onClose={() => setAskOthers(false)}
        />
      )}
      {original && <UsageSheet visible={usageOpen} onClose={() => setUsageOpen(false)} type="food" id={original._id} title={original.name} />}

      <PortionSheet
        visible={portion != null}
        servings={servings}
        editing={portion?.index != null ? servings[portion.index]! : null}
        isDefault={portion?.index != null && servings[portion.index]?.name === defaultServing}
        preview={portionPreview}
        onClose={() => setPortion(null)}
        onSave={(sv, makeDefault, replaces) => {
          const i = portion?.index ?? (replaces ? servings.findIndex((x) => x.name === replaces) : -1);
          const old = i >= 0 ? servings[i] : null;
          setServings((list) => (i >= 0 ? list.map((x, j) => (j === i ? sv : x)) : [...list, sv]));
          if (makeDefault) setDefaultServing(sv.name);
          else if (old && old.name === defaultServing) setDefaultServing(undefined);
          setPortion(null);
        }}
        onRemove={() => {
          const i = portion?.index;
          if (i == null) return;
          if (servings[i]?.name === defaultServing) setDefaultServing(undefined);
          setServings((list) => list.filter((_, j) => j !== i));
          setPortion(null);
        }}
      />
    </KeyboardAvoidingView>
    </ReadOnlyNoticeContext.Provider>
    </EnterEditContext.Provider>
  );
}

const SUGGESTIONS = ["Colher de chá", "Colher de sopa", "Xícara", "Unidade", "Fatia", "Copo"];

/** Nova porção (nome + gramas), com prévia dos valores e "Usar como padrão". */
function PortionSheet({
  visible,
  servings,
  editing,
  isDefault,
  preview,
  onClose,
  onSave,
  onRemove,
}: {
  visible: boolean;
  servings: Serving[];
  editing: Serving | null;
  isDefault: boolean;
  preview: (grams: number) => Nutrients | null;
  onClose: () => void;
  onSave: (s: Serving, makeDefault: boolean, replaces?: string) => void;
  onRemove: () => void;
}) {
  const c = usePalette();
  const [name, setName] = useState("");
  const [grams, setGrams] = useState("");
  const [makeDefault, setMakeDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setName(editing?.name ?? "");
    setGrams(editing ? numText(editing.grams) : "");
    setMakeDefault(isDefault);
    setError(null);
  }, [visible, editing, isDefault]);

  const g = parseNum(grams);
  const p = g ? preview(g) : null;
  const others = servings.filter((sv) => sv !== editing);
  // Nome igual ao de uma porção já cadastrada (ao criar): o peso dela aparece no campo e salvar atualiza essa porção.
  const same = editing ? undefined : others.find((o) => o.name.toLowerCase() === name.trim().toLowerCase());
  const sameName = same?.name;
  useEffect(() => {
    if (sameName == null) return;
    const found = servings.find((o) => o.name === sameName);
    if (found) setGrams(numText(found.grams));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sameName]);
  const submit = () => {
    const n = name.trim();
    if (!n) return setError("Dê um nome à porção.");
    if (!g || g <= 0) return setError("Informe quanto pesa a porção.");
    if (!same && others.some((o) => o.name.toLowerCase() === n.toLowerCase())) return setError("Já existe uma porção com esse nome.");
    onSave({ name: same?.name ?? n, grams: g }, makeDefault, same?.name);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={editing ? "Editar porção" : "Nova porção"}>
      <View style={{ gap: 10 }}>
        {servings.length > 0 && (
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 12, color: c.textMuted }}>{editing ? "Porções deste alimento:" : "Já cadastradas neste alimento (toque para ajustar o peso):"}</Text>
            {servings.map((o) => {
              const current = o === editing;
              return (
                <Pressable
                  key={o.name}
                  // Todas aparecem, também ao editar: a que está aberta fica marcada e as outras só informam.
                  disabled={current || !!editing}
                  onPress={() => {
                    setName(o.name);
                    setGrams(numText(o.grams));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Porção ${o.name}, ${fmt(o.grams)} g${current ? ", em edição" : ""}`}
                  style={{ minHeight: 32, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
                >
                  <Text style={{ fontSize: 14, color: current ? c.textSubtle : c.text }}>
                    {o.name} · {fmt(o.grams)} g
                  </Text>
                  {current && (
                    <View style={{ borderWidth: 1, borderColor: c.primary, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 1 }}>
                      <Text style={{ fontSize: 11, color: c.primary }}>editando</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}
        <Field label="Nome da porção" a11y="Nome da porção" value={name} onChangeText={setName} placeholder="Ex.: fatia, colher de sopa, unidade" />
        {same && <Text style={{ fontSize: 12, color: c.textMuted }}>Essa porção já existe: salvar atualiza o peso dela.</Text>}
        <Text style={{ fontSize: 12, color: c.textMuted }}>Sugestões de nome (toque para preencher, ou digite qualquer outro):</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {SUGGESTIONS.map((sug) => (
            <Chip key={sug} label={sug} selected={name === sug} onPress={() => setName(sug)} />
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-end" }}>
          <Field label="Quanto pesa (g)" a11y="Gramas da porção" value={grams} onChangeText={setGrams} keyboardType="decimal-pad" style={{ width: 120 }} center />
          {p && (
            <View style={{ flex: 1, paddingBottom: 4 }}>
              <Text style={{ fontSize: 12, color: c.textMuted }}>Essa porção tem</Text>
              <Text style={{ fontSize: 15, fontWeight: "700", color: c.text }}>
                {fmt(p.kcal, 0)} kcal <Text style={{ fontSize: 12, fontWeight: "400", color: c.textMuted }}>{macroLine(p)}</Text>
              </Text>
            </View>
          )}
        </View>
        <Pressable
          onPress={() => setMakeDefault((d) => !d)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: makeDefault }}
          accessibilityLabel="Usar como padrão"
          style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}
        >
          <Checkbox on={makeDefault} c={c} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 15 }}>Usar como padrão</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>Vem selecionada ao lançar este alimento</Text>
          </View>
        </Pressable>
        {error && <Text style={{ color: c.negative }}>{error}</Text>}
        <Button label={editing ? "Salvar porção" : "Adicionar porção"} onPress={submit} />
        {editing ? <Button label="Remover porção" kind="danger" onPress={onRemove} /> : <Button label="Cancelar" kind="link" onPress={onClose} />}
      </View>
    </Sheet>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: c.background },
    body: { padding: 12, gap: 10, paddingBottom: 100 },
    cardTitle: { fontSize: 15, fontWeight: "600", color: c.text },
    link: { color: c.primary, fontWeight: "600", fontSize: 13 },
    hint: { color: c.textMuted, fontSize: 12 },
    error: { color: c.negative, textAlign: "center" },
    editBand: { backgroundColor: c.warningSoft, paddingHorizontal: 14, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.border },
    editBandText: { color: c.warning, fontSize: 12, fontWeight: "600" },
    fab: { position: "absolute", right: 16, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.primary, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 14, elevation: 6 },
    fabText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  });
