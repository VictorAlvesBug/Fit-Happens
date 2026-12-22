import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { scaleNutrients, sumNutrients, type Nutrients } from "@fit-happens/shared";
import { fmt } from "@/format";
import { usePalette } from "@/theme";
import { Button, Sheet } from "@/ui";

const parseGrams = (t: string) => {
  const n = Number(t.trim().replace(",", "."));
  return t.trim() !== "" && Number.isFinite(n) && n > 0 && n <= 100000 ? n : null;
};

/** Alimento ou receita escolhido para virar ingrediente; `grams` é a quantidade inicial (a porção do card). */
export interface GroupItem {
  _id: string;
  name: string;
  per100g: Nutrients;
  grams: number;
}

/**
 * "Agrupar como receita" a partir de Meus Alimentos ou Minhas Receitas: os itens selecionados
 * viram os ingredientes de uma receita nova (uma torta pode juntar a massa, o recheio e a cobertura,
 * cada um uma receita). A quantidade de cada um começa na porção do card e pode ser trocada.
 */
export function GroupFoodsSheet({
  visible,
  foods,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  foods: GroupItem[];
  busy?: boolean;
  onClose: () => void;
  onConfirm: (input: { name: string; servings: number; grams: Record<string, number> }) => void;
}) {
  const c = usePalette();
  const [name, setName] = useState("");
  const [servings, setServings] = useState(1);
  const [texts, setTexts] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!visible) return;
    setName("");
    setServings(1);
    setTexts(Object.fromEntries(foods.map((f) => [f._id, fmt(f.grams)])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const grams = Object.fromEntries(foods.map((f) => [f._id, parseGrams(texts[f._id] ?? "")]));
  const valid = foods.length > 0 && foods.every((f) => grams[f._id] != null);
  const totalG = foods.reduce((t, f) => t + (grams[f._id] ?? 0), 0);
  const total = sumNutrients(foods.map((f) => scaleNutrients(f.per100g, grams[f._id] ?? 0)));
  const portion = servings === 1 ? "1 porção" : `${servings} porções`;

  return (
    <Sheet visible={visible} onClose={onClose} title="Agrupar como receita">
      <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: c.textMuted, fontSize: 13 }}>
          {foods.length} {foods.length === 1 ? "item vira" : "itens viram"} ingrediente{foods.length === 1 ? "" : "s"} da receita. Ajuste a quantidade de cada um.
        </Text>
        <View style={{ backgroundColor: c.surfaceAlt, borderRadius: 12, padding: 10, gap: 8 }}>
          {foods.map((f) => (
            <View key={f._id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text style={{ flex: 1, color: c.text, fontSize: 13 }} numberOfLines={1}>
                {f.name}
              </Text>
              <TextInput
                value={texts[f._id] ?? ""}
                onChangeText={(t) => setTexts((prev) => ({ ...prev, [f._id]: t }))}
                keyboardType="decimal-pad"
                selectTextOnFocus
                accessibilityLabel={`Gramas de ${f.name}`}
                style={{
                  width: 72,
                  textAlign: "right",
                  borderWidth: 1,
                  borderColor: grams[f._id] == null ? c.negative : c.borderStrong,
                  borderRadius: 8,
                  paddingHorizontal: 8,
                  minHeight: 40,
                  color: c.text,
                  fontSize: 14,
                }}
              />
              <Text style={{ color: c.textMuted, fontSize: 13 }}>g</Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6 }}>
            <Text style={{ flex: 1, color: c.text, fontWeight: "700", fontSize: 13 }}>Total · {fmt(totalG, 0)} g</Text>
            <Text style={{ color: c.text, fontWeight: "700", fontSize: 13 }}>{fmt(total.kcal, 0)} kcal</Text>
          </View>
        </View>

        <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>Nome da receita</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          maxLength={120}
          placeholder="Ex.: Vitamina da manhã"
          placeholderTextColor={c.textSubtle}
          accessibilityLabel="Nome da receita agrupada"
          style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, color: c.text, fontSize: 15 }}
        />

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 15 }}>Rende</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>
              1 porção = <Text style={{ fontWeight: "700", color: c.primary }}>{fmt(totalG / servings, 0)} g</Text>
            </Text>
          </View>
          <Pressable onPress={() => setServings((n) => Math.max(1, n - 1))} accessibilityRole="button" accessibilityLabel="Menos porções" style={stepper(c)}>
            <Text style={{ color: c.text, fontSize: 20 }}>−</Text>
          </Pressable>
          <Text style={{ color: c.text, fontWeight: "700", minWidth: 72, textAlign: "center" }}>{portion}</Text>
          <Pressable onPress={() => setServings((n) => Math.min(50, n + 1))} accessibilityRole="button" accessibilityLabel="Mais porções" style={stepper(c)}>
            <Text style={{ color: c.text, fontSize: 20 }}>+</Text>
          </Pressable>
        </View>

        <Button
          label="Criar receita"
          onPress={() => onConfirm({ name: name.trim(), servings, grams: Object.fromEntries(foods.map((f) => [f._id, grams[f._id]!])) })}
          busy={busy}
          disabled={!name.trim() || !valid}
        />
        <Button label="Cancelar" kind="link" onPress={onClose} />
        <Text style={{ color: c.textSubtle, fontSize: 12, textAlign: "center" }}>Fica salva em Minhas Receitas. Os itens escolhidos continuam como estão.</Text>
      </ScrollView>
    </Sheet>
  );
}

const stepper = (c: ReturnType<typeof usePalette>) => ({
  width: 44,
  height: 44,
  borderRadius: 22,
  borderWidth: 1,
  borderColor: c.border,
  alignItems: "center" as const,
  justifyContent: "center" as const,
});
