import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useAuth } from "@/auth";
import { dayName } from "@/format";
import { usePalette } from "@/theme";
import { Chip, Sheet } from "@/ui";
import { CalendarSheet } from "./DiarySheets";

/**
 * "[Refeição ▾] de [Dia ▾]": escolhe onde lançar. Abre o painel de refeições
 * ou o calendário. `compact` é a versão do topo da busca; a outra ocupa a
 * largura toda (Quantidade, Adição rápida).
 */
export function PlaceSelector({
  date,
  meal,
  onChangeDate,
  onChangeMeal,
  compact,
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
      accessibilityHint={hint}
      style={({ pressed }) => ({
        minHeight: compact ? 36 : 44,
        flex: compact ? undefined : 1,
        minWidth: 0,
        paddingHorizontal: 10,
        borderRadius: compact ? 10 : 12,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: c.surface,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={{ color: c.text, fontSize: 14, fontWeight: compact ? "600" : "400" }} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <>
      <View style={[{ flexDirection: "row", alignItems: "center", gap: compact ? 6 : 8, flexShrink: 1 }, !compact && { alignSelf: "stretch", width: "100%" }]}>
        {button(`${mealName} ▾`, () => setSheet("meal"), "Escolher a refeição")}
        <Text style={{ color: compact ? c.text : c.textMuted, fontSize: compact ? 15 : 14, fontWeight: compact ? "700" : "400" }}>de</Text>
        {button(`${dayName(date)} ▾`, () => setSheet("day"), "Escolher o dia")}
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
