import { View } from "react-native";
import { CARB_LABELS, effectiveQuality, FAT_LABELS, PROTEIN_LABELS, type FoodQuality, type Nutrients } from "@fit-happens/shared";
import { Tag } from "@/ui";

/** Etiquetas de qualidade do alimento (proteína, carboidrato, gorduras), com a dica de combinação quando a proteína é incompleta. */
export function QualityTags({ quality, per100g, name }: { quality?: FoodQuality; per100g: Nutrients; name?: string }) {
  const eff = effectiveQuality({ quality, per100g, name });
  const tags: string[] = [];
  if (eff.protein) {
    const combine = eff.category === "cereais" ? " combine com feijão ou outra leguminosa" : eff.category === "leguminosas" ? " combine com arroz ou outro cereal" : "";
    tags.push(
      eff.protein === "incomplete" && combine
        ? `Proteína incompleta:${combine}`
        : `Proteína ${PROTEIN_LABELS[eff.protein].toLowerCase()}`,
    );
  }
  if (eff.carbSpeed) tags.push(`Carboidrato ${CARB_LABELS[eff.carbSpeed].toLowerCase()}`);
  if (eff.fat) tags.push(`Gorduras ${FAT_LABELS[eff.fat].toLowerCase()}`);
  if (!tags.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {tags.map((t) => (
        <Tag key={t} label={t} />
      ))}
    </View>
  );
}
