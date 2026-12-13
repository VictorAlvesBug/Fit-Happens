import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import type { DiaryEntry, MealSlot } from "@fit-happens/shared";
import { dayName, entryNutrients, fmt, quantityLabel } from "@/format";
import { usePalette } from "@/theme";
import { Button, Sheet } from "@/ui";
import { Checkbox } from "./DiarySheets";

/**
 * "Agrupar como receita" (3d): os itens selecionados viram ingredientes de uma
 * receita nova; por padrão eles são trocados pela receita no Diário.
 */
export function GroupRecipeSheet({
  visible,
  entries,
  meals,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  entries: DiaryEntry[];
  meals: MealSlot[];
  busy?: boolean;
  onClose: () => void;
  onConfirm: (input: { name: string; servings: number; replace: boolean }) => void;
}) {
  const c = usePalette();
  const [name, setName] = useState("");
  const [servings, setServings] = useState(1);
  const [replace, setReplace] = useState(true);
  useEffect(() => {
    if (!visible) return;
    setName("");
    setServings(1);
    setReplace(true);
  }, [visible]);

  const totalG = entries.reduce((t, e) => t + e.grams, 0);
  const totalKcal = entries.reduce((t, e) => t + entryNutrients(e).kcal, 0);
  const first = entries[0];
  const sameMeal = first && entries.every((e) => e.mealSlotId === first.mealSlotId && e.date === first.date);
  const mealName = first ? (meals.find((m) => m.id === first.mealSlotId)?.name ?? "") : "";
  const where = sameMeal ? ` do ${mealName} de ${dayName(first.date)}` : "";
  const portion = servings === 1 ? "1 porção" : `${servings} porções`;

  return (
    <Sheet visible={visible} onClose={onClose} title="Agrupar como receita">
      <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: c.textMuted, fontSize: 13 }}>
          {entries.length} {entries.length === 1 ? "item" : "itens"}
          {where}
        </Text>
        <View style={{ backgroundColor: c.surfaceAlt, borderRadius: 12, padding: 10, gap: 6 }}>
          {entries.map((e) => (
            <View key={e._id} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={{ flex: 1, color: c.text, fontSize: 13 }} numberOfLines={1}>
                {e.snapshot.name}
                <Text style={{ color: c.textMuted }}> · {quantityLabel(e)}</Text>
              </Text>
              <Text style={{ color: c.text, fontSize: 13 }}>{fmt(entryNutrients(e).kcal, 0)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6 }}>
            <Text style={{ flex: 1, color: c.text, fontWeight: "700", fontSize: 13 }}>Total · {fmt(totalG, 0)} g</Text>
            <Text style={{ color: c.text, fontWeight: "700", fontSize: 13 }}>{fmt(totalKcal, 0)} kcal</Text>
          </View>
        </View>

        <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>Nome da receita</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          maxLength={120}
          placeholder="Ex.: Prato feito de frango"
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

        <Pressable
          onPress={() => setReplace((r) => !r)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: replace }}
          accessibilityLabel="Trocar os itens pela receita no Diário"
          style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}
        >
          <Checkbox on={replace} c={c} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 15 }}>Trocar os itens pela receita no Diário</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>
              {sameMeal ? `O ${mealName}` : "A refeição do primeiro item"} fica com 1 linha "{name.trim() || "receita"} · {portion}". Os valores não mudam.
            </Text>
          </View>
        </Pressable>

        <Button label="Criar receita" onPress={() => onConfirm({ name: name.trim(), servings, replace })} busy={busy} disabled={!name.trim() || entries.length === 0} />
        <Button label="Cancelar" kind="link" onPress={onClose} />
        <Text style={{ color: c.textSubtle, fontSize: 12, textAlign: "center" }}>Fica salva em Minhas Receitas.</Text>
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
