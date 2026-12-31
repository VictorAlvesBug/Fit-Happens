import { useMemo, useState } from "react";
import { useDiscardGuard } from "@/useDiscardGuard";
import { Image, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scaleNutrients, type Food, type Nutrients, type Serving } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { Field, FormCard } from "@/components/ItemForm";
import { PlaceSelector } from "@/components/PlaceSelector";
import { EnlargeablePhoto } from "@/components/PhotoViewer";
import { useDiary } from "@/diary";
import { errorMessage } from "@/diaryActions";
import { rememberFoods } from "@/foodCache";
import { dayName, fmt, mealForNow, todayISO } from "@/format";
import { NUTRIENT_FIELDS } from "@/items";
import { takeLabelDraft, type LabelNutrient } from "@/label";
import { usePalette, type Palette } from "@/theme";
import { Button, Segmented, useToast } from "@/ui";

/**
 * "Confira os valores lidos" (tela 7): alimento novo a partir da tabela nutricional
 * fotografada. Os valores são os da porção da tabela (como na embalagem) e vão para a
 * API por 100 g; a porção da tabela vira uma porção do alimento com o nome informado.
 * Vindo de um código de barras não encontrado, o código fica ligado ao alimento.
 * Sem leitura (erro), a mesma tela serve para preencher à mão.
 */

type Values = Partial<Record<LabelNutrient, string>>;

const numText = (n: number | null | undefined) => (n == null ? "" : String(Math.round(n * 100) / 100).replace(".", ","));
const parseNum = (t: string | undefined): number | null => {
  if (t == null || !t.trim()) return null;
  const n = Number(t.trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const FIELDS = NUTRIENT_FIELDS.filter((f): f is (typeof NUTRIENT_FIELDS)[number] & { key: LabelNutrient } => f.key !== "vitaminAMcg" && f.key !== "vitaminCMg" && f.key !== "vitaminDMcg");

export default function LabelScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ date?: string; meal?: string; barcode?: string }>();
  const { call, user } = useAuth();
  const { add } = useDiary();
  const toast = useToast();
  const [draft] = useState(takeLabelDraft);
  const reading = draft.reading;

  const [name, setName] = useState(reading?.name ?? "");
  const [amountText, setAmountText] = useState(numText(reading?.servingAmount ?? 100));
  const [unit, setUnit] = useState<"g" | "ml">(reading?.servingUnit ?? "g");
  const [servingName, setServingName] = useState(reading?.servingName ?? "");
  const [values, setValues] = useState<Values>(() => {
    const v: Values = {};
    for (const f of FIELDS) v[f.key] = numText(reading?.values[f.key]);
    return v;
  });
  const [uncertain, setUncertain] = useState(() => new Set(reading?.uncertain ?? []));
  const [showAll, setShowAll] = useState(!reading);
  const [eatText, setEatText] = useState(numText(reading?.servingAmount ?? 100));
  const [date, setDate] = useState(params.date ?? todayISO());
  const [meal, setMeal] = useState(params.meal ?? mealForNow(user?.settings.mealSlots ?? []));
  const [busy, setBusy] = useState<"save" | "add" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A leitura da tabela usa a cota de leituras: pergunta antes de descartá-la sem salvar.
  const allowLeaving = useDiscardGuard(true);

  const barcode = params.barcode && /^\d{8,14}$/.test(params.barcode) ? params.barcode : null;
  const amount = parseNum(amountText);
  const portion = amount ? `${fmt(amount, 2)} ${unit}` : "–";
  const eat = parseNum(eatText);

  /** Nutrientes por 100 g a partir dos valores da porção (null se faltar algo obrigatório). */
  const per100g = useMemo((): Nutrients | null => {
    if (!amount || amount <= 0) return null;
    const factor = 100 / amount;
    const n: Partial<Nutrients> = {};
    for (const f of FIELDS) {
      const v = parseNum(values[f.key]);
      if (f.main && v == null) return null;
      if (f.key === "fiber") n.fiber = v == null ? null : v * factor;
      else if (v != null) (n as Record<string, number>)[f.key] = v * factor;
    }
    return n as Nutrients;
  }, [values, amount]);

  const eatPreview = per100g && eat ? scaleNutrients(per100g, eat) : null;

  const setValue = (key: LabelNutrient, t: string) => {
    setValues((v) => ({ ...v, [key]: t }));
    // Mexeu no campo: deixa de ser "incerto".
    if (uncertain.has(key)) setUncertain((u) => new Set([...u].filter((k) => k !== key)));
  };

  const validate = (): string | null => {
    if (!name.trim()) return "Dê um nome ao alimento.";
    if (!amount || amount <= 0 || amount > 10000) return "Informe a porção da tabela (em g ou ml).";
    if (!per100g) return "Preencha as calorias, os carboidratos, as gorduras e as proteínas da porção.";
    if (per100g.kcal > 1000) return "Calorias altas demais para a porção: confira os valores.";
    const tooBig = FIELDS.find((f) => f.unit === "g" && (parseNum(values[f.key]) ?? 0) > amount * 1.01);
    if (tooBig) return `${tooBig.label} maior que a porção: confira os valores.`;
    return null;
  };

  const save = async (andAdd: boolean) => {
    const problem = validate();
    if (problem) return setError(problem);
    if (andAdd && (!eat || eat > 10000)) return setError("Informe quanto você vai consumir agora.");
    const grams = amount!;
    const sName = servingName.trim() || (unit === "ml" ? `${fmt(grams, 2)} ml` : grams === 100 ? "" : "porção");
    const servings: Serving[] = sName ? [{ name: sName.slice(0, 60), grams }] : [];
    const body = {
      name: name.trim(),
      barcode,
      per100g,
      referenceGrams: grams !== 100 ? grams : null,
      servings,
      defaultServing: servings[0]?.name ?? null,
    };
    setBusy(andAdd ? "add" : "save");
    setError(null);
    try {
      const { food } = await call<{ food: Food }>("/api/foods", { body });
      rememberFoods([food]);
      if (andAdd) {
        const serving = servings[0];
        const qty = serving ? eat! / serving.grams : 0;
        // Múltiplo "redondo" da porção (½, 1, 1½…): lança como porção; senão, em gramas.
        const asServing = serving && Math.abs(qty * 4 - Math.round(qty * 4)) < 1e-6 && qty > 0;
        await add({
          date,
          mealSlotId: meal,
          refId: food._id,
          grams: eat!,
          ...(asServing ? { serving: { name: serving.name, quantity: qty } } : {}),
        });
        const slot = user?.settings.mealSlots.find((m) => m.id === meal);
        toast({ message: `${food.name} salvo e adicionado em ${slot?.name ?? "refeição"} de ${dayName(date)}` });
        allowLeaving();
        router.dismissTo("/");
      } else {
        toast({ message: `${food.name} salvo em Meus itens` });
        allowLeaving();
        router.back();
      }
    } catch (e) {
      setError(errorMessage(e));
      setBusy(null);
    }
  };

  const shown = showAll ? FIELDS : FIELDS.filter((f) => f.main || (values[f.key] ?? "") !== "" || uncertain.has(f.key));
  const hidden = FIELDS.length - shown.length;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Stack.Screen options={{ title: "Confira os valores lidos" }} />
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          {draft.photoUri ? (
            <EnlargeablePhoto uri={draft.photoUri} label="Foto da tabela"><Image source={{ uri: draft.photoUri }} style={s.photo} accessibilityLabel="Foto da tabela" /></EnlargeablePhoto>
          ) : (
            <View style={[s.photo, { alignItems: "center", justifyContent: "center" }]}>
              <Text style={{ fontSize: 11, color: c.textMuted }}>{reading ? "Foto" : "Sem foto"}</Text>
            </View>
          )}
          <Text style={s.intro}>
            {reading
              ? uncertain.size
                ? "Lido da foto. Campos em amarelo ficaram incertos: confira antes de salvar."
                : "Lido da foto. Confira os valores antes de salvar."
              : `${draft.error ? `${draft.error} ` : ""}Preencha os valores como estão na tabela da embalagem.`}
          </Text>
        </View>

        <FormCard>
          <Field label="Nome" a11y="Nome do alimento" value={name} onChangeText={setName} placeholder="Ex.: Granola tradicional" />
          {barcode && (
            <View style={s.barcode}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: "600", fontSize: 13 }}>{`${barcode} será ligado`}</Text>
                <Text style={{ color: c.textMuted, fontSize: 12 }}>Na próxima leitura deste código, o app acha este alimento direto</Text>
              </View>
              <Text style={{ color: c.positive, fontWeight: "700" }}>✓</Text>
            </View>
          )}
          <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
            <Field label="Porção da tabela" a11y="Porção da tabela" value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" style={{ flex: 1 }} />
            <View style={{ width: 104 }}>
              <Segmented
                options={[
                  { value: "g", label: "g" },
                  { value: "ml", label: "ml" },
                ]}
                value={unit}
                onChange={setUnit}
              />
            </View>
          </View>
          <Field label="Nome da porção" a11y="Nome da porção" value={servingName} onChangeText={setServingName} placeholder="Ex.: ½ xícara, 2 fatias" />
          <Text style={s.hint}>
            {servingName.trim() && amount
              ? `"${servingName.trim()}" é a medida caseira impressa na embalagem. Vira a opção "${servingName.trim()} (${fmt(amount, 2)} g)" na hora de lançar.`
              : "A medida caseira impressa na embalagem (opcional). Vira uma opção na hora de lançar."}
            {unit === "ml" ? " Em líquidos, 1 ml conta como 1 g." : ""}
          </Text>
        </FormCard>

        <FormCard style={{ gap: 0 }}>
          <Text style={[s.hint, { paddingBottom: 4 }]}>{`Valores por porção (${portion}), como na embalagem`}</Text>
          {shown.map((f) => {
            const unsure = uncertain.has(f.key);
            return (
              <View key={f.key} style={s.row}>
                <Text style={s.rowLabel}>{f.label}</Text>
                <View style={[s.valueBox, unsure && { backgroundColor: c.warningSoft, borderColor: c.warning }]}>
                  <TextInput
                    value={values[f.key] ?? ""}
                    onChangeText={(t) => setValue(f.key, t)}
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                    placeholder="–"
                    placeholderTextColor={c.textSubtle}
                    accessibilityLabel={`${f.label} da porção`}
                    accessibilityHint={unsure ? "Valor incerto: confira" : undefined}
                    style={s.valueInput}
                  />
                  <Text style={s.valueUnit}>{f.unit}</Text>
                </View>
              </View>
            );
          })}
          {hidden > 0 && (
            <Pressable onPress={() => setShowAll(true)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={s.link}>{`+ Outros nutrientes (${hidden})`}</Text>
            </Pressable>
          )}
        </FormCard>
        {error && <Text style={s.error}>{error}</Text>}
      </ScrollView>

      <View style={[s.footer, { paddingBottom: 10 + insets.bottom }]}>
        <PlaceSelector date={date} meal={meal} onChangeDate={setDate} onChangeMeal={setMeal} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ flex: 1, color: c.text, fontSize: 14 }}>Quanto você vai consumir agora?</Text>
          {eatPreview && <Text style={{ color: c.textMuted, fontSize: 12 }}>{`${fmt(eatPreview.kcal, 0)} kcal`}</Text>}
          <View style={[s.valueBox, { minWidth: 96 }]}>
            <TextInput
              value={eatText}
              onChangeText={setEatText}
              keyboardType="decimal-pad"
              selectTextOnFocus
              accessibilityLabel="Quanto vai consumir agora"
              style={[s.valueInput, { fontSize: 16, fontWeight: "700" }]}
            />
            <Text style={s.valueUnit}>{unit}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button label="Apenas salvar" kind="secondary" onPress={() => void save(false)} busy={busy === "save"} disabled={busy != null} style={{ flex: 1 }} />
          <Button label="Salvar e adicionar ao diário" onPress={() => void save(true)} busy={busy === "add"} disabled={busy != null} style={{ flex: 1.4 }} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    body: { padding: 12, gap: 10, paddingBottom: 24 },
    photo: { width: 56, height: 56, borderRadius: 10, backgroundColor: c.surfaceAlt },
    intro: { flex: 1, fontSize: 12, lineHeight: 18, color: c.textMuted },
    barcode: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: c.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
    hint: { color: c.textMuted, fontSize: 12, lineHeight: 18 },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, borderTopWidth: 1, borderTopColor: c.border, gap: 8 },
    rowLabel: { flex: 1, color: c.text, fontSize: 14 },
    valueBox: { flexDirection: "row", alignItems: "center", minWidth: 92, minHeight: 36, borderWidth: 1, borderColor: c.border, borderRadius: 8, paddingHorizontal: 8, gap: 4 },
    valueInput: { flex: 1, color: c.text, fontSize: 14, fontWeight: "600", textAlign: "right", paddingVertical: 4 },
    valueUnit: { color: c.textMuted, fontSize: 12 },
    link: { color: c.primary, fontWeight: "600", fontSize: 13 },
    error: { color: c.negative, textAlign: "center" },
    footer: { paddingHorizontal: 16, paddingTop: 10, gap: 8, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border },
  });
