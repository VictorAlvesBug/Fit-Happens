import { useMemo, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import {
  goalsForDate,
  remaining,
  scaleNutrients,
  sumNutrients,
  type GoalsConfig,
  type MealSlot,
  type Nutrients,
} from "@fit-happens/shared";
import { usePalette, type Palette } from "@/theme";

/**
 * Esqueleto da tela principal (Diário).
 * - Arrastar para os lados troca o dia.
 * - Resumo mostra calorias e macros restantes/excedidos no dia.
 * - Cada refeição mostra o próprio saldo.
 * Os dados abaixo são de exemplo até a API de lançamentos existir (etapa 2).
 */

const DAYS_BEFORE = 365;
const DAYS_AFTER = 30;

const GOALS: GoalsConfig = { daily: { kcal: 2104, carbs: 280, fat: 56, protein: 120 } };

const MEALS: MealSlot[] = [
  { id: "cafe", name: "Café da manhã", order: 0 },
  { id: "almoco", name: "Almoço", order: 1, goals: { kcal: 700 } },
  { id: "lanche", name: "Lanche", order: 2 },
  { id: "jantar", name: "Jantar", order: 3, goals: { kcal: 650, carbs: 92, fat: 18, protein: 30 } },
];

const ARROZ: Nutrients = { kcal: 128, carbsTotal: 28.1, fiber: 1.6, fat: 0.2, protein: 2.5 };
const FEIJAO: Nutrients = { kcal: 76, carbsTotal: 13.6, fiber: 8.5, fat: 0.5, protein: 4.8 };
const SAMPLE_ENTRIES: Record<string, Nutrients[]> = {
  almoco: [scaleNutrients(ARROZ, 150), scaleNutrients(FEIJAO, 120)],
};

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function buildDays(): string[] {
  const today = new Date();
  return Array.from({ length: DAYS_BEFORE + DAYS_AFTER + 1 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i - DAYS_BEFORE);
    return toISODate(d);
  });
}

const fmtDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" });

export default function DiaryScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { width } = useWindowDimensions();
  const days = useMemo(buildDays, []);
  const [index, setIndex] = useState(DAYS_BEFORE);
  const listRef = useRef<FlatList<string>>(null);

  return (
    <FlatList
      ref={listRef}
      data={days}
      horizontal
      pagingEnabled
      initialScrollIndex={DAYS_BEFORE}
      getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      showsHorizontalScrollIndicator={false}
      keyExtractor={(d) => d}
      onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
      renderItem={({ item: date }) => <DayPage date={date} width={width} s={s} c={c} isCurrent={date === days[index]} />}
    />
  );
}

function DayPage({ date, width, s, c }: { date: string; width: number; s: ReturnType<typeof styles>; c: Palette; isCurrent: boolean }) {
  const isToday = date === toISODate(new Date());
  const entriesByMeal = isToday ? SAMPLE_ENTRIES : {};
  const dayTotal = sumNutrients(Object.values(entriesByMeal).flat());
  const left = remaining(goalsForDate(GOALS, date), dayTotal, "total");

  return (
    <View style={[s.page, { width }]}>
      <Text style={s.date}>{isToday ? "Hoje" : fmtDay(date)}</Text>

      {/* Tocar no resumo abrirá a tela de metas (atalho direto, sem menus). */}
      <Pressable style={s.summary}>
        <Balance label="kcal" value={left.kcal} c={c} s={s} />
        <Balance label="Carb" value={left.carbs} color={c.carbs} c={c} s={s} />
        <Balance label="Gord" value={left.fat} color={c.fat} c={c} s={s} />
        <Balance label="Prot" value={left.protein} color={c.protein} c={c} s={s} />
      </Pressable>

      {MEALS.map((meal) => {
        const total = sumNutrients(entriesByMeal[meal.id] ?? []);
        const mealLeft = meal.goals ? remaining(meal.goals, total, "total") : null;
        return (
          // Tocar no cabeçalho abrirá a edição do nome e da meta da refeição.
          <Pressable key={meal.id} style={s.meal}>
            <View style={s.mealHeader}>
              <Text style={s.mealName}>{meal.name}</Text>
              <Text style={s.mealKcal}>{Math.round(total.kcal)} kcal</Text>
            </View>
            {mealLeft?.kcal != null && (
              <Text style={[s.mealLeft, { color: mealLeft.kcal >= 0 ? c.positive : c.negative }]}>
                {mealLeft.kcal >= 0 ? `Restam ${mealLeft.kcal} kcal` : `Excedeu ${-mealLeft.kcal} kcal`}
              </Text>
            )}
            <Text style={s.add}>+ Adicionar alimento</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Balance({ label, value, color, c, s }: { label: string; value?: number; color?: string; c: Palette; s: ReturnType<typeof styles> }) {
  const v = value ?? 0;
  return (
    <View style={s.balance}>
      <Text style={[s.balanceValue, { color: v < 0 ? c.negative : (color ?? c.text) }]}>{v}</Text>
      <Text style={s.balanceLabel}>{v < 0 ? `${label} excedido` : `${label} restante`}</Text>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    page: { padding: 16, gap: 12 },
    date: { color: c.text, fontSize: 18, fontWeight: "600", textAlign: "center" },
    summary: { flexDirection: "row", justifyContent: "space-between", backgroundColor: c.surface, borderRadius: 16, padding: 16 },
    balance: { alignItems: "center", flex: 1 },
    balanceValue: { fontSize: 20, fontWeight: "700" },
    balanceLabel: { color: c.textMuted, fontSize: 11, marginTop: 2, textAlign: "center" },
    meal: { backgroundColor: c.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: c.border },
    mealHeader: { flexDirection: "row", justifyContent: "space-between" },
    mealName: { color: c.text, fontSize: 16, fontWeight: "600" },
    mealKcal: { color: c.textMuted },
    mealLeft: { marginTop: 4, fontSize: 13 },
    add: { color: c.primary, marginTop: 10, fontWeight: "600" },
  });
