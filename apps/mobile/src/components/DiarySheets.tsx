import { useEffect, useMemo, useRef, useState } from "react";
import { MarkdownInput } from "./Markdown";
import { confirmDiscard } from "@/useDiscardGuard";
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { useOnBackground } from "@/useOnBackground";
import { goalsAt, goalsForDate, sumNutrients, type DiaryEntry, type MealSlot } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { useDiary } from "@/diary";
import { MACRO_COLORS } from "@/components/MacroRing";
import { maskDateInput, parseBrDate } from "@/dateInput";
import { addDays, brDate, dayName, entryNutrients, fmt, todayISO } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { Button, Chip, Icon, Segmented, Sheet } from "@/ui";

/**
 * Painéis do Diário: escolher dia, mover/copiar, copiar refeições,
 * nota do dia e confirmar exclusão de vários itens.
 */

const WEEK = ["D", "S", "T", "Q", "Q", "S", "S"];
const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const pad = (n: number) => String(n).padStart(2, "0");

/** Atalhos Ontem/Hoje/Amanhã + grade do mês. Sem modal: é encaixado nos painéis. */
export function CalendarPicker({
  value,
  onChange,
  weekEndsOnValue,
  range,
}: {
  value: string;
  onChange: (iso: string) => void;
  weekEndsOnValue?: boolean;
  /** Faixa de dias pintada no calendário (os dois extremos em destaque, os dias do meio em tom suave). */
  range?: { from: string; to: string };
}) {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const today = todayISO();
  const [month, setMonth] = useState(value.slice(0, 7)); // "2026-12"
  useEffect(() => setMonth(value.slice(0, 7)), [value]);
  // "days" = grade do mês; "months" = 12 meses do ano (ano no topo); "years" = bloco de 12 anos.
  const [view, setView] = useState<"days" | "months" | "years">("days");
  const [yearBase, setYearBase] = useState(0);
  useEffect(() => setView("days"), [value]);

  const [y, m] = month.split("-").map(Number) as [number, number];
  const first = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [
    ...Array<null>(first).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${pad(i + 1)}`),
  ];
  // Sempre 6 semanas (42 células): a altura não muda entre meses de 5 e 6 semanas e os
  // botões de mês não sobem nem descem.
  while (cells.length < 42) cells.push(null);
  const shift = (delta: number) => {
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };

  // Deslizar de lado troca de mês (esquerda = próximo), com a grade acompanhando o dedo.
  const shiftRef = useRef(shift);
  shiftRef.current = shift;
  const slide = useRef(new Animated.Value(0)).current;
  const widthRef = useRef(320);
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_, g) => slide.setValue(g.dx),
        onPanResponderRelease: (_, g) => {
          const dir = g.dx < -50 ? 1 : g.dx > 50 ? -1 : 0;
          if (!dir) {
            Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
            return;
          }
          const w = widthRef.current;
          // sai para o lado do gesto, troca o mês e o novo entra pelo lado oposto
          Animated.timing(slide, { toValue: -dir * w, duration: 140, useNativeDriver: true }).start(() => {
            shiftRef.current(dir);
            slide.setValue(dir * w);
            Animated.timing(slide, { toValue: 0, duration: 160, useNativeDriver: true }).start();
          });
        },
        onPanResponderTerminate: () => Animated.spring(slide, { toValue: 0, useNativeDriver: true }).start(),
      }),
    [slide],
  );
  const weekFrom = weekEndsOnValue ? addDays(value, -6) : null;

  return (
    <View style={{ gap: 10 }}>
      {view === "days" && <View style={s.chips}>
        {[
          { label: "Ontem", iso: addDays(today, -1) },
          { label: "Hoje", iso: today },
          { label: "Amanhã", iso: addDays(today, 1) },
        ].map((o) => (
          <Chip key={o.label} label={o.label} selected={value === o.iso} onPress={() => onChange(o.iso)} />
        ))}
      </View>}
      {view === "days" && (
        <View style={s.monthRow}>
          <Pressable onPress={() => shift(-1)} hitSlop={10} accessibilityLabel="Mês anterior" style={s.monthBtn}>
            <Icon name="chevronLeft" size={20} color={c.text} />
          </Pressable>
          <Pressable onPress={() => setView("months")} hitSlop={8} accessibilityLabel="Escolher mês e ano" style={s.monthTitle}>
            <Text style={s.monthLabel}>
              {MONTHS[m - 1]} de {y}
            </Text>
            <Icon name="chevronDown" size={16} color={c.textMuted} />
          </Pressable>
          <Pressable onPress={() => shift(1)} hitSlop={10} accessibilityLabel="Próximo mês" style={s.monthBtn}>
            <Icon name="chevronRight" size={20} color={c.text} />
          </Pressable>
        </View>
      )}
      {view === "months" && (
        <View style={{ gap: 10 }}>
          <View style={s.monthRow}>
            <Pressable onPress={() => setMonth(`${y - 1}-${pad(m)}`)} hitSlop={10} accessibilityLabel="Ano anterior" style={s.monthBtn}>
              <Icon name="chevronLeft" size={20} color={c.text} />
            </Pressable>
            <Pressable onPress={() => { setYearBase(y - (((y % 12) + 12) % 12)); setView("years"); }} hitSlop={8} accessibilityLabel="Escolher ano" style={s.monthTitle}>
              <Text style={s.monthLabel}>{y}</Text>
              <Icon name="chevronDown" size={16} color={c.textMuted} />
            </Pressable>
            <Pressable onPress={() => setMonth(`${y + 1}-${pad(m)}`)} hitSlop={10} accessibilityLabel="Próximo ano" style={s.monthBtn}>
              <Icon name="chevronRight" size={20} color={c.text} />
            </Pressable>
          </View>
          <View style={s.pickGrid}>
            {MONTHS.map((name, i) => (
              <Pressable
                key={name}
                onPress={() => { setMonth(`${y}-${pad(i + 1)}`); setView("days"); }}
                accessibilityLabel={`${name} de ${y}`}
                style={[s.pickCell, i + 1 === m && s.daySelected, `${y}-${pad(i + 1)}` === today.slice(0, 7) && i + 1 !== m && s.dayToday]}
              >
                <Text style={[s.dayText, i + 1 === m && { color: c.onPrimary, fontWeight: "700" }]}>{name.slice(0, 3)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {view === "years" && (
        <View style={{ gap: 10 }}>
          <View style={s.monthRow}>
            <Pressable onPress={() => setYearBase(yearBase - 12)} hitSlop={10} accessibilityLabel="Anos anteriores" style={s.monthBtn}>
              <Icon name="chevronLeft" size={20} color={c.text} />
            </Pressable>
            <Text style={s.monthLabel}>
              {yearBase} – {yearBase + 11}
            </Text>
            <Pressable onPress={() => setYearBase(yearBase + 12)} hitSlop={10} accessibilityLabel="Próximos anos" style={s.monthBtn}>
              <Icon name="chevronRight" size={20} color={c.text} />
            </Pressable>
          </View>
          <View style={s.pickGrid}>
            {Array.from({ length: 12 }, (_, i) => yearBase + i).map((yr) => (
              <Pressable
                key={yr}
                onPress={() => { setMonth(`${yr}-${pad(m)}`); setView("months"); }}
                accessibilityLabel={String(yr)}
                style={[s.pickCell, yr === y && s.daySelected, yr === Number(today.slice(0, 4)) && yr !== y && s.dayToday]}
              >
                <Text style={[s.dayText, yr === y && { color: c.onPrimary, fontWeight: "700" }]}>{yr}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {view === "days" && <Animated.View style={[s.grid, { transform: [{ translateX: slide }], opacity: slide.interpolate({ inputRange: [-200, 0, 200], outputRange: [0.35, 1, 0.35], extrapolate: "clamp" }) }]} onLayout={(e) => (widthRef.current = e.nativeEvent.layout.width)} {...swipe.panHandlers}>
        {WEEK.map((w, i) => (
          <Text key={`w${i}`} style={s.weekday}>
            {w}
          </Text>
        ))}
        {cells.map((iso, i) => (
          <View key={iso ?? `e${i}`} style={s.cell}>
            {iso && (
              <Pressable
                onPress={() => onChange(iso)}
                accessibilityLabel={brDate(iso)}
                accessibilityState={{ selected: range ? iso >= range.from && iso <= range.to : iso === value }}
                style={[
                  s.day,
                  weekFrom && iso >= weekFrom && iso <= value && s.dayInWeek,
                  range && iso >= range.from && iso <= range.to && s.dayInWeek,
                  iso === today && s.dayToday,
                  (range ? iso === range.from || iso === range.to : iso === value) && s.daySelected,
                ]}
              >
                <Text style={[s.dayText, (range ? iso === range.from || iso === range.to : iso === value) && { color: c.onPrimary, fontWeight: "700" }]}>{Number(iso.slice(8))}</Text>
              </Pressable>
            )}
          </View>
        ))}
      </Animated.View>}
    </View>
  );
}

export function CalendarSheet({
  visible,
  value,
  onClose,
  onPick,
  title = "Escolher dia",
  confirmLabel = "Ir para o dia",
  weekEndsOnValue,
}: {
  visible: boolean;
  value: string;
  onClose: () => void;
  onPick: (iso: string) => void;
  title?: string;
  confirmLabel?: string;
  /** Marca os 7 dias que terminam no dia escolhido (tela de Progresso). */
  weekEndsOnValue?: boolean;
}) {
  const c = usePalette();
  const [picked, setPicked] = useState(value);
  const [typed, setTyped] = useState(brDate(value));
  useEffect(() => {
    if (visible) setPicked(value);
  }, [visible, value]);
  // clicar num dia do calendário atualiza o campo digitável
  useEffect(() => setTyped(brDate(picked)), [picked]);
  const validTyped = parseBrDate(typed) !== null;
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <CalendarPicker value={picked} onChange={setPicked} weekEndsOnValue={weekEndsOnValue} />
      {weekEndsOnValue && (
        <Text style={{ color: c.textMuted, marginTop: 8 }}>Semana: {brDate(addDays(picked, -6))} a {brDate(picked)}</Text>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginVertical: 8 }}>
        <Text style={{ color: c.textMuted }}>Selecionado:</Text>
        <TextInput
          value={typed}
          onChangeText={(t) => {
            const masked = maskDateInput(t);
            setTyped(masked);
            const iso = parseBrDate(masked);
            if (iso) setPicked(iso);
          }}
          onBlur={() => setTyped(brDate(picked))}
          keyboardType="number-pad"
          placeholder="DD/MM/AAAA"
          placeholderTextColor={c.textSubtle}
          maxLength={10}
          accessibilityLabel="Data selecionada"
          style={{ flex: 1, color: c.text, fontWeight: "700", borderWidth: 1, borderColor: validTyped ? c.border : c.negative, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}
        />
      </View>
      <Button label={confirmLabel} onPress={() => onPick(picked)} disabled={!validTyped} />
    </Sheet>
  );
}

export type DestinationMode = "move" | "copy";

/** Escolhe refeição e dia de destino para mover ou copiar itens. */
export function DestinationSheet({
  visible,
  mode: initialMode,
  count,
  meals,
  defaultDate,
  defaultMeal,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  mode: DestinationMode;
  count: number;
  meals: MealSlot[];
  defaultDate: string;
  defaultMeal: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (mode: DestinationMode, target: { date: string; mealSlotId: string }) => void;
}) {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const [mode, setMode] = useState(initialMode);
  const [meal, setMeal] = useState(defaultMeal);
  const [date, setDate] = useState(defaultDate);
  const [pickingDay, setPickingDay] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setMode(initialMode);
    setMeal(defaultMeal);
    setDate(defaultDate);
    setPickingDay(false);
  }, [visible, initialMode, defaultMeal, defaultDate]);

  const today = todayISO();
  const quick = [addDays(today, -1), today, addDays(today, 1)];
  const mealName = meals.find((m) => m.id === meal)?.name ?? "";
  const same = mode === "move" && meal === defaultMeal && date === defaultDate;
  const items = count === 1 ? "1 item" : `${count} itens`;

  return (
    <Sheet visible={visible} onClose={onClose} title={mode === "move" ? `Mover ${items} para…` : `Copiar ${items} para…`}>
      {pickingDay ? (
        <>
          <CalendarPicker value={date} onChange={setDate} />
          <Button label="Usar este dia" onPress={() => setPickingDay(false)} style={{ marginTop: 8 }} />
        </>
      ) : (
        <View style={{ gap: 12 }}>
          <Segmented
            options={[
              { value: "move", label: "Mover" },
              { value: "copy", label: "Copiar" },
            ]}
            value={mode}
            onChange={setMode}
          />
          <Text style={s.label}>Refeição</Text>
          <View style={s.chips}>
            {meals.map((m) => (
              <Chip key={m.id} label={m.name} selected={m.id === meal} onPress={() => setMeal(m.id)} />
            ))}
          </View>
          <Text style={s.label}>Dia</Text>
          <View style={s.chips}>
            {quick.map((d) => (
              <Chip key={d} label={dayName(d)} selected={d === date} onPress={() => setDate(d)} />
            ))}
            <Chip
              label={quick.includes(date) ? "Outro dia" : brDate(date)}
              selected={!quick.includes(date)}
              onPress={() => setPickingDay(true)}
            />
          </View>
          <Text style={s.hint}>
            {mode === "move" ? "Vai para" : "Uma cópia vai para"}{" "}
            <Text style={{ fontWeight: "700", color: c.text }}>
              {mealName} de {dayName(date)}
            </Text>
            {mode === "move" ? " e sai de onde está." : "; o original fica onde está."}
          </Text>
          <Button
            label={`${mode === "move" ? "Mover" : "Copiar"} ${items}`}
            onPress={() => onConfirm(mode, { date, mealSlotId: meal })}
            disabled={same}
            busy={busy}
          />
        </View>
      )}
    </Sheet>
  );
}

/** Copia refeições inteiras de outro dia para o dia aberto. */
export function CopyMealsSheet({
  visible,
  from,
  to,
  meals,
  entries,
  busy,
  onChangeFrom,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  from: string;
  to: string;
  meals: MealSlot[];
  /** Lançamentos do dia de origem (undefined = carregando). */
  entries: DiaryEntry[] | undefined;
  busy?: boolean;
  onChangeFrom: (iso: string) => void;
  onClose: () => void;
  onConfirm: (mealSlotIds: string[]) => void;
}) {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const [pickingDay, setPickingDay] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const withItems = meals
    .map((m) => {
      const list = (entries ?? []).filter((e) => e.mealSlotId === m.id);
      return { meal: m, count: list.length, kcal: list.reduce((t, e) => t + entryNutrients(e).kcal, 0) };
    })
    .filter((m) => m.count > 0);
  // Ao trocar a origem, marca todas as refeições que têm itens.
  const key = withItems.map((m) => m.meal.id).join(",");
  useEffect(() => {
    setChecked(new Set(key ? key.split(",") : []));
  }, [key, from]);
  useEffect(() => {
    if (visible) setPickingDay(false);
  }, [visible]);

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Sheet visible={visible} onClose={onClose} title={`Copiar de ${dayName(from)}`}>
      {pickingDay ? (
        <>
          <CalendarPicker value={from} onChange={onChangeFrom} />
          <Button label="Usar este dia" onPress={() => setPickingDay(false)} style={{ marginTop: 8 }} />
        </>
      ) : (
        <View style={{ gap: 10 }}>
          <Pressable onPress={() => setPickingDay(true)} accessibilityRole="button">
            <Text style={s.hint}>
              Origem: <Text style={{ color: c.primary, fontWeight: "600" }}>{brDate(from)} ▾</Text> · destino: {dayName(to)}
            </Text>
          </Pressable>
          {entries === undefined && <Text style={s.hint}>Carregando…</Text>}
          {entries && withItems.length === 0 && <Text style={s.hint}>Nada lançado em {dayName(from)}.</Text>}
          {withItems.map(({ meal, count, kcal }) => {
            const on = checked.has(meal.id);
            return (
              <Pressable
                key={meal.id}
                onPress={() => toggle(meal.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={s.checkRow}
              >
                <Checkbox on={on} c={c} />
                <Text style={{ flex: 1, color: c.text, fontSize: 15 }}>{meal.name}</Text>
                <Text style={s.hint}>
                  {count} {count === 1 ? "item" : "itens"} · {fmt(kcal, 0)} kcal
                </Text>
              </Pressable>
            );
          })}
          <Text style={s.hint}>Cada item entra na mesma refeição de origem. Depois é só ajustar o que mudou.</Text>
          <Button
            label="Copiar"
            onPress={() => onConfirm(withItems.map((m) => m.meal.id).filter((id) => checked.has(id)))}
            disabled={checked.size === 0}
            busy={busy}
          />
        </View>
      )}
    </Sheet>
  );
}

export function NoteSheet({
  visible,
  date,
  initial,
  busy,
  onClose,
  onSave,
}: {
  visible: boolean;
  date: string;
  initial: string;
  busy?: boolean;
  onClose: () => void;
  onSave: (text: string) => void;
}) {
  const c = usePalette();
  const [text, setText] = useState(initial);
  useEffect(() => {
    if (visible) setText(initial);
  }, [visible, initial]);
  // Trocar de app com a nota aberta e alterada salva o texto, para não perder o que foi escrito.
  const dirty = visible && text.trim() !== initial.trim();
  useOnBackground(() => onSave(text), dirty && !busy);
  return (
    <Sheet visible={visible} onClose={() => (text.trim() === initial.trim() ? onClose() : confirmDiscard(onClose))} title={`Nota do dia · ${dayName(date)}`}>
      <MarkdownInput value={text} onChangeText={setText} maxLength={4000} placeholder="Escreva a nota do dia" a11y="Texto da nota" autoFocus minHeight={120} maxHeight={240} />
      <View style={{ height: 10 }} />
      <Button label="Salvar nota" onPress={() => onSave(text)} busy={busy} disabled={text.trim() === initial.trim()} />
    </Sheet>
  );
}

export function ConfirmDeleteSheet({
  visible,
  entries,
  busy,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  entries: DiaryEntry[];
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const c = usePalette();
  const { user } = useAuth();
  const { entriesByDate } = useDiary();
  const date = entries[0]?.date;
  const removed = sumNutrients(entries.map(entryNutrients));
  const dayEntries = date ? entriesByDate[date] : undefined;
  const dayTotal = dayEntries ? sumNutrients(dayEntries.map(entryNutrients)) : null;
  const goal = user && date ? goalsForDate(goalsAt(user.settings, date).goals, date) : undefined;
  const rows = [
    { key: "kcal", label: "Calorias", unit: "kcal", goal: goal?.kcal, color: undefined, d: 0 },
    { key: "carbsTotal", label: "Carbos", unit: "g", goal: goal?.carbs, color: MACRO_COLORS.carbs, d: 1 },
    { key: "fat", label: "Gorduras", unit: "g", goal: goal?.fat, color: MACRO_COLORS.fat, d: 1 },
    { key: "protein", label: "Proteínas", unit: "g", goal: goal?.protein, color: MACRO_COLORS.protein, d: 1 },
  ] as const;
  return (
    <Sheet visible={visible} onClose={onClose} title={entries.length === 1 ? "Excluir 1 item?" : `Excluir ${entries.length} itens?`}>
      <ScrollView style={{ maxHeight: 220, marginBottom: 8 }} contentContainerStyle={{ gap: 4 }}>
        {entries.map((e) => (
          <View key={e._id} style={{ flexDirection: "row", gap: 8 }}>
            <Text style={{ color: c.textMuted, fontSize: 14 }}>•</Text>
            <Text style={{ width: 64, color: c.textMuted, fontSize: 14, textAlign: "right" }}>{e.type === "quick" ? "—" : `${fmt(e.grams)} g`}</Text>
            <Text style={{ flex: 1, color: c.text, fontSize: 14 }} numberOfLines={1} ellipsizeMode="tail">
              {e.snapshot.name}
            </Text>
          </View>
        ))}
      </ScrollView>
      {dayTotal && (
        <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 12 }} accessibilityLabel="O que sai e como o dia fica">
          <View style={{ flexDirection: "row", gap: 14, paddingVertical: 4 }}>
            <Text style={{ flex: 1.3, textAlign: "right", color: c.textSubtle, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4 }}>A remover</Text>
            <Text style={{ flex: 1, color: c.textSubtle, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4 }}>Dia fica</Text>
          </View>
          {rows.map((r) => (
            <View key={r.key} style={{ flexDirection: "row", gap: 14, paddingVertical: 6, alignItems: "baseline", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }}>
              <View style={{ flex: 1.3, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
                <Text style={{ color: r.color ?? c.textMuted, fontSize: 12, fontWeight: "700" }}>{r.label}</Text>
                <Text style={{ color: c.text, fontSize: 17, fontWeight: "700" }}>−{fmt(removed[r.key], r.d)} {r.unit}</Text>
              </View>
              <View style={{ flex: 1, flexDirection: "row", alignItems: "baseline" }}>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: "700" }}>{fmt(Math.max(0, dayTotal[r.key] - removed[r.key]), r.d)}</Text>
                {r.goal != null && <Text style={{ color: c.textMuted, fontSize: 13 }}> / {fmt(r.goal, 0)} {r.unit}</Text>}
              </View>
            </View>
          ))}
        </View>
      )}
      <Text style={{ color: c.textMuted, fontSize: 13, marginBottom: 10 }}>Dá para desfazer logo depois.</Text>
      <Button label="Excluir" kind="danger" onPress={onConfirm} busy={busy} />
      <Button label="Cancelar" kind="link" onPress={onClose} />
    </Sheet>
  );
}

/** Caixa de marcar. `mixed` (só alguns marcados) mostra um traço no meio, sem preencher. */
export function Checkbox({ on, c, mixed }: { on: boolean; c: Palette; mixed?: boolean }) {
  const partial = !!mixed && !on;
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: on ? 0 : 1.5,
        borderColor: partial ? c.primary : c.borderStrong,
        backgroundColor: on ? c.primary : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {on && <Icon name="check" size={16} color={c.onPrimary} strokeWidth={3} />}
      {partial && <View style={{ width: 10, height: 2.5, borderRadius: 2, backgroundColor: c.primary }} />}
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    label: { color: c.textMuted, fontSize: 13, fontWeight: "600" },
    hint: { color: c.textMuted, fontSize: 13, lineHeight: 19 },
    monthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    monthBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
    monthTitle: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 6, paddingHorizontal: 10 },
    pickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    pickCell: { width: "30%", flexGrow: 1, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "transparent" },
    monthLabel: { color: c.text, fontSize: 15, fontWeight: "600" },
    grid: { flexDirection: "row", flexWrap: "wrap" },
    weekday: { width: `${100 / 7}%`, textAlign: "center", color: c.textSubtle, fontSize: 12, paddingVertical: 4 },
    cell: { width: `${100 / 7}%`, height: 40, alignItems: "center", justifyContent: "center" },
    day: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
    dayToday: { borderWidth: 1, borderColor: c.primary },
    daySelected: { backgroundColor: c.primary },
    dayInWeek: { backgroundColor: c.primarySoft },
    dayText: { color: c.text, fontSize: 14 },
    checkRow: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  });
