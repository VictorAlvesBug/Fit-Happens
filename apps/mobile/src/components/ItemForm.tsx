import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useKeyboardHeight } from "@/useKeyboardHeight";
import { MarkdownInput, MarkdownText } from "./Markdown";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type KeyboardTypeOptions, type StyleProp, type TextInput as RNTextInput, type ViewStyle } from "react-native";
import { TextInput } from "@/components/TextInput";
import {
  CARB_LABELS,
  categoryLabel,
  effectiveQuality,
  FAT_LABELS,
  FOOD_CATEGORIES,
  labelingAlerts,
  PROTEIN_LABELS,
  type CarbSpeed,
  type FatQuality,
  type FoodCategory,
  type FoodQuality,
  type Nutrients,
  type ProteinQuality,
} from "@fit-happens/shared";
import { usePalette } from "@/theme";
import { Button, Chip, Select } from "@/ui";

/** Peças dos formulários de alimento e receita (campos, qualidade, alertas). */

export function FormCard({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  return (
    <View style={[{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 8 }, style]}>
      {children}
    </View>
  );
}

export function CardTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 32 }}>
      <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>{title}</Text>
      {right}
    </View>
  );
}

/**
 * Texto longo (descrição, observação). Em vez de um campo que cresce com o texto (o Android
 * selecionava tudo ao crescer e o próximo caractere apagava o texto), mostra uma prévia e abre a
 * edição num painel com caixa de altura fixa, que rola por dentro.
 */
export function LongText({
  a11y,
  title,
  value,
  onChangeText,
  placeholder,
  editable = true,
  maxLength,
  markdown,
}: {
  a11y: string;
  title: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  editable?: boolean;
  maxLength?: number;
  /** Texto em Markdown simples: aparece formatado e a edição tem os botões T, B, link e lista. */
  markdown?: boolean;
}) {
  const c = usePalette();
  const enterEdit = useContext(EnterEditContext);
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  // Texto longo: o painel rola (limitado ao espaço acima do teclado) e acompanha quem digita no fim do texto.
  const scroller = useRef<ScrollView>(null);
  const caretAtEnd = useRef(true);
  const show = () => {
    setDraft(value);
    setOpen(true);
  };
  const done = () => {
    if (draft !== value) onChangeText(draft);
    setOpen(false);
  };
  return (
    <>
      <Pressable
        onPress={editable ? show : (enterEdit ?? undefined)}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        style={{
          borderWidth: 1,
          borderColor: editable ? c.borderStrong : c.border,
          borderRadius: 10,
          paddingHorizontal: 12,
          paddingVertical: 10,
          minHeight: 88,
          backgroundColor: editable ? c.surface : c.surfaceAlt,
        }}
      >
        {markdown && value ? (
          <MarkdownText text={value} />
        ) : (
          <Text style={{ fontSize: 15, color: value ? c.text : c.textSubtle }}>
            {value || placeholder || ""}
          </Text>
        )}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={done} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-start", paddingTop: 48, paddingHorizontal: 12 }}>
          <View style={{ backgroundColor: c.surface, borderRadius: 16, padding: 14, gap: 10, maxHeight: Math.max(240, height - keyboard - 48 - 12) }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontSize: 16, fontWeight: "600", color: c.text }}>{title}</Text>
              <Button label="Concluir" onPress={done} />
            </View>
            <ScrollView
              ref={scroller}
              style={{ flexShrink: 1 }}
              keyboardShouldPersistTaps="handled"
              onContentSizeChange={() => {
                if (caretAtEnd.current) scroller.current?.scrollToEnd({ animated: false });
              }}
            >
            {markdown ? (
              <MarkdownInput
                value={draft}
                onChangeText={setDraft}
                maxLength={maxLength}
                placeholder={placeholder}
                a11y={`${a11y} (edição)`}
                autoFocus
                minHeight={Math.max(160, Math.min(320, height * 0.38))}
                maxHeight={100000}
                onCaret={(atEnd) => {
                  caretAtEnd.current = atEnd;
                }}
              />
            ) : (
            <TextInput
              value={draft}
              onChangeText={setDraft}
              multiline
              autoFocus
              maxLength={maxLength}
              placeholder={placeholder}
              placeholderTextColor={c.textSubtle}
              accessibilityLabel={`${a11y} (edição)`}
              onSelectionChange={(e) => {
                caretAtEnd.current = e.nativeEvent.selection.end >= draft.length;
              }}
              style={{
                minHeight: Math.max(160, Math.min(320, height * 0.38)),
                borderWidth: 1,
                borderColor: c.borderStrong,
                borderRadius: 10,
                padding: 10,
                fontSize: 15,
                color: c.text,
                textAlignVertical: "top",
              }}
            />
            )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

/** Campo com rótulo visível em cima; `a11y` é o nome do campo para leitores de tela (e para o teste). */
/**
 * Aviso para toque num campo que não pode ser editado (ex.: alimento que não é meu, calorias da receita).
 * Quem fornece o contexto decide a mensagem; campos desabilitados passam a responder ao toque com ele.
 */
const webPointer = Platform.OS === "web" ? ({ cursor: "pointer" } as object) : null;

/**
 * Web (mouse): num campo só de leitura, um clique simples entra em edição (ou avisa), mas arrastar,
 * duplo ou triplo clique servem para selecionar o texto e não podem ser tratados como clique.
 * Devolve props para o contêiner do campo; no celular devolve null (vale o toque/duplo toque).
 */
export function useClickToAct(act: (() => void) | null | undefined): object | null {
  const down = useRef<{ x: number; y: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  if (Platform.OS !== "web" || !act) return null;
  return {
    onPointerDown: (e: { clientX: number; clientY: number }) => {
      down.current = { x: e.clientX, y: e.clientY };
    },
    onClick: (e: { clientX: number; clientY: number; detail?: number }) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const d = down.current;
      const moved = !d || Math.abs(e.clientX - d.x) > 3 || Math.abs(e.clientY - d.y) > 3;
      if (moved || (e.detail ?? 1) > 1) return; // arrasto, duplo ou triplo clique: é seleção
      timer.current = setTimeout(act, 280); // espera para saber se vem um segundo clique
    },
  };
}
export const ReadOnlyNoticeContext = createContext<(() => void) | null>(null);

/**
 * Na web (mouse), clicar num campo da visualização entra no modo de edição; no celular vale o duplo toque.
 * Quem fornece o contexto só o preenche quando a pessoa pode editar o item.
 */
export const EnterEditContext = createContext<(() => void) | null>(null);

export function Field(props: FieldProps) {
  const enterEdit = useContext(EnterEditContext);
  const notice = useContext(ReadOnlyNoticeContext);
  const web = useClickToAct(props.editable === false && !props.multiline ? (enterEdit ?? notice) : null);
  if (web) {
    // Web: o texto continua selecionável com o mouse; só o clique simples entra em edição.
    return (
      <View style={[props.style, webPointer]} {...(web as object)}>
        <FieldBody {...props} style={undefined} selectable />
      </View>
    );
  }
  if (props.editable === false && enterEdit && !props.multiline) {
    return (
      <View style={props.style}>
        <FieldBody {...props} style={undefined} />
        <Pressable onPress={enterEdit} accessibilityLabel={`Editar: ${props.a11y}`} accessibilityRole="button" style={[StyleSheet.absoluteFill, webPointer]} />
      </View>
    );
  }
  if (props.editable === false && notice) {
    return (
      <View style={props.style}>
        <FieldBody {...props} style={undefined} />
        <Pressable onPress={notice} accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} />
      </View>
    );
  }
  return <FieldBody {...props} />;
}

interface FieldProps {
  label: string;
  a11y: string;
  value: string;
  onChangeText?: (t: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  editable?: boolean;
  /** Campo só de leitura que deixa selecionar o texto (web). */
  selectable?: boolean;
  multiline?: boolean;
  style?: StyleProp<ViewStyle>;
  center?: boolean;
  /** Abre o teclado já neste campo (ao criar um item novo, o nome). */
  autoFocus?: boolean;
  /** Aviso em vermelho abaixo do campo (ex.: nome repetido), mostrado enquanto a pessoa digita. */
  warning?: string | null;
}

function FieldBody({
  label,
  a11y,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  editable = true,
  selectable,
  multiline,
  style,
  center,
  autoFocus,
  warning,
}: FieldProps) {
  const c = usePalette();
  const inputRef = useRef<RNTextInput>(null);
  const numeric = keyboardType === "decimal-pad" || keyboardType === "number-pad" || keyboardType === "numeric";
  if (multiline) {
    return (
      <View style={[{ gap: 4 }, style]}>
        {label ? <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>{label}</Text> : null}
        <LongText a11y={a11y} title={label || a11y} value={value} onChangeText={onChangeText ?? (() => {})} placeholder={placeholder} editable={editable} markdown />
      </View>
    );
  }
  const inputStyle = {
    borderWidth: 1,
    borderColor: editable ? c.borderStrong : c.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 0,
    minHeight: 44,
    fontSize: 15,
    color: c.text,
    backgroundColor: editable ? c.surface : c.surfaceAlt,
    textAlign: center ? ("center" as const) : ("left" as const),
    textAlignVertical: "center" as const,
  };
  // Campos numéricos (nutrientes, gramas): o dedo nunca cai direto no campo nativo do Android, que
  // segurava o gesto e impedia a tela de rolar. Tocar abre o teclado; arrastar rola a tela.
  if (numeric && editable && Platform.OS !== "web") {
    return (
      <View style={[{ gap: 4 }, style]}>
        {label ? <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>{label}</Text> : null}
        <View>
          <View pointerEvents="none">
            <TextInput
              ref={inputRef}
              value={value}
              onChangeText={onChangeText}
              placeholder={placeholder}
              placeholderTextColor={c.textSubtle}
              keyboardType={keyboardType}
              selectTextOnFocus
              style={inputStyle}
            />
          </View>
          <Pressable
            onPress={() => inputRef.current?.focus()}
            accessibilityRole="button"
            accessibilityLabel={a11y}
            style={StyleSheet.absoluteFill}
          />
        </View>
      </View>
    );
  }
  return (
    <View style={[{ gap: 4 }, style]}>
      {label ? <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>{label}</Text> : null}
      {/* Campo só para ver: o dedo não cai no campo nativo do Android, que segurava o gesto e impedia de rolar a tela. */}
      <View pointerEvents={editable || selectable ? "auto" : "none"}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={c.textSubtle}
          keyboardType={keyboardType}
          editable={editable}
          autoFocus={autoFocus && editable}
          selectTextOnFocus
          accessibilityLabel={a11y}
          style={[inputStyle, warning ? { borderColor: c.negative } : null]}
        />
      </View>
      {warning ? (
        <Text accessibilityLiveRegion="polite" style={{ fontSize: 12, color: c.negative }}>
          {warning}
        </Text>
      ) : null}
    </View>
  );
}

/** Linha "Rótulo  [a] [b] [c]" de etiquetas exclusivas. Tocar na marcada volta para a estimativa. */
function ChoiceRow<T extends string>({
  label,
  labels,
  value,
  suggested,
  onChange,
  readOnly,
}: {
  label: string;
  labels: Record<T, string>;
  value: T | null;
  /** O valor mostrado é a sugestão (o usuário ainda não escolheu). */
  suggested: boolean;
  onChange: (v: T | null | undefined) => void;
  readOnly?: boolean;
}) {
  const c = usePalette();
  // Tocar de novo na escolha desfaz (volta para a sugestão).
  const pick = (v: T | null) => (readOnly ? undefined : () => onChange(!suggested && value === v ? undefined : v));
  return (
    <View style={{ gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text style={{ width: 70, fontSize: 12, color: c.textMuted }} numberOfLines={1}>
          {label}
        </Text>
        <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {(Object.keys(labels) as T[]).map((k) => (
            <Chip key={k} compact label={labels[k]} selected={value === k} onPress={pick(k)} />
          ))}
          <Chip compact label="Não se aplica" selected={value == null} onPress={pick(null)} />
        </View>
      </View>
      {suggested && <Text style={{ marginLeft: 74, fontSize: 11, color: c.textSubtle }}>Sugestão: toque para confirmar ou trocar</Text>}
    </View>
  );
}

/**
 * Qualidade (opcional): categoria, proteína, carboidrato e gordura. O que o
 * usuário não escolheu é sugerido pela categoria e pelos nutrientes.
 */
export function QualityCard({
  quality,
  per100g,
  name,
  onChange,
  readOnly,
  recipe,
  note,
}: {
  quality: FoodQuality;
  per100g: Nutrients;
  /** Nome do alimento: sem categoria escolhida, sugere uma pelo nome. */
  name?: string;
  onChange?: (q: FoodQuality) => void;
  readOnly?: boolean;
  /** Receita: a qualidade já vem calculada pelos ingredientes (só leitura, sem categoria nem sugestões). */
  recipe?: boolean;
  /** Explicação da proteína da receita (ex.: "cereal e leguminosa se completam"). */
  note?: string;
}) {
  const c = usePalette();
  const eff = recipe
    ? {
        category: undefined,
        protein: quality.protein ?? null,
        carbSpeed: quality.carbSpeed ?? null,
        fat: quality.fat ?? null,
        estimated: { category: false, protein: false, carbSpeed: false, fat: false },
      }
    : effectiveQuality({ quality, per100g, name });
  const set = <K extends keyof FoodQuality>(key: K, value: FoodQuality[K] | undefined) => {
    const next = { ...quality };
    if (value === undefined) delete next[key];
    else next[key] = value;
    onChange?.(next);
  };
  const tip =
    recipe
      ? note ? `Proteína: ${note}.` : null
      : eff.protein && eff.protein !== "complete" && (eff.category === "cereais" || eff.category === "leguminosas")
        ? "Cereal + leguminosa (ex.: arroz e feijão) se completam."
        : null;
  const anySuggested = !readOnly && (eff.estimated.category || eff.estimated.protein || eff.estimated.carbSpeed || eff.estimated.fat);
  return (
    <FormCard>
      <CardTitle title="Qualidade" right={recipe ? undefined : <Text style={{ fontSize: 12, color: c.textMuted }}>opcional</Text>} />
      {!recipe && (readOnly ? (
        <Text style={{ fontSize: 14, color: c.text }}>
          <Text style={{ fontSize: 12, color: c.textMuted }}>Categoria </Text>
          {categoryLabel(eff.category) ?? "não informada"}
        </Text>
      ) : (
        <View style={{ gap: 4 }}>
          <Select
            label="Categoria"
            value={eff.category ?? "none"}
            options={[{ value: "none", label: "Não informada" }, ...FOOD_CATEGORIES.map((cat) => ({ value: cat.id, label: cat.label }))]}
            onChange={(v) => onChange?.(v === "none" ? {} : { category: v as FoodCategory })}
          />
          {eff.estimated.category && <Text style={{ fontSize: 12, color: c.textSubtle }}>Sugerida pelo nome</Text>}
        </View>
      ))}
      <ChoiceRow<ProteinQuality> label="Proteína" labels={PROTEIN_LABELS} value={eff.protein} suggested={!readOnly && eff.estimated.protein && eff.protein != null} onChange={(v) => set("protein", v)} readOnly={readOnly} />
      <ChoiceRow<CarbSpeed> label="Carboidrato" labels={CARB_LABELS} value={eff.carbSpeed} suggested={!readOnly && eff.estimated.carbSpeed && eff.carbSpeed != null} onChange={(v) => set("carbSpeed", v)} readOnly={readOnly} />
      <ChoiceRow<FatQuality> label="Gorduras" labels={FAT_LABELS} value={eff.fat} suggested={!readOnly && eff.estimated.fat && eff.fat != null} onChange={(v) => set("fat", v)} readOnly={readOnly} />
      {tip && <Text style={{ fontSize: 12, color: c.textMuted }}>{tip}</Text>}
      <Text style={{ fontSize: 12, color: c.textSubtle }}>
        {recipe
          ? "Qualidade estimada: proteína ponderada pela proteína de cada ingrediente."
          : `${anySuggested ? "As sugestões vêm do nome, da categoria e dos nutrientes; nada é salvo até você tocar. " : ""}Sempre uma estimativa: carboidrato pela categoria e pela fibra; gordura pela proporção saturada/mono/poli/trans.`}
      </Text>
      <AlertsLine per100g={per100g} category={eff.category} />

    </FormCard>
  );
}

/** "Alertas automáticos pelos valores: Alto em sódio" (lupa da ANVISA, por 100 g). */
export function AlertsLine({ per100g, category }: { per100g: Nutrients; category?: FoodCategory }) {
  const c = usePalette();
  const alerts = labelingAlerts(per100g, category);
  return (
    <Text style={{ fontSize: 12, color: c.textMuted }}>
      Alertas automáticos pelos valores:{" "}
      {alerts.length ? <Text style={{ fontWeight: "700", color: c.negative }}>{alerts.join(" · ")}</Text> : "nenhum"}
    </Text>
  );
}
