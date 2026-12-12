import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  NUTRIENT_INFO,
  REPORT_NUTRIENTS,
  SUB_NUTRIENTS,
  goalsAt,
  goalsForDate,
  nutrientGoal,
  totalNutrients,
  type MacroGoals,
  type ReportNutrient,
} from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { useDiary } from "@/diary";
import { brDate, dayName, todayISO } from "@/format";
import { fmtNutrient } from "@/nutrients";
import { usePalette, type Palette } from "@/theme";
import { Chip, Icon, Segmented } from "@/ui";

/**
 * Nutrientes do dia (aberto pelo resumo do Diário): os 15 nutrientes
 * consumidos, com a meta quando houver. "*" = parcial: algum item não informa
 * o nutriente (ex.: lançamentos antigos ou embalagens), então o total pode ser maior.
 */
const MEAL_GOAL_KEYS: Partial<Record<ReportNutrient, keyof MacroGoals>> = {
  kcal: "kcal",
  carbsTotal: "carbs",
  fat: "fat",
  protein: "protein",
};

export default function NutrientesScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const params = useLocalSearchParams<{ date?: string }>();
  const date = params.date ?? todayISO();
  const settings = useAuth().user!.settings;
  const { entriesByDate, errorByDate, load } = useDiary();
  const meals = useMemo(() => [...settings.mealSlots].sort((a, b) => a.order - b.order), [settings.mealSlots]);
  const [mode, setMode] = useState<"day" | "meal">("day");
  const [meal, setMeal] = useState(meals[0]?.id ?? "");

  useEffect(() => {
    void load(date);
  }, [date, load]);

  const entries = entriesByDate[date];
  const visible = (entries ?? []).filter((e) => mode === "day" || e.mealSlotId === meal);
  const totals = totalNutrients(visible.map((e) => ({ grams: e.grams, per100g: e.snapshot.per100g })));
  const dayGoals = goalsForDate(goalsAt(settings, date).goals, date);
  const mealGoals = goalsAt(settings, date).mealGoals[meal];
  /** Dia: metas do usuário e referências. Refeição: só as metas de macro dela, se tiver. */
  const goalFor = (key: ReportNutrient) => {
    if (mode === "day") return nutrientGoal(key, dayGoals);
    const goalKey = MEAL_GOAL_KEYS[key];
    const g = goalKey ? mealGoals?.[goalKey] : undefined;
    return g != null ? { goal: g, kind: "macro" as const } : null;
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Voltar" style={s.back}>
          <Icon name="chevronLeft" size={24} color={c.textMuted} />
        </Pressable>
        <View>
          <Text style={s.title} accessibilityRole="header">
            Nutrientes
          </Text>
          <Text style={s.sub}>
            {dayName(date) === brDate(date) ? brDate(date) : `${dayName(date)} · ${brDate(date)}`}
          </Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: 16, gap: 8, paddingBottom: 8 }}>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: "day", label: "Dia inteiro" },
            { value: "meal", label: "Por refeição" },
          ]}
        />
        {mode === "meal" && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {meals.map((m) => (
              <Chip key={m.id} label={m.name} selected={m.id === meal} onPress={() => setMeal(m.id)} />
            ))}
          </View>
        )}
      </View>

      {!entries ? (
        errorByDate[date] ? (
          <Pressable onPress={() => load(date, true)} style={{ padding: 16 }}>
            <Text style={{ color: c.negative, textAlign: "center" }}>{errorByDate[date]}</Text>
            <Text style={{ color: c.primary, textAlign: "center", fontWeight: "600" }}>Tentar de novo</Text>
          </Pressable>
        ) : (
          <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />
        )
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
          <View style={[s.row, { borderBottomColor: c.border }]}>
            <Text style={[s.head, { flex: 1 }]}>Nutriente</Text>
            <Text style={[s.head, s.col]}>Consumido</Text>
            <Text style={[s.head, s.col]}>Meta</Text>
          </View>
          {REPORT_NUTRIENTS.map((key) => {
            const info = NUTRIENT_INFO[key];
            const value = totals.values[key];
            const partial = totals.partial.includes(key) && value != null;
            const goal = goalFor(key);
            const pct = goal && goal.goal > 0 && value != null ? value / goal.goal : 0;
            const over = pct > 1 && goal?.kind !== "min";
            const valueText = fmtNutrient(key, value);
            const sub = SUB_NUTRIENTS.includes(key);
            return (
              <View
                key={key}
                style={[s.item, sub && { paddingLeft: 16 }]}
                accessible
                accessibilityLabel={`${info.name}: ${valueText}${partial ? ", parcial" : ""}${goal ? `, meta ${fmtNutrient(key, goal.goal)}` : ""}`}
              >
                <View style={{ flexDirection: "row" }}>
                  <Text style={{ flex: 1, fontSize: sub ? 13 : 14, color: sub ? c.textMuted : c.text }}>
                    {info.name}
                    {partial ? " *" : ""}
                  </Text>
                  <Text style={[s.col, { fontSize: 14, fontWeight: "600", color: over ? c.negative : c.text }]}>{valueText}</Text>
                  <Text style={[s.col, { fontSize: 14, color: c.textMuted }]}>{goal ? fmtNutrient(key, goal.goal) : "—"}</Text>
                </View>
                <View style={{ height: 4, backgroundColor: c.surfaceAlt, borderRadius: 2 }}>
                  {goal && pct > 0 && (
                    <View style={{ width: `${Math.min(100, pct * 100)}%`, height: 4, borderRadius: 2, backgroundColor: over ? c.negative : c.textMuted }} />
                  )}
                </View>
              </View>
            );
          })}
          <View style={{ paddingVertical: 12, gap: 6 }}>
            {[
              `* Parcial: algum item ${mode === "day" ? "do dia" : "da refeição"} não informa esse valor (comum em embalagens, que costumam trazer só o obrigatório, e em lançamentos antigos), então o total pode ser maior.`,
              "— : nenhum item informa o valor.",
              "Metas de referência gerais para adultos; as de calorias e macros são as suas metas.",
            ].map((t) => (
              <View key={t} style={{ flexDirection: "row", gap: 6 }}>
                <Text style={s.note}>•</Text>
                <Text style={[s.note, { flex: 1 }]}>{t}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8 },
    back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    title: { fontSize: 17, fontWeight: "700", color: c.text },
    sub: { fontSize: 12, color: c.textMuted },
    row: { flexDirection: "row", paddingVertical: 8, borderBottomWidth: 1 },
    head: { fontSize: 11, color: c.textMuted },
    col: { width: 84, textAlign: "right" },
    item: { gap: 5, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.surfaceAlt },
    note: { fontSize: 12, lineHeight: 18, color: c.textMuted },
  });
