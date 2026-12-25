import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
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
import { addDays, brDate, dayName, todayISO } from "@/format";
import { CalendarSheet } from "@/components/DiarySheets";
import { fmtNutrient } from "@/nutrients";
import { usePalette, type Palette } from "@/theme";
import { Chip, Icon, Segmented, Sheet } from "@/ui";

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
  // O dia começa no que veio do Diário, mas dá para trocar aqui: campo de data no topo e deslizar para os lados.
  const [date, setDate] = useState(params.date ?? todayISO());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const settings = useAuth().user!.settings;
  const { entriesByDate, errorByDate, load } = useDiary();
  const meals = useMemo(() => [...settings.mealSlots].sort((a, b) => a.order - b.order), [settings.mealSlots]);
  const [mode, setMode] = useState<"day" | "meal">("day");
  const [meal, setMeal] = useState(meals[0]?.id ?? "");

  useEffect(() => {
    void load(date);
  }, [date, load]);

  // Toque numa linha: o que mais contribuiu com aquele nutriente (receitas lançadas entram pelos ingredientes).
  const [contribKey, setContribKey] = useState<ReportNutrient | null>(null);
  const dateRef = useRef(date);
  dateRef.current = date;
  // Troca de dia com animação: o conteúdo sai para o lado do gesto e o do novo dia entra pelo lado oposto.
  const slideX = useRef(new Animated.Value(0)).current;
  const slideOpacity = useRef(new Animated.Value(1)).current;
  const sliding = useRef(false);
  const goDay = (delta: 1 | -1) => {
    if (sliding.current) return;
    sliding.current = true;
    Animated.parallel([
      Animated.timing(slideX, { toValue: -delta * 70, duration: 110, useNativeDriver: true }),
      Animated.timing(slideOpacity, { toValue: 0, duration: 110, useNativeDriver: true }),
    ]).start(() => {
      setDate(addDays(dateRef.current, delta));
      slideX.setValue(delta * 70);
      Animated.parallel([
        Animated.timing(slideX, { toValue: 0, duration: 170, useNativeDriver: true }),
        Animated.timing(slideOpacity, { toValue: 1, duration: 170, useNativeDriver: true }),
      ]).start(() => {
        sliding.current = false;
      });
    });
  };
  const goDayRef = useRef(goDay);
  goDayRef.current = goDay;
  const swipe = useMemo(
    () =>
      PanResponder.create({
        // Pelo ângulo: até 45° da horizontal conta como deslizar para o lado (antes só valia perto de 30°, e a rolagem vertical ganhava quase sempre).
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy),
        onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.15,
        onPanResponderRelease: (_e, g) => {
          // Trocar de dia: arrasto longo o bastante, ou um gesto rápido (flick), sempre mais horizontal que vertical.
          const horizontal = Math.abs(g.dx) > Math.abs(g.dy);
          const far = Math.abs(g.dx) >= 56;
          const flick = Math.abs(g.dx) >= 32 && Math.abs(g.vx) > 0.4;
          if (!horizontal || !(far || flick)) return;
          goDayRef.current(g.dx < 0 ? 1 : -1);
        },
      }),
    [],
  );
  const entries = entriesByDate[date];
  const visible = (entries ?? []).filter((e) => mode === "day" || e.mealSlotId === meal);
  const totals = totalNutrients(visible.map((e) => ({ grams: e.grams, per100g: e.snapshot.per100g })));
  const dayGoals = goalsForDate(goalsAt(settings, date).goals, date);
  const mealGoals = goalsAt(settings, date).mealGoals[meal];
  const contributors = useMemo(() => {
    if (!contribKey) return [];
    const byName = new Map<string, number>();
    const add = (name: string, per100g: Record<string, unknown>, grams: number) => {
      const v = per100g[contribKey];
      if (typeof v !== "number" || !(grams > 0)) return;
      byName.set(name, (byName.get(name) ?? 0) + (v * grams) / 100);
    };
    for (const e of visible) {
      const rec = e.type === "recipe" ? e.snapshot.recipe : undefined;
      if (rec && rec.totalWeightG > 0) {
        const share = e.grams / rec.totalWeightG;
        for (const i of rec.ingredients) add(i.name, i.per100g as unknown as Record<string, unknown>, i.grams * share);
      } else {
        add(e.snapshot.name, e.snapshot.per100g as unknown as Record<string, unknown>, e.grams);
      }
    }
    const total = [...byName.values()].reduce((t, v) => t + v, 0);
    return [...byName]
      .map(([name, value]) => ({ name, value, share: total > 0 ? value / total : 0 }))
      .filter((x) => x.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 15);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contribKey, entries, mode, meal]);
  /** Dia: metas do usuário e referências. Refeição: só as metas de macro dela, se tiver. */
  const goalFor = (key: ReportNutrient) => {
    if (mode === "day") return nutrientGoal(key, dayGoals);
    const goalKey = MEAL_GOAL_KEYS[key];
    const g = goalKey ? mealGoals?.[goalKey] : undefined;
    return g != null ? { goal: g, kind: "macro" as const } : null;
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.surface }} {...swipe.panHandlers}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Voltar" style={s.back}>
          <Icon name="chevronLeft" size={24} color={c.textMuted} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.title} accessibilityRole="header">
            Nutrientes
          </Text>
        </View>
        <Pressable onPress={() => setCalendarOpen(true)} accessibilityRole="button" accessibilityLabel="Escolher dia" style={s.dateBtn}>
          <Text style={s.dateText}>{dayName(date) === brDate(date) ? brDate(date) : `${dayName(date)} · ${brDate(date)}`} ▾</Text>
        </Pressable>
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

      <Animated.View style={{ flex: 1, opacity: slideOpacity, transform: [{ translateX: slideX }] }}>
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
              <Pressable
                key={key}
                onPress={() => setContribKey(key)}
                style={[s.item, sub && { paddingLeft: 16 }]}
                accessibilityRole="button"
                accessibilityLabel={`${info.name}: ${valueText}${partial ? ", parcial" : ""}${goal ? `, meta ${fmtNutrient(key, goal.goal)}` : ""}. Toque para ver o que mais contribuiu`}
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
              </Pressable>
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
      </Animated.View>
      <CalendarSheet visible={calendarOpen} value={date} onClose={() => setCalendarOpen(false)} onPick={(d) => { setDate(d); setCalendarOpen(false); }} />
      <Sheet visible={contribKey != null} onClose={() => setContribKey(null)} title={contribKey ? `O que mais contribuiu: ${NUTRIENT_INFO[contribKey].name}` : undefined}>
        <View style={{ gap: 8 }}>
          <Text style={s.note}>{mode === "day" ? "Dia inteiro" : (meals.find((m) => m.id === meal)?.name ?? "")} · inclui os ingredientes das receitas lançadas</Text>
          {contributors.length === 0 && <Text style={s.note}>Nenhum lançamento informa este nutriente.</Text>}
          <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 6 }}>
            {contributors.map((it) => (
              <View key={it.name} style={{ flexDirection: "row", gap: 8, alignItems: "baseline" }}>
                <Text style={{ color: c.textMuted, fontSize: 14 }}>•</Text>
                <Text style={{ flex: 1, color: c.text, fontSize: 14 }} numberOfLines={2}>
                  {it.name}
                </Text>
                <Text style={{ color: c.text, fontSize: 14, fontWeight: "600" }}>{contribKey ? fmtNutrient(contribKey, it.value) : ""}</Text>
                <Text style={{ width: 44, textAlign: "right", color: c.textMuted, fontSize: 13 }}>{Math.round(it.share * 100)}%</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8 },
    back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    title: { fontSize: 17, fontWeight: "700", color: c.text },
    sub: { fontSize: 12, color: c.textMuted },
    dateBtn: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.surfaceAlt, justifyContent: "center" },
    dateText: { fontSize: 14, fontWeight: "600", color: c.text },
    row: { flexDirection: "row", paddingVertical: 8, borderBottomWidth: 1 },
    head: { fontSize: 11, color: c.textMuted },
    col: { width: 84, textAlign: "right" },
    item: { gap: 5, paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: c.surfaceAlt },
    note: { fontSize: 12, lineHeight: 18, color: c.textMuted },
  });
