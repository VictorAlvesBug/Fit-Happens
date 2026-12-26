import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { Nutrients } from "@fit-happens/shared";
import { fmt } from "@/format";
import { usePalette } from "@/theme";
import { usePanelExpanded } from "@/ui/panelGesture";

/** Aparece quando o painel é puxado para cima: todos os nutrientes da quantidade escolhida. */
/** `tags`: etiquetas de qualidade, mostradas só no painel ampliado, logo abaixo dos nutrientes. */
export function ExpandedNutrients({ n, expanded, tags }: { n: Nutrients; expanded?: boolean; tags?: ReactNode }) {
  const c = usePalette();
  const fromPanel = usePanelExpanded();
  if (!(expanded ?? fromPanel)) {
    return <Text style={{ fontSize: 12, color: c.textSubtle, textAlign: "center" }}>Puxe para cima para ver todos os nutrientes</Text>;
  }
  const rows: [string, number | null | undefined, string][] = [
    ["Calorias", n.kcal, "kcal"], ["Carboidratos", n.carbsTotal, "g"], ["Fibras", n.fiber, "g"], ["Açúcares", n.sugars, "g"],
    ["Gorduras", n.fat, "g"], ["Saturada", n.saturatedFat, "g"], ["Trans", n.transFat, "g"], ["Proteínas", n.protein, "g"],
    ["Sódio", n.sodiumMg, "mg"], ["Potássio", n.potassiumMg, "mg"], ["Cálcio", n.calciumMg, "mg"], ["Ferro", n.ironMg, "mg"],
    ["Colesterol", n.cholesterolMg, "mg"], ["Vitamina C", n.vitaminCMg, "mg"],
  ];
  return (
    <View style={{ gap: 6 }}>
      {rows.filter(([, v]) => v != null).map(([label, v, unit]) => (
        <View key={label} style={{ flexDirection: "row", alignItems: "flex-end" }}>
          <Text style={{ color: c.textMuted, fontSize: 14 }}>{label}</Text>
          {/* Linha pontilhada entre o nome e o valor, para a leitura acompanhar a linha. */}
          <View style={{ flex: 1, height: 1, overflow: "hidden", marginHorizontal: 8, alignSelf: "flex-end", marginBottom: 5 }}>
            <View style={{ height: 3, borderWidth: 1, borderStyle: "dotted", borderColor: c.textSubtle, borderRadius: 1 }} />
          </View>
          <Text style={{ color: c.text, fontSize: 14, fontWeight: "600" }}>{fmt(v!, 1)} {unit}</Text>
        </View>
      ))}
      {tags}
    </View>
  );
}
