import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { goalsForDate, remaining, sumNutrients, type DiaryEntry, type UserSettings } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { useDiary } from "@/diary";
import { addDays, dayLabel, entryNutrients, fmt, quantityLabel, todayISO } from "@/format";
import { usePalette, type Palette } from "@/theme";

/**
 * Diário:
 * - arrastar para os lados troca o dia;
 * - o resumo mostra calorias e macros restantes/excedidos no dia;
 * - cada refeição lista seus itens e mostra o próprio saldo;
 * - tocar num item abre editar/mover/copiar/excluir.
 */

const DAYS_BEFORE = 365;
const DAYS_AFTER = 30;

function buildDays(): string[] {
  const today = todayISO();
  return Array.from({ length: DAYS_BEFORE + DAYS_AFTER + 1 }, (_, i) => addDays(today, i - DAYS_BEFORE));
}

export default function DiaryScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { width } = useWindowDimensions();
  const days = useMemo(buildDays, []);
  const [index, setIndex] = useState(DAYS_BEFORE);
  const listRef = useRef<FlatList<string>>(null);
  const settings = useAuth().user!.settings;
  const { entriesByDate, errorByDate, load } = useDiary();

  // Carrega o dia visível e os vizinhos (para o arrastar já mostrar os dados).
  useEffect(() => {
    for (const offset of [0, -1, 1]) {
      const date = days[index + offset];
      if (date) void load(date);
    }
  }, [index, days, load]);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
    <FlatList
      ref={listRef}
      data={days}
      horizontal
      pagingEnabled
      initialScrollIndex={DAYS_BEFORE}
      getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      showsHorizontalScrollIndicator={false}
      keyExtractor={(d) => d}
      windowSize={3}
      onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
      extraData={[settings, entriesByDate, errorByDate]}
      renderItem={({ item: date }) => (
        <DayPage
          date={date}
          width={width}
          s={s}
          c={c}
          settings={settings}
          entries={entriesByDate[date]}
          error={errorByDate[date]}
          onRetry={() => load(date, true)}
        />
      )}
    />
    </SafeAreaView>
  );
}

function DayPage({
  date,
  width,
  s,
  c,
  settings,
  entries,
  error,
  onRetry,
}: {
  date: string;
  width: number;
  s: ReturnType<typeof styles>;
  c: Palette;
  settings: UserSettings;
  entries: DiaryEntry[] | undefined;
  error: string | undefined;
  onRetry: () => void;
}) {
  const list = entries ?? [];
  const dayTotal = sumNutrients(list.map(entryNutrients));
  const left = remaining(goalsForDate(settings.goals, date), dayTotal, settings.carbDisplay);
  const meals = [...settings.mealSlots].sort((a, b) => a.order - b.order);

  return (
    <ScrollView style={{ width }} contentContainerStyle={s.page}>
      <Text style={s.date}>{dayLabel(date)}</Text>

      {/* Tocar no resumo abrirá a tela de metas (etapa 5). */}
      <View style={s.summary}>
        <Balance label="kcal" value={left.kcal} c={c} s={s} />
        <Balance label="Carb" value={left.carbs} color={c.carbs} c={c} s={s} />
        <Balance label="Gord" value={left.fat} color={c.fat} c={c} s={s} />
        <Balance label="Prot" value={left.protein} color={c.protein} c={c} s={s} />
      </View>

      {error && !entries && (
        <Pressable onPress={onRetry} style={s.errorBox}>
          <Text style={s.errorText}>{error}</Text>
          <Text style={s.retry}>Tentar de novo</Text>
        </Pressable>
      )}
      {!entries && !error && <ActivityIndicator color={c.primary} />}

      {meals.map((meal) => {
        const items = list.filter((e) => e.mealSlotId === meal.id);
        const total = sumNutrients(items.map(entryNutrients));
        const mealLeft = meal.goals ? remaining(meal.goals, total, settings.carbDisplay) : null;
        return (
          <View key={meal.id} style={s.meal}>
            {/* Tocar no cabeçalho abrirá nome e meta da refeição (etapa 5). */}
            <View style={s.mealHeader}>
              <Text style={s.mealName}>{meal.name}</Text>
              <Text style={s.mealKcal}>{fmt(total.kcal, 0)} kcal</Text>
            </View>
            {mealLeft?.kcal != null && (
              <Text style={[s.mealLeft, { color: mealLeft.kcal >= 0 ? c.positive : c.negative }]}>
                {mealLeft.kcal >= 0 ? `Restam ${fmt(mealLeft.kcal, 0)} kcal` : `Excedeu ${fmt(-mealLeft.kcal, 0)} kcal`}
              </Text>
            )}
            {items.map((e) => (
              <Pressable
                key={e._id}
                style={({ pressed }) => [s.item, pressed && { opacity: 0.6 }]}
                onPress={() => router.push({ pathname: "/entry/[id]", params: { id: e._id } })}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.itemName} numberOfLines={2}>
                    {e.snapshot.name}
                  </Text>
                  <Text style={s.itemQty}>{quantityLabel(e)}</Text>
                </View>
                <Text style={s.itemKcal}>{fmt(entryNutrients(e).kcal, 0)} kcal</Text>
              </Pressable>
            ))}
            <Pressable
              hitSlop={8}
              onPress={() => router.push({ pathname: "/add", params: { date, meal: meal.id } })}
              accessibilityRole="button"
            >
              <Text style={s.add}>+ Adicionar alimento</Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

function Balance({ label, value, color, c, s }: { label: string; value?: number; color?: string; c: Palette; s: ReturnType<typeof styles> }) {
  const v = value ?? 0;
  return (
    <View style={s.balance}>
      <Text style={[s.balanceValue, { color: v < 0 ? c.negative : (color ?? c.text) }]}>{fmt(Math.abs(v), 0)}</Text>
      <Text style={s.balanceLabel}>{v < 0 ? `${label} excedido` : `${label} restante`}</Text>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    page: { padding: 16, gap: 12, paddingBottom: 48 },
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
    item: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
    itemName: { color: c.text, fontSize: 14 },
    itemQty: { color: c.textMuted, fontSize: 12, marginTop: 2 },
    itemKcal: { color: c.text, fontWeight: "600" },
    add: { color: c.primary, marginTop: 10, fontWeight: "600" },
    errorBox: { backgroundColor: c.surface, borderRadius: 12, padding: 12, alignItems: "center", gap: 4 },
    errorText: { color: c.negative, textAlign: "center" },
    retry: { color: c.primary, fontWeight: "600" },
  });
