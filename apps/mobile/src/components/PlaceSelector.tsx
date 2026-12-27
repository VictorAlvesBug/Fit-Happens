import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useAuth } from "@/auth";
import { dayName } from "@/format";
import { usePalette } from "@/theme";
import { Chip, Sheet } from "@/ui";
import { CalendarSheet } from "./DiarySheets";

/**
 * Refeição e dia numa linha só, metade para cada um, com "de" no meio ("Almoço ▾" de "Hoje ▾"): escolhe onde
 * lançar. Abre o painel de refeições ou o calendário. Fica no topo dos painéis, logo depois
 * do cabeçalho do item. `compact` é aceito por compatibilidade e tem o mesmo desenho.
 */
export function PlaceSelector({
  date,
  meal,
  onChangeDate,
  onChangeMeal,
  compact: _compact,
}: {
  date: string;
  meal: string;
  onChangeDate: (iso: string) => void;
  onChangeMeal: (mealId: string) => void;
  compact?: boolean;
}) {
  const c = usePalette();
  const { user } = useAuth();
  const [sheet, setSheet] = useState<"meal" | "day" | null>(null);
  const meals = [...(user?.settings.mealSlots ?? [])].sort((a, b) => a.order - b.order);
  const mealName = meals.find((m) => m.id === meal)?.name ?? "Refeição";

  const button = (label: string, onPress: () => void, hint: string) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} ▾`}
      accessibilityHint={hint}
      style={({ pressed }) => ({
        minHeight: 44,
        flex: 1,
        minWidth: 0,
        paddingHorizontal: 16,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: c.borderStrong,
        backgroundColor: c.surface,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={{ color: c.text, fontSize: 15, flexShrink: 1 }} numberOfLines={1}>
        {label}
      </Text>
      <Text style={{ color: c.textMuted, fontSize: 12 }}>▾</Text>
    </Pressable>
  );

  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "stretch", width: "100%" }}>
        {button(mealName, () => setSheet("meal"), "Escolher a refeição")}
        <Text style={{ color: c.textMuted, fontSize: 14 }}>de</Text>
        {button(dayName(date), () => setSheet("day"), "Escolher o dia")}
      </View>

      <Sheet visible={sheet === "meal"} onClose={() => setSheet(null)} title="Refeição">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {meals.map((m) => (
            <Chip
              key={m.id}
              label={m.name}
              selected={m.id === meal}
              onPress={() => {
                onChangeMeal(m.id);
                setSheet(null);
              }}
            />
          ))}
        </View>
      </Sheet>

      <CalendarSheet
        visible={sheet === "day"}
        value={date}
        confirmLabel="Usar este dia"
        onClose={() => setSheet(null)}
        onPick={(d) => {
          onChangeDate(d);
          setSheet(null);
        }}
      />
    </>
  );
}
