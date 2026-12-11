import { useState } from "react";
import { Pressable, Text, TextInput, View, type KeyboardTypeOptions, type StyleProp, type ViewStyle } from "react-native";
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
import { Chip, Sheet } from "@/ui";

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

/** Campo com rótulo visível em cima; `a11y` é o nome do campo para leitores de tela (e para o teste). */
export function Field({
  label,
  a11y,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  editable = true,
  multiline,
  style,
  center,
}: {
  label: string;
  a11y: string;
  value: string;
  onChangeText?: (t: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  editable?: boolean;
  multiline?: boolean;
  style?: StyleProp<ViewStyle>;
  center?: boolean;
}) {
  const c = usePalette();
  return (
    <View style={[{ gap: 4 }, style]}>
      {label ? <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>{label}</Text> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.textSubtle}
        keyboardType={keyboardType}
        editable={editable}
        multiline={multiline}
        selectTextOnFocus
        accessibilityLabel={a11y}
        style={{
          borderWidth: 1,
          borderColor: editable ? c.borderStrong : c.border,
          borderRadius: 10,
          paddingHorizontal: 12,
          paddingVertical: multiline ? 10 : 0,
          minHeight: multiline ? 88 : 44,
          fontSize: 15,
          color: c.text,
          backgroundColor: editable ? c.surface : c.surfaceAlt,
          textAlign: center ? "center" : "left",
          textAlignVertical: multiline ? "top" : "center",
        }}
      />
    </View>
  );
}

/** Linha "Rótulo  [a] [b] [c]" de etiquetas exclusivas. Tocar na marcada volta para a estimativa. */
function ChoiceRow<T extends string>({
  label,
  labels,
  value,
  onChange,
  readOnly,
}: {
  label: string;
  labels: Record<T, string>;
  value: T | null;
  onChange: (v: T | undefined) => void;
  readOnly?: boolean;
}) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <Text style={{ width: 84, fontSize: 12, color: c.textMuted }}>{label}</Text>
      {(Object.keys(labels) as T[]).map((k) => (
        <Chip key={k} label={labels[k]} selected={value === k} onPress={readOnly ? undefined : () => onChange(value === k ? undefined : k)} />
      ))}
      {value == null && <Text style={{ fontSize: 12, color: c.textSubtle }}>não se aplica</Text>}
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
  onChange,
  readOnly,
}: {
  quality: FoodQuality;
  per100g: Nutrients;
  onChange?: (q: FoodQuality) => void;
  readOnly?: boolean;
}) {
  const c = usePalette();
  const [pickCategory, setPickCategory] = useState(false);
  const eff = effectiveQuality({ quality, per100g });
  const set = <K extends keyof FoodQuality>(key: K, value: FoodQuality[K] | undefined) => {
    const next = { ...quality };
    if (value === undefined) delete next[key];
    else next[key] = value;
    onChange?.(next);
  };
  const tip =
    eff.protein && eff.protein !== "complete" && (eff.category === "cereais" || eff.category === "leguminosas")
      ? "Cereal + leguminosa (ex.: arroz e feijão) se completam."
      : null;
  return (
    <FormCard>
      <CardTitle title="Qualidade" right={<Text style={{ fontSize: 12, color: c.textMuted }}>opcional · sugerida pela categoria</Text>} />
      <Pressable
        onPress={readOnly ? undefined : () => setPickCategory(true)}
        accessibilityRole="button"
        accessibilityLabel="Categoria do alimento"
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, minHeight: 44 }}
      >
        <Text style={{ fontSize: 14, color: c.text }}>
          <Text style={{ fontSize: 12, color: c.textMuted }}>Categoria </Text>
          {categoryLabel(quality.category) ?? "não informada"}
        </Text>
        {!readOnly && <Text style={{ color: c.textMuted }}>▾</Text>}
      </Pressable>
      <ChoiceRow<ProteinQuality> label="Proteína" labels={PROTEIN_LABELS} value={eff.protein} onChange={(v) => set("protein", v)} readOnly={readOnly} />
      <ChoiceRow<CarbSpeed> label="Carboidrato" labels={CARB_LABELS} value={eff.carbSpeed} onChange={(v) => set("carbSpeed", v)} readOnly={readOnly} />
      <ChoiceRow<FatQuality> label="Gorduras" labels={FAT_LABELS} value={eff.fat} onChange={(v) => set("fat", v)} readOnly={readOnly} />
      {tip && <Text style={{ fontSize: 12, color: c.textMuted }}>{tip}</Text>}
      <Text style={{ fontSize: 12, color: c.textSubtle }}>
        Estimativa{eff.estimated.protein || eff.estimated.carbSpeed || eff.estimated.fat ? " pela categoria e pelos nutrientes" : ""}. Carboidrato pela categoria e
        pela fibra; gordura pela proporção saturada/mono/poli/trans.
      </Text>
      <AlertsLine per100g={per100g} category={quality.category} />

      <Sheet visible={pickCategory} onClose={() => setPickCategory(false)} title="Categoria">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingBottom: 8 }}>
          {FOOD_CATEGORIES.map((cat) => (
            <Chip
              key={cat.id}
              label={cat.label}
              selected={quality.category === cat.id}
              onPress={() => {
                // Trocar a categoria refaz as sugestões (escolhas anteriores saem).
                onChange?.(quality.category === cat.id ? {} : { category: cat.id as FoodCategory });
                setPickCategory(false);
              }}
            />
          ))}
        </View>
      </Sheet>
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
