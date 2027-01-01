import { useContext, useRef } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput as RNTextInput, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { fit4 } from "@/format";
import { usePalette } from "@/theme";
import { MACRO_COLORS, MacroRing } from "@/components/MacroRing";
import { ReadOnlyNoticeContext, useClickToAct } from "@/components/ItemForm";

/** Cor da borda de cada linha: a mesma do arco do gráfico (calorias fica neutra). */
const BORDER_OF: Record<string, string | undefined> = {
  kcal: undefined,
  carbsTotal: MACRO_COLORS.carbs,
  fat: MACRO_COLORS.fat,
  protein: MACRO_COLORS.protein,
};

export interface MacroRow {
  key: "kcal" | "carbsTotal" | "fat" | "protein";
  label: string;
  unit: string;
  value: string;
  onChange?: (t: string) => void;
}

/**
 * Calorias, carboidratos, gorduras e proteínas empilhados à esquerda (valor à esquerda e
 * unidade à direita, borda na cor do gráfico) e o gráfico à direita, maior.
 * Sem `onChange` é só leitura (receita); com ele, os campos são digitáveis (alimento).
 */
export function MacroPanel({ rows, ring }: { rows: MacroRow[]; ring: { kcal: number; carbs: number; protein: number; fat: number } }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 164, gap: 6 }}>
        {rows.map((r) => (
          <Row key={r.key} row={r} borderColor={BORDER_OF[r.key] ?? c.borderStrong} />
        ))}
      </View>
      <View style={{ flex: 1, alignItems: "center" }}>
        <MacroRing kcal={ring.kcal} carbs={ring.carbs} protein={ring.protein} fat={ring.fat} size={128} />
      </View>
    </View>
  );
}

function Row({ row, borderColor }: { row: MacroRow; borderColor: string }) {
  const c = usePalette();
  const notice = useContext(ReadOnlyNoticeContext);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Text style={{ width: 64, color: c.textMuted, fontSize: 12, fontWeight: "600" }} numberOfLines={1}>
        {row.key === "carbsTotal" ? "Carbos" : row.label}
      </Text>
      <View style={{ width: 94 }}>
        <MacroBox value={row.value} unit={row.unit} borderColor={borderColor} onChange={row.onChange} notice={notice} a11yLabel={`${row.label} da porção`} />
      </View>
    </View>
  );
}

/**
 * Campo colorido de calorias/macros: valor à esquerda, unidade à direita, borda na cor do gráfico.
 * Mostra no máximo 4 caracteres (ver `fit4`) e não aceita digitar mais que isso; se ainda assim
 * ficar apertado, a letra diminui um pouco. Sem `onChange` é só leitura.
 */
export function MacroBox({
  value,
  unit,
  borderColor,
  onChange,
  notice,
  invalid,
  a11yLabel,
}: {
  value: string;
  unit: string;
  borderColor: string;
  onChange?: (t: string) => void;
  notice?: (() => void) | null;
  invalid?: boolean;
  a11yLabel: string;
}) {
  const c = usePalette();
  const ref = useRef<RNTextInput>(null);
  const editable = !!onChange;
  const shown = fit4(value);
  const web = useClickToAct(!editable ? notice : null);
  const isWeb = Platform.OS === "web";
  return (
    <View accessible={!editable} accessibilityLabel={editable ? undefined : `${shown} ${unit}`} {...((web ?? {}) as object)}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderWidth: 1.5,
          borderColor: invalid ? c.negative : borderColor,
          borderRadius: 10,
          minHeight: 40,
          paddingHorizontal: 10,
          backgroundColor: editable ? c.surface : c.surfaceAlt,
        }}
      >
        {/* Como nos outros campos numéricos: o dedo não cai direto no campo nativo (segura o gesto de rolar). */}
        <View pointerEvents={isWeb ? "auto" : "none"} style={{ flex: 1 }}>
          <TextInput
            ref={ref}
            value={shown}
            editable={editable}
            onChangeText={(t) => onChange?.(t.length <= 4 ? t : fit4(t))}
            maxLength={editable ? 4 : undefined}
            keyboardType="decimal-pad"
            selectTextOnFocus
            style={{ color: c.text, fontSize: shown.length > 4 ? 12 : 15, padding: 0, textAlign: "left" }}
          />
        </View>
        <Text style={{ color: c.textMuted, fontSize: 13, marginLeft: 6 }}>{unit}</Text>
        {!editable && notice && !isWeb && <Pressable onPress={notice} accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} />}
      </View>
      {editable && !isWeb && (
        <Pressable onPress={() => ref.current?.focus()} accessibilityRole="button" accessibilityLabel={a11yLabel} style={StyleSheet.absoluteFill} />
      )}
    </View>
  );
}
