import { useMemo, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { goalsForDate, remaining, sumNutrients, type Nutrients, type UserSettings } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { usePalette, type Palette } from "@/theme";

/**
 * Esqueleto da tela principal (Diário).
 * - Arrastar para os lados troca o dia.
 * - Resumo mostra calorias e macros restantes/excedidos no dia.
 * - Cada refeição mostra o próprio saldo.
 * Refeições e metas vêm das configurações do usuário; os lançamentos chegam na etapa 2.
 */

const DAYS_BEFORE = 365;
const DAYS_AFTER = 30;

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
  const settings = useAuth().user!.settings;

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
      extraData={settings}
      renderItem={({ item: date }) => (
        <DayPage date={date} width={width} s={s} c={c} settings={settings} isCurrent={date === days[index]} />
      )}
    />
  );
}

function DayPage({
  date,
  width,
  s,
  c,
  settings,
}: {
  date: string;
  width: number;
  s: ReturnType<typeof styles>;
  c: Palette;
  settings: UserSettings;
  isCurrent: boolean;
}) {
  const isToday = date === toISODate(new Date());
  // Lançamentos chegam na etapa 2.
  const entriesByMeal: Record<string, Nutrients[]> = {};
  const dayTotal = sumNutrients(Object.values(entriesByMeal).flat());
  const left = remaining(goalsForDate(settings.goals, date), dayTotal, settings.carbDisplay);
  const meals = [...settings.mealSlots].sort((a, b) => a.order - b.order);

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

      {meals.map((meal) => {
        const total = sumNutrients(entriesByMeal[meal.id] ?? []);
        const mealLeft = meal.goals ? remaining(meal.goals, total, settings.carbDisplay) : null;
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
