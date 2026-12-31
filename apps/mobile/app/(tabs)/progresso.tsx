import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Defs, Path, Pattern, Rect } from "react-native-svg";
import {
  MICRO_NUTRIENTS,
  MICRO_REFERENCES,
  MICRO_REFERENCE_NOTE,
  NUTRIENT_INFO,
  outOfReference,
  type ContributorsResponse,
  type ProgressGroup,
  type ProgressResponse,
  type ProgressRow,
  type ReportNutrient,
} from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { MacroViewToggle, macroText, macroViewOf } from "@/components/MacroViewToggle";
import { CalendarPicker, CalendarSheet } from "@/components/DiarySheets";
import { errorMessage } from "@/diaryActions";
import { addDays, fmt, shortDate, todayISO } from "@/format";
import {
  addMonths,
  dayMonth,
  firstOfMonth,
  fmtNutrient,
  goalStatus,
  lastOfMonth,
  mondayOf,
  monthLong,
  monthShort,
  rangeLabel,
  statusColors,
  weekdayShort,
} from "@/nutrients";
import { usePalette, type Palette } from "@/theme";
import { useIsWide } from "@/useAppWidth";
import { Button, InfoTip, Radio, Segmented, Sheet, SkeletonCard, SkeletonChart, SkeletonRows } from "@/ui";

/**
 * Progresso:
 * - abas Calorias e macros / Micronutrientes;
 * - uma linha por dia (ou por semana/mês nos períodos longos), uma coluna por macro;
 *   a barra cheia é a meta atingida e acima dela não cresce (só a cor e a hachura contam o resto);
 * - « » troca a semana (seg a dom), ‹ › anda um dia (ou uma linha); tocar na data
 *   escolhe o período;
 * - as médias usam só os dias com lançamento. A agregação por semana/mês vem pronta
 *   da API (GET /api/progress).
 */

type Period = "week" | "3m" | "6m" | "1y" | "all" | "custom";
/** Como o gráfico desenha: uma linha por dia ("week"), por semana ("3m") ou por mês ("1y"). */
type ChartView = "week" | "3m" | "6m" | "1y" | "all";
type Tab = "macros" | "micro";

const PERIODS: { value: Period; label: string; hint: string }[] = [
  { value: "week", label: "Semana", hint: "« » anda 7 dias · ‹ › anda um dia" },
  { value: "3m", label: "Últimos 3 meses", hint: "Cada linha é a média de uma semana · « » volta 3 meses · ‹ › anda uma semana" },
  { value: "6m", label: "Últimos 6 meses", hint: "Cada linha é a média de uma semana · « » volta 6 meses · ‹ › anda uma semana" },
  { value: "1y", label: "Último ano", hint: "Cada linha é a média de um mês · « » volta um ano · ‹ › anda um mês" },
  { value: "all", label: "Todo o período", hint: "Desde o primeiro lançamento · cada linha é a média de um mês" },
  { value: "custom", label: "Personalizado", hint: "Escolha o primeiro e o último dia · até 31 dias mostra cada dia, até 6 meses cada semana, acima disso cada mês" },
];


interface Range {
  from?: string;
  to: string;
  group: ProgressGroup;
}

const daysInclusive = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1;

/** Faixa livre: o agrupamento acompanha o tamanho (dia até 31 dias, semana até ~6 meses, depois mês). */
function customGroup(from: string, to: string): ProgressGroup {
  const n = daysInclusive(from, to);
  return n <= 31 ? "day" : n <= 190 ? "week" : "month";
}

function rangeFor(period: Period, anchor: string, end: string, custom: { from: string; to: string }): Range {
  switch (period) {
    case "custom":
      return { from: custom.from, to: custom.to, group: customGroup(custom.from, custom.to) };
    case "week": {
      // Janela corrida de 7 dias que termina em `end`: ‹ › andam um dia, « » andam sete.
      return { from: addDays(end, -6), to: end, group: "day" };
    }
    case "3m":
    case "6m": {
      const weeks = period === "3m" ? 13 : 26;
      const monday = mondayOf(end);
      return { from: addDays(monday, -7 * (weeks - 1)), to: addDays(monday, 6), group: "week" };
    }
    case "1y":
      return { from: firstOfMonth(addMonths(end, -11)), to: lastOfMonth(end), group: "month" };
    case "all":
      return { to: lastOfMonth(end), group: "month" };
  }
}

/** Anda uma linha (dia, semana ou mês). */
function step(period: Period, iso: string, n: number): string {
  if (period === "week") return addDays(iso, n);
  if (period === "3m" || period === "6m") return addDays(iso, 7 * n);
  return addMonths(iso, n);
}

/** Pula o período inteiro. */
function jump(period: Period, iso: string, n: number): string {
  if (period === "week") return addDays(iso, 7 * n);
  if (period === "3m") return addDays(iso, 7 * 13 * n);
  if (period === "6m") return addDays(iso, 7 * 26 * n);
  return addMonths(iso, 12 * n);
}

export default function ProgressoScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { call } = useAuth();
  const [tab, setTab] = useState<Tab>("macros");
  const [period, setPeriod] = useState<Period>("week");
  const [anchor, setAnchor] = useState(todayISO);
  const [end, setEnd] = useState(todayISO);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [custom, setCustom] = useState(() => ({ from: addDays(todayISO(), -29), to: todayISO() }));
  const [customOpen, setCustomOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [cache, setCache] = useState<Record<string, ProgressResponse | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  // "Quem mais contribuiu" com um nutriente (toque numa linha dos micronutrientes).
  const [contribKey, setContribKey] = useState<ReportNutrient | null>(null);
  const [contrib, setContrib] = useState<ContributorsResponse | null>(null);
  const [contribError, setContribError] = useState<string | null>(null);

  const wide = useIsWide();
  // Layout largo: passar o mouse mostra o dia; clicar fixa (e libera o botão "Nutrientes do dia").
  const [pinned, setPinned] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const range = rangeFor(period, anchor, end, custom);
  const view: ChartView = period === "custom" ? (range.group === "day" ? "week" : range.group === "week" ? "3m" : "1y") : period;
  const key = `${range.from ?? ""}|${range.to}|${range.group}`;
  const data = cache[key];
  useEffect(() => {
    setPinned(null);
    setHover(null);
  }, [key]);

  // Ao voltar para a aba, recarrega (pode ter lançamento novo no Diário).
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      setCache({});
      setVersion((v) => v + 1);
    }, []),
  );

  useEffect(() => {
    if (cache[key]) return;
    let alive = true;
    setError(null);
    const qs = `${range.from ? `from=${range.from}&` : ""}to=${range.to}&group=${range.group}`;
    call<ProgressResponse>(`/api/progress?${qs}`)
      .then((res) => alive && setCache((prev) => ({ ...prev, [key]: res })))
      .catch((e: unknown) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [key, version, call]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setContrib(null);
    setContribError(null);
    if (!contribKey || !data) return;
    let alive = true;
    call<ContributorsResponse>(`/api/progress/contributors?from=${data.from}&to=${data.to}&nutrient=${contribKey}`)
      .then((res) => alive && setContrib(res))
      .catch((e: unknown) => alive && setContribError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [contribKey, data?.from, data?.to, call]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = data?.rows ?? [];
  const selectedIndex = (() => {
    const i = rows.findIndex((r) => r.start <= anchor && anchor <= r.end);
    return i >= 0 ? i : rows.length - 1;
  })();
  const selected = rows[selectedIndex];
  const from = range.from ?? data?.from ?? range.to;
  const crossesYear = from.slice(0, 4) !== range.to.slice(0, 4);
  // Dia mostrado no layout largo: o sob o mouse, senão o fixado, senão o padrão (o da âncora).
  const shown = (hover && rows.find((r) => r.start === hover)) || (pinned && rows.find((r) => r.start === pinned)) || selected;
  const shownIndex = shown ? rows.indexOf(shown) : -1;

  const moveAnchor = (n: number) => {
    if (period === "custom") {
      const g = range.group;
      const nx = g === "day" ? addDays(anchor, n) : g === "week" ? addDays(anchor, 7 * n) : addMonths(anchor, n);
      if (nx >= from && nx <= range.to) setAnchor(nx);
      return;
    }
    const next = step(period, anchor, n);
    if (period === "week") setEnd(step(period, end, n)); // a janela de 7 dias anda junto
    if (period !== "week" && period !== "all") {
      // Saiu da janela: a janela anda junto.
      if (next < from) setEnd(step(period, end, -1));
      else if (next > range.to) setEnd(step(period, end, 1));
    }
    if (period === "all" && (next < from || next > range.to)) return;
    setAnchor(next);
  };
  const jumpPeriod = (n: number) => {
    if (period === "custom") {
      // « » andam a faixa inteira: a mesma quantidade de dias para trás ou para frente.
      const len = daysInclusive(custom.from, custom.to);
      setCustom({ from: addDays(custom.from, len * n), to: addDays(custom.to, len * n) });
      setAnchor(addDays(custom.to, len * n));
      return;
    }
    setAnchor(jump(period, anchor, n));
    setEnd(jump(period, end, n));
  };
  const choosePeriod = (p: Period) => {
    setPeriodOpen(false);
    if (p === "custom") {
      setCustomOpen(true);
      return;
    }
    if (p === "week") {
      const t = todayISO();
      const e = addDays(anchor, 6);
      setEnd(e < t ? e : t); // a janela de 7 dias que contém o dia escolhido
    } else setEnd(p === "all" ? todayISO() : anchor);
    if (p === "all") setAnchor(todayISO());
    setPeriod(p);
  };

  const week = view === "week";

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      <View style={s.header}>
        <Text style={s.title} accessibilityRole="header">
          Progresso
        </Text>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "macros", label: "Calorias e macros" },
            { value: "micro", label: "Micronutrientes" },
          ]}
        />
        <View style={s.nav}>
          <View style={{ flexDirection: "row" }}>
            <NavButton
              icon="double-left"
              label={week ? "Semana anterior" : "Período anterior"}
              onPress={() => jumpPeriod(-1)}
              disabled={period === "all"}
              c={c}
            />
            <NavButton icon="left" label={week ? "Dia anterior" : "Linha anterior"} onPress={() => moveAnchor(-1)} c={c} />
          </View>
          <Pressable onPress={() => setPeriodOpen(true)} accessibilityRole="button" accessibilityLabel="Escolher período" style={s.rangeBtn}>
            <Text style={s.rangeText}>{rangeLabel(from, range.to)} ▾</Text>
          </Pressable>
          <View style={{ flexDirection: "row" }}>
            <NavButton icon="right" label={week ? "Próximo dia" : "Próxima linha"} onPress={() => moveAnchor(1)} c={c} />
            <NavButton
              icon="double-right"
              label={week ? "Próxima semana" : "Próximo período"}
              onPress={() => jumpPeriod(1)}
              disabled={period === "all"}
              c={c}
            />
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={s.body}>
        {error && !data && (
          <Pressable onPress={() => setVersion((v) => v + 1)} style={s.card}>
            <Text style={{ color: c.negative, textAlign: "center" }}>{error}</Text>
            <Text style={{ color: c.primary, fontWeight: "600", textAlign: "center", marginTop: 4 }}>Tentar de novo</Text>
          </Pressable>
        )}
        {!data && !error && (
          <View style={{ gap: 12, marginTop: 12 }}>
            <SkeletonCard />
            <SkeletonChart />
            <SkeletonCard lines={2} />
          </View>
        )}
        {data &&
          (tab === "macros" && wide ? (
            <WideMacros
              data={data}
              rows={rows}
              period={view}
              crossesYear={crossesYear}
              shownIndex={shownIndex}
              pinned={pinned}
              onHover={setHover}
              onPin={(r) => setPinned((p) => (p === r.start ? null : r.start))}
              onPick={setContribKey}
              c={c}
              s={s}
            />
          ) : tab === "macros" ? (
            <>
              <Averages summary={data.summary} period={view} c={c} s={s} />
              <View style={s.card}>
                <Chart
                  rows={rows}
                  period={view}
                  crossesYear={crossesYear}
                  selectedIndex={selectedIndex}
                  onSelect={(r) => setAnchor(r.start)}
                  onPick={setContribKey}
                  c={c}
                  s={s}
                />
                {selected && <Details row={selected} period={view} c={c} s={s} />}
                <Legend c={c} s={s} />
              </View>
            </>
          ) : (
            <Micros data={data} period={view} onPick={setContribKey} c={c} s={s} />
          ))}
      </ScrollView>

      <Sheet visible={contribKey != null} onClose={() => setContribKey(null)} title={contribKey ? `O que mais contribuiu: ${NUTRIENT_INFO[contribKey].name}` : undefined}>
        {contribKey && data && (
          <View style={{ gap: 8 }}>
            <Text style={s.muted}>
              {rangeLabel(data.from, data.to)} · inclui os ingredientes das receitas lançadas
            </Text>
            {contribError && <Text style={{ color: c.negative }}>{contribError}</Text>}
            {!contrib && !contribError && <SkeletonRows count={3} />}
            {contrib && contrib.items.length === 0 && <Text style={s.muted}>Nenhum lançamento com este nutriente no período.</Text>}
            {contrib && contrib.items.length > 0 && (
              <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 6 }}>
                {contrib.items.map((it, i) => (
                  <View key={`${it.name}-${i}`} style={{ flexDirection: "row", gap: 8, alignItems: "baseline" }}>
                    <Text style={{ color: c.textMuted, fontSize: 14 }}>•</Text>
                    <Text style={{ flex: 1, color: c.text, fontSize: 14 }} numberOfLines={2}>
                      {it.name}
                    </Text>
                    <Text style={{ color: c.text, fontSize: 14, fontWeight: "600" }}>{fmtNutrient(contrib.nutrient, it.value)}</Text>
                    <Text style={{ width: 44, textAlign: "right", color: c.textMuted, fontSize: 13 }}>{Math.round(it.share * 100)}%</Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        )}
      </Sheet>

      <Sheet visible={periodOpen} onClose={() => setPeriodOpen(false)} title="Período">
        {PERIODS.map((p) => (
          <Radio key={p.value} label={p.label} hint={p.hint} selected={p.value === period} onPress={() => choosePeriod(p.value)} />
        ))}
        <Pressable
          onPress={() => {
            setPeriodOpen(false);
            setCalendarOpen(true);
          }}
          accessibilityRole="button"
          style={s.calendarLink}
        >
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Rect x={3} y={5} width={18} height={16} rx={2} stroke={c.primary} strokeWidth={2} fill="none" />
            <Path d="M3 10h18M8 3v4M16 3v4" stroke={c.primary} strokeWidth={2} strokeLinecap="round" fill="none" />
          </Svg>
          <Text style={{ color: c.primary, fontSize: 15, fontWeight: "600" }}>Ir para uma semana específica</Text>
        </Pressable>
        <Text style={s.note}>
          As médias usam só os dias com lançamento: um dia sem nada registrado não conta como 0 kcal. O Progresso mostra
          quantos dias entraram, por exemplo &quot;média de 5 de 7 dias&quot;.
        </Text>
      </Sheet>
      <CustomRangeSheet
        visible={customOpen}
        value={custom}
        onClose={() => setCustomOpen(false)}
        onApply={(r) => {
          setCustomOpen(false);
          setCustom(r);
          setPeriod("custom");
          setAnchor(r.to);
          setEnd(r.to);
        }}
      />
      <CalendarSheet
        visible={calendarOpen}
        value={end}
        title="Ir para a semana"
        confirmLabel="Ver a semana"
        weekEndsOnValue
        onClose={() => setCalendarOpen(false)}
        onPick={(d) => {
          setCalendarOpen(false);
          setPeriod("week");
          setAnchor(addDays(d, -6));
          setEnd(d); // o dia escolhido é o ÚLTIMO dos 7 dias mostrados
        }}
      />
    </SafeAreaView>
  );
}

type Styles = ReturnType<typeof styles>;

/** Faixa de datas livre: um calendário só, que pinta a faixa. Toca o primeiro dia, depois o último (e de novo, intercalando). */
function CustomRangeSheet({
  visible,
  value,
  onClose,
  onApply,
}: {
  visible: boolean;
  value: { from: string; to: string };
  onClose: () => void;
  onApply: (r: { from: string; to: string }) => void;
}) {
  const c = usePalette();
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  /** Qual ponta o próximo toque define: o primeiro dia ("from") ou o último ("to"). */
  const [editing, setEditing] = useState<"from" | "to">("from");
  /** Último dia tocado: o calendário abre no mês dele. */
  const [focus, setFocus] = useState(value.from);
  /** Tocou direto no campo De/Até: o próximo dia muda só aquela ponta, sem limpar a outra. */
  const [direct, setDirect] = useState(false);
  useEffect(() => {
    if (visible) {
      setFrom(value.from);
      setTo(value.to);
      setEditing("from");
      setFocus(value.from);
      setDirect(false);
    }
  }, [visible, value.from, value.to]);
  const invalid = from > to;
  const pick = (d: string) => {
    setFocus(d);
    if (direct) {
      // Campo De/Até tocado de propósito: muda só aquela ponta (a outra acompanha se ficasse invertida).
      if (editing === "from") {
        setFrom(d);
        if (d > to) setTo(d);
      } else {
        setTo(d);
        if (d < from) setFrom(d);
      }
      setDirect(false);
      setEditing("from");
    } else if (editing === "from") {
      // Começa uma faixa nova: o primeiro toque limpa a anterior e o próximo define o último dia.
      setFrom(d);
      setTo(d);
      setEditing("to");
    } else if (d < from) {
      // Tocou antes do primeiro dia: ele vira o novo primeiro dia e continua esperando o último.
      setFrom(d);
      setTo(d);
    } else {
      setTo(d);
      setEditing("from");
    }
  };
  const brDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const box = (which: "from" | "to", label: string, iso: string) => (
    <Pressable
      onPress={() => {
        setEditing(which);
        setDirect(true);
        setFocus(which === "from" ? from : to);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${brDate(iso)}`}
      accessibilityState={{ selected: editing === which }}
      style={{ flex: 1, borderWidth: 2, borderRadius: 12, padding: 10, borderColor: editing === which ? c.primary : c.border, backgroundColor: c.surface }}
    >
      <Text style={{ color: c.textMuted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: "700" }}>{brDate(iso)}</Text>
    </Pressable>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title="Período personalizado">
      <View style={{ flexDirection: "row", gap: 10 }}>
        {box("from", "De", from)}
        {box("to", "Até", to)}
      </View>
      <CalendarPicker value={focus} onChange={pick} range={{ from, to }} />
      {invalid ? (
        <Text style={{ color: c.negative, fontSize: 13 }}>O primeiro dia precisa ser antes do último.</Text>
      ) : (
        <Text style={{ color: c.textMuted, fontSize: 13 }}>
          {editing === "to" ? "Agora toque no último dia" : `${daysInclusive(from, to)} ${daysInclusive(from, to) === 1 ? "dia selecionado" : "dias selecionados"}. Toque num dia para começar outra faixa`}
        </Text>
      )}
      <Button label="Ver período" onPress={() => onApply({ from, to })} disabled={invalid} />
    </Sheet>
  );
}

function NavButton({
  icon,
  label,
  onPress,
  disabled,
  c,
}: {
  icon: "left" | "right" | "double-left" | "double-right";
  label: string;
  onPress: () => void;
  disabled?: boolean;
  c: Palette;
}) {
  const d = { left: "M15 6l-6 6 6 6", right: "M9 6l6 6-6 6", "double-left": "M12 6l-6 6 6 6M19 6l-6 6 6 6", "double-right": "M5 6l6 6-6 6M12 6l6 6-6 6" }[icon];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.3 : pressed ? 0.5 : 1 })}
    >
      <Svg width={20} height={20} viewBox="0 0 24 24">
        <Path d={d} stroke={c.textMuted} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </Pressable>
  );
}

const daysText = (r: ProgressRow) =>
  r.daysLogged === 0 ? "nenhum dia com lançamento" : `média de ${r.daysLogged} de ${r.daysTotal} ${r.daysTotal === 1 ? "dia" : "dias"}`;

/** Médias do período, no mesmo formato do resumo do Diário. */
function Averages({ summary, period, c, s }: { summary: ProgressRow; period: ChartView; c: Palette; s: Styles }) {
  const kcal = summary.avg.kcal ?? 0;
  const g = summary.goals;
  const view = macroViewOf(useAuth().user!.settings, "progressMacroView");
  // Nem todos os dias do período entram na média (só contam os dias com lançamento).
  const partial = summary.daysLogged < summary.daysTotal;
  const macros = [
    { letter: "C", value: summary.avg.carbsTotal ?? 0, goal: g.carbs },
    { letter: "G", value: summary.avg.fat ?? 0, goal: g.fat },
    { letter: "P", value: summary.avg.protein ?? 0, goal: g.protein },
  ];
  return (
    <View style={s.card}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Text style={s.kcalBig}>
          {summary.daysLogged ? fmt(kcal, 0) : "—"}
          {partial ? "*" : ""} <Text style={s.kcalGoal}>/ {fmt(g.kcal, 0)} kcal</Text>
        </Text>
        <MacroViewToggle view={view} field="progressMacroView" />
      </View>
      <MeterBar value={kcal} goal={g.kcal} height={8} c={c} />
      <View style={{ flexDirection: "row", gap: 12, marginTop: 12, alignItems: "flex-start" }}>
        {macros.map((m) => {
          const t = macroText(view, m.value, m.goal);
          const over = t.over;
          return (
            <View key={m.letter} style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: over ? c.negative : c.text, fontSize: 14 }}>
                <Text style={{ fontWeight: "700" }}>{m.letter}</Text> {t.main}
              </Text>
              <Text style={{ color: over ? c.negative : c.textMuted, fontSize: 12 }}>{t.sub}</Text>
              <MeterBar value={m.value} goal={m.goal} height={4} c={c} />
            </View>
          );
        })}
        <InfoTip label="O que são C, G e P" text={"C = carboidratos totais\nG = gorduras\nP = proteínas\nMédia por dia com lançamento."} />
      </View>
      {partial ? (
        <Text style={[s.muted, { marginTop: 10 }]} accessibilityLabel={`Dias na média: ${daysText(summary)}`}>
          * {daysText(summary)}: só os dias com lançamento entram na média.
        </Text>
      ) : null}
    </View>
  );
}

function MeterBar({ value, goal, height, c }: { value: number; goal: number; height: number; c: Palette }) {
  const ratio = goal > 0 ? value / goal : 0;
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: c.surfaceAlt, overflow: "hidden", marginTop: 6 }}>
      <View
        style={{
          width: `${Math.min(100, Math.max(0, ratio * 100))}%`,
          height: "100%",
          borderRadius: height / 2,
          backgroundColor: ratio > 1 ? c.negative : c.primary,
        }}
      />
    </View>
  );
}

function rowLabel(r: ProgressRow, period: ChartView, crossesYear: boolean, many = false): { short: string; a11y: string } {
  if (period === "week") return { short: many ? dayMonth(r.start) : weekdayShort(r.start), a11y: `${weekdayShort(r.start)}, ${dayMonth(r.start)}` };
  if (period === "3m" || period === "6m") {
    const short = crossesYear ? `${dayMonth(r.start)}/${r.start.slice(2, 4)}` : dayMonth(r.start);
    return { short, a11y: `Semana de ${dayMonth(r.start)}` };
  }
  return { short: monthShort(r.start, crossesYear), a11y: monthLong(r.start) };
}

const MACRO_COLUMNS = [
  { key: "carbsTotal", goal: "carbs", name: "Carboidratos" },
  { key: "fat", goal: "fat", name: "Gorduras" },
  { key: "protein", goal: "protein", name: "Proteínas" },
] as const;

function Chart({
  rows,
  period,
  crossesYear,
  selectedIndex,
  onSelect,
  onPick,
  c,
  s,
}: {
  rows: ProgressRow[];
  period: ChartView;
  crossesYear: boolean;
  selectedIndex: number;
  onSelect: (r: ProgressRow) => void;
  onPick: (key: ReportNutrient) => void;
  c: Palette;
  s: Styles;
}) {
  const colors = statusColors(c);
  const labelWidth = period === "week" && rows.length <= 8 ? 34 : crossesYear ? 58 : 44;
  return (
    <View style={{ gap: 2 }}>
      <View style={[s.chartRow, { paddingVertical: 2 }]}>
        <View style={{ width: labelWidth }} />
        {MACRO_COLUMNS.map((m) => (
          <Pressable
            key={m.key}
            onPress={() => onPick(m.key)}
            accessibilityRole="button"
            accessibilityLabel={`${m.name}: ver o que mais contribuiu no período`}
            style={({ pressed }) => [s.columnBtn, { borderColor: c.primary, backgroundColor: c.surfaceAlt }, pressed && { opacity: 0.6 }]}
          >
            <Text style={[s.columnTitle, { flex: 0, color: c.primary }]} numberOfLines={1}>
              {m.name} ›
            </Text>
          </Pressable>
        ))}
      </View>
      {rows.map((r, i) => {
        const on = i === selectedIndex;
        const label = rowLabel(r, period, crossesYear, rows.length > 8);
        return (
          <Pressable
            key={r.start}
            onPress={() => onSelect(r)}
            accessibilityRole="button"
            accessibilityLabel={label.a11y}
            accessibilityState={{ selected: on }}
            style={[s.chartRow, { backgroundColor: on ? c.surfaceAlt : "transparent" }]}
          >
            <Text style={{ width: labelWidth, fontSize: 12, color: on ? c.text : c.textSubtle, fontWeight: on ? "700" : "400" }}>{label.short}</Text>
            {MACRO_COLUMNS.map((m) => {
              const v = r.avg[m.key];
              const goal = r.goals[m.goal];
              const st = goalStatus(v ?? 0, goal);
              const ratio = goal > 0 ? (v ?? 0) / goal : 0;
              // Barra cheia = meta atingida (100%); cheia e listrada = meta excedida. Abaixo da meta é proporcional.
              const width = r.daysLogged && v ? (st === "over" ? 1 : Math.max(0.04, Math.min(1, ratio))) : 0;
              return (
                <View key={m.key} style={[s.track, { backgroundColor: on ? c.surface : c.surfaceAlt }]}>
                  {width > 0 && (
                    <View style={{ width: `${width * 100}%`, height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: colors.bar[st] }}>
                      {st === "over" && <HatchFill c={c} />}
                    </View>
                  )}
                </View>
              );
            })}
          </Pressable>
        );
      })}
    </View>
  );
}

function Details({ row, period, c, s }: { row: ProgressRow; period: ChartView; c: Palette; s: Styles }) {
  const colors = statusColors(c);
  const title =
    period === "week"
      ? shortDate(row.start)
      : period === "3m" || period === "6m"
        ? `Semana de ${rangeLabel(row.start, row.end)}`
        : monthLong(row.start);
  return (
    <View style={s.details}>
      <Text style={s.detailsTitle}>
        {title}
        {period !== "week" ? <Text style={s.muted}> · {daysText(row)}</Text> : null}
      </Text>
      {row.daysLogged === 0 ? (
        <Text style={s.muted}>{period === "week" ? "Nada lançado neste dia." : "Nenhum lançamento neste período."}</Text>
      ) : (
        <>
          <Text style={{ color: c.text, fontSize: 14 }}>
            Consumido: {fmt(row.avg.kcal ?? 0, 0)} / {fmt(row.goals.kcal, 0)} kcal
          </Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {MACRO_COLUMNS.map((m) => {
              const v = row.avg[m.key] ?? 0;
              const goal = row.goals[m.goal];
              const st = goalStatus(v, goal);
              const diff = Math.round(goal - v);
              return (
                <View key={m.key} style={[s.chip, { backgroundColor: colors.soft[st] }]}>
                  <Text style={{ fontSize: 11, color: colors.ink[st] }}>{m.name}</Text>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: colors.ink[st] }}>
                    {fmt(v, 0)} / {fmt(goal, 0)} g
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.ink[st] }}>
                    {st === "ok" ? "na meta" : diff >= 0 ? `${fmt(diff, 0)} g restantes` : `${fmt(-diff, 0)} g excedidos`}
                  </Text>
                </View>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}

/** Colunas dos dias de um macro (ou das calorias): altura = % da meta (até 140%), tracejado = meta. Passar o mouse mostra o dia; clicar fixa. */
function DayColumns({
  rows,
  valueKey,
  goalKey,
  height,
  period,
  crossesYear,
  shownIndex,
  pinned,
  onHover,
  onPin,
  c,
}: {
  rows: ProgressRow[];
  valueKey: "kcal" | "carbsTotal" | "fat" | "protein";
  goalKey: "kcal" | "carbs" | "fat" | "protein";
  height: number;
  period: ChartView;
  crossesYear: boolean;
  shownIndex: number;
  pinned: string | null;
  onHover: (start: string | null) => void;
  onPin: (r: ProgressRow) => void;
  c: Palette;
}) {
  const colors = statusColors(c);
  const MAX = 1.4;
  const many = rows.length > 8;
  const every = rows.length > 14 ? Math.ceil(rows.length / 7) : 1;
  return (
    <View style={{ height: height + 22, flexDirection: "row", alignItems: "flex-end", gap: many ? 2 : 4, marginTop: 6 }}>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 22 + height / MAX, borderTopWidth: 1.5, borderTopColor: c.textSubtle, borderStyle: "dashed" }} />
      {rows.map((r, i) => {
        const v = r.avg[valueKey] ?? 0;
        const goal = r.goals[goalKey];
        const st = goalStatus(v, goal);
        const ratio = goal > 0 ? v / goal : 0;
        const barH = r.daysLogged && v ? Math.max(4, (Math.min(ratio, MAX) / MAX) * height) : 0;
        const label = rowLabel(r, period, crossesYear, many);
        const on = i === shownIndex;
        const isPinned = r.start === pinned;
        const props = { onHoverIn: () => onHover(r.start), onHoverOut: () => onHover(null) };
        return (
          <Pressable
            key={r.start}
            {...props}
            onPress={() => onPin(r)}
            accessibilityRole="button"
            accessibilityLabel={label.a11y}
            accessibilityState={{ selected: isPinned }}
            style={{ flex: 1, minWidth: 0, height: "100%", justifyContent: "flex-end", alignItems: "center", borderRadius: 8, backgroundColor: on ? c.surfaceAlt : "transparent", borderWidth: 1, borderColor: isPinned ? c.primary : "transparent" }}
          >
            <View style={{ width: "62%", maxWidth: 34, height: barH, borderRadius: 4, overflow: "hidden", backgroundColor: colors.bar[st], marginBottom: 4 }}>
              {st === "over" && barH > 0 && <HatchFill c={c} stripe={3} />}
            </View>
            <Text numberOfLines={1} style={{ fontSize: 10, height: 18, width: "100%", textAlign: "center", color: on ? c.text : c.textSubtle, fontWeight: on ? "600" : "400" }}>
              {i % every === 0 ? label.short : ""}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Aba Calorias e macros no layout largo: um cartão por macro com colunas por dia, e o detalhe do dia à direita (fixo ao rolar). */
function WideMacros({
  data,
  rows,
  period,
  crossesYear,
  shownIndex,
  pinned,
  onHover,
  onPin,
  onPick,
  c,
  s,
}: {
  data: ProgressResponse;
  rows: ProgressRow[];
  period: ChartView;
  crossesYear: boolean;
  shownIndex: number;
  pinned: string | null;
  onHover: (start: string | null) => void;
  onPin: (r: ProgressRow) => void;
  onPick: (key: ReportNutrient) => void;
  c: Palette;
  s: Styles;
}) {
  const view = macroViewOf(useAuth().user!.settings, "progressMacroView");
  const { summary } = data;
  const g = summary.goals;
  const partial = summary.daysLogged < summary.daysTotal;
  const unit = period === "week" ? "dias" : period === "3m" || period === "6m" ? "semanas" : "meses";
  const onTarget = (key: "kcal" | "carbsTotal" | "fat" | "protein", goalKey: "kcal" | "carbs" | "fat" | "protein") =>
    rows.filter((r) => r.daysLogged > 0 && goalStatus(r.avg[key] ?? 0, r.goals[goalKey]) === "ok").length;
  const logged = rows.filter((r) => r.daysLogged > 0).length;
  const cols = { rows, period, crossesYear, shownIndex, pinned, onHover, onPin, c };
  const shown = shownIndex >= 0 ? rows[shownIndex] : undefined;
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <View style={{ flex: 1, minWidth: 0, gap: 12 }}>
        <View style={s.card}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Text style={s.kcalBig}>
              {summary.daysLogged ? fmt(summary.avg.kcal ?? 0, 0) : "—"}
              {partial ? "*" : ""} <Text style={s.kcalGoal}>/ {fmt(g.kcal, 0)} kcal · média</Text>
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text style={s.muted}>{onTarget("kcal", "kcal")} de {logged} {unit} na meta</Text>
              <MacroViewToggle view={view} field="progressMacroView" />
            </View>
          </View>
          <DayColumns {...cols} valueKey="kcal" goalKey="kcal" height={110} />
        </View>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
          {MACRO_COLUMNS.map((m) => {
            const t = macroText(view, summary.avg[m.key] ?? 0, g[m.goal]);
            return (
              <View key={m.key} style={[s.card, { flex: 1, minWidth: 0 }]}>
                <Pressable
                  onPress={() => onPick(m.key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${m.name}: ver o que mais contribuiu no período`}
                  style={({ pressed }) => [s.columnBtn, { flex: 0, alignSelf: "flex-start", paddingHorizontal: 12, borderColor: c.primary, backgroundColor: c.surfaceAlt }, pressed && { opacity: 0.6 }]}
                >
                  <Text style={[s.columnTitle, { flex: 0, color: c.primary }]} numberOfLines={1}>
                    {m.name} ›
                  </Text>
                </Pressable>
                <Text style={{ color: t.over ? c.negative : c.text, fontSize: 18, fontWeight: "700" }}>
                  {t.main} <Text style={{ fontSize: 12, fontWeight: "400", color: t.over ? c.negative : c.textMuted }}>{t.sub} · média</Text>
                </Text>
                <DayColumns {...cols} valueKey={m.key} goalKey={m.goal} height={110} />
                <Text style={s.muted}>{onTarget(m.key, m.goal)} de {logged} {unit} na meta</Text>
              </View>
            );
          })}
        </View>
        <Legend c={c} s={s} />
        {partial ? <Text style={s.muted}>* média de {summary.daysLogged} de {summary.daysTotal} dias: só os dias com lançamento entram.</Text> : null}
      </View>
      <View style={{ width: 320, gap: 12, ...(Platform.OS === "web" ? ({ position: "sticky", top: 12 } as object) : {}) }}>
        {shown && <DayPanel row={shown} period={period} pinned={pinned === shown.start} anyPinned={pinned != null} pinnedRow={rows.find((r) => r.start === pinned)} c={c} s={s} />}
      </View>
    </View>
  );
}

/** Coluna da direita: o dia sob o mouse ou fixado, e o botão que abre os nutrientes do dia fixado. */
function DayPanel({ row, period, pinned, anyPinned, pinnedRow, c, s }: { row: ProgressRow; period: ChartView; pinned: boolean; anyPinned: boolean; pinnedRow?: ProgressRow; c: Palette; s: Styles }) {
  const colors = statusColors(c);
  const title =
    period === "week" ? shortDate(row.start) : period === "3m" || period === "6m" ? `Semana de ${rangeLabel(row.start, row.end)}` : monthLong(row.start);
  const isDay = period === "week";
  return (
    <>
      <View style={s.card}>
        <Text style={[s.detailsTitle, { fontSize: 16 }]}>
          {title}
          {period !== "week" ? <Text style={s.muted}> · {daysText(row)}</Text> : null}
        </Text>
        {row.daysLogged === 0 ? (
          <Text style={s.muted}>{isDay ? "Nada lançado neste dia." : "Nenhum lançamento neste período."}</Text>
        ) : (
          <>
            <Text style={{ color: c.text, fontSize: 14 }}>
              Consumido: {fmt(row.avg.kcal ?? 0, 0)} / {fmt(row.goals.kcal, 0)} kcal
            </Text>
            {MACRO_COLUMNS.map((m) => {
              const v = row.avg[m.key] ?? 0;
              const goal = row.goals[m.goal];
              const st = goalStatus(v, goal);
              const diff = Math.round(goal - v);
              return (
                <View key={m.key} style={[s.chip, { flex: 0, backgroundColor: colors.soft[st] }]}>
                  <Text style={{ fontSize: 12, color: colors.ink[st] }}>{m.name}</Text>
                  <Text style={{ fontSize: 16, fontWeight: "700", color: colors.ink[st] }}>
                    {fmt(v, 0)} / {fmt(goal, 0)} g
                  </Text>
                  <Text style={{ fontSize: 12, color: colors.ink[st] }}>
                    {st === "ok" ? "na meta" : diff >= 0 ? `${fmt(diff, 0)} g restantes` : `${fmt(-diff, 0)} g excedidos`}
                  </Text>
                </View>
              );
            })}
          </>
        )}
      </View>
      <View style={s.card}>
        {isDay && (
          <Button
            label={anyPinned && pinnedRow ? `Nutrientes de ${shortDate(pinnedRow.start)}` : "Nutrientes do dia"}
            kind="secondary"
            disabled={!anyPinned || !pinnedRow}
            onPress={() => pinnedRow && router.push({ pathname: "/nutrientes", params: { date: pinnedRow.start } })}
          />
        )}
        <Text style={s.muted}>
          {pinned
            ? "Dia fixado. Clique nele de novo para soltar."
            : anyPinned
              ? "Mostrando o dia sob o mouse. Ao tirar o mouse, volta ao dia fixado."
              : "Passe o mouse num dia para ver os detalhes e clique para fixá-lo."}
          {isDay && !anyPinned ? " Fixe um dia para abrir os nutrientes dele." : ""}
        </Text>
      </View>
    </>
  );
}

/** Preenchimento com listras diagonais (vermelho forte e claro): o "acima da meta" não depende só da cor. */
function HatchFill({ c, stripe = 4 }: { c: Palette; stripe?: number }) {
  const pid = `h${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id={pid} patternUnits="userSpaceOnUse" width={stripe * 2} height={stripe * 2} patternTransform="rotate(45)">
          <Rect width={stripe * 2} height={stripe * 2} fill={c.negativeSoft} />
          <Rect width={stripe} height={stripe * 2} fill={c.chartOver} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${pid})`} />
    </Svg>
  );
}

function Legend({ c, s }: { c: Palette; s: Styles }) {
  const dot = (color: string) => <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />;
  return (
    <View style={s.legend}>
      <View style={s.legendItem}>
        {dot(c.chartOk)}
        <Text style={s.legendText}>Na meta (±10%)</Text>
      </View>
      <View style={s.legendItem}>
        {dot(c.chartUnder)}
        <Text style={s.legendText}>Abaixo</Text>
      </View>
      <View style={s.legendItem}>
        <View style={{ width: 14, height: 8, borderRadius: 4, overflow: "hidden" }}>
          <HatchFill c={c} stripe={2} />
        </View>
        <Text style={s.legendText}>Acima</Text>
      </View>
    </View>
  );
}

function Micros({ data, period, onPick, c, s }: { data: ProgressResponse; period: ChartView; onPick: (key: ReportNutrient) => void; c: Palette; s: Styles }) {
  const { summary, rows } = data;
  const wide = useIsWide();
  // Layout largo: tocar num nutriente mostra o gráfico dele ampliado numa coluna à direita (no celular abre "quem mais contribuiu").
  const [sel, setSel] = useState<ReportNutrient | null>(null);
  const chartTitle = period === "week" ? "7 dias" : period === "1y" || period === "all" ? "Meses" : "Semanas";
  const table = (
    <>
      <View style={[s.card, { paddingTop: 4, paddingBottom: 8 }]}>
        <View style={[s.microRow, { borderBottomColor: c.border }]}>
          <Text style={[s.microHead, { flex: 1 }]}>Nutriente</Text>
          <Text style={[s.microHead, s.microAvg]}>Média</Text>
          <Text style={[s.microHead, s.microGoal]}>Meta</Text>
          <Text style={[s.microHead, s.microChart, { textAlign: "center" }]}>{chartTitle}</Text>
        </View>
        {MICRO_NUTRIENTS.map((key) => {
          // Os 12 micronutrientes, sempre na mesma ordem; os que não têm meta de referência mostram só a média.
          const ref = MICRO_REFERENCES.find((r) => r.key === key);
          const info = NUTRIENT_INFO[key];
          const avg = summary.avg[key];
          const goal = ref ? ref.goal(summary.goals.kcal) : null;
          const partial = summary.partial.includes(key) && avg != null;
          const bad = ref != null && goal != null && avg != null && summary.daysLogged > 0 && outOfReference(avg, goal, ref.kind);
          const values = rows.map((r) => ({ v: r.daysLogged ? r.avg[key] : null, goal: ref ? ref.goal(r.goals.kcal) : null }));
          // Com referência: a barra cheia é a referência atingida e acima dela não cresce (só a cor/hachura contam o resto).
          // Sem referência: escala pelo maior valor.
          const max = Math.max(...values.map((x) => x.v ?? 0)) * 1.05 || 1;
          const avgText = summary.daysLogged ? fmtNutrient(key, avg) : "—";
          return (
            <Pressable
              key={key}
              onPress={() => (wide ? setSel(key) : onPick(key))}
              style={({ pressed }) => [s.microRow, { borderBottomColor: c.surfaceAlt, backgroundColor: wide && sel === key ? c.primarySoft : undefined }, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel={`${info.name}: ${avgText}${partial ? ", parcial" : ""}${ref && goal != null ? `, meta ${ref.kind === "max" ? "máximo" : "mínimo"} ${fmtNutrient(key, goal)}` : ""}. Toque para ver o que mais contribuiu`}
            >
              <Text style={{ flex: 1, fontSize: 13, color: c.text }}>
                {info.short}
                {partial ? " *" : ""}
              </Text>
              <Text style={[s.microAvg, { fontSize: 13, fontWeight: "600", color: bad ? c.negative : c.text }]}>{avgText}</Text>
              <View style={[s.microGoal, { alignItems: "flex-end", gap: 1 }]}>
                {ref && goal != null ? (
                  <>
                    <Text style={{ fontSize: 13, color: c.textMuted }}>{fmtNutrient(key, goal)}</Text>
                    <View style={{ borderRadius: 4, paddingHorizontal: 4, backgroundColor: ref.kind === "max" ? c.negativeSoft : c.positiveSoft }}>
                      <Text style={{ fontSize: 10, fontWeight: "600", color: ref.kind === "max" ? c.negative : c.positive }}>
                        {ref.kind === "max" ? "↓ máximo" : "↑ mínimo"}
                      </Text>
                    </View>
                  </>
                ) : (
                  <Text style={{ fontSize: 13, color: c.textSubtle }}>—</Text>
                )}
              </View>
              <View style={[s.microChart, { height: 22, flexDirection: "row", alignItems: "flex-end", gap: 1 }]}>
                {values.map((x, i) => (
                  <View key={i} style={{ flex: 1, alignItems: "center" }}>
                    {/* Trilho cinza (como nas barras de calorias e macros): a barra ocupa parte ou todo o trilho. */}
                    <View style={{ width: "100%", maxWidth: 6, height: 22, borderRadius: 3, overflow: "hidden", justifyContent: "flex-end", backgroundColor: c.surfaceAlt }}>
                      {x.v != null && (
                        <View
                          style={{
                            width: "100%",
                            height: Math.max(2, Math.round((ref && x.goal != null && x.goal > 0 ? Math.min(1, x.v / x.goal) : x.v / max) * 22)),
                            borderRadius: 3,
                            overflow: "hidden",
                            backgroundColor: ref && x.goal != null ? (outOfReference(x.v, x.goal, ref.kind) ? c.chartOver : c.chartOk) : c.chartUnder,
                          }}
                        >
                          {ref && x.goal != null && outOfReference(x.v, x.goal, ref.kind) && <HatchFill c={c} stripe={2} />}
                        </View>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={[s.legend, { paddingHorizontal: 4 }]}>
        <View style={s.legendItem}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.chartOk }} />
          <Text style={s.legendText}>Dentro da meta</Text>
        </View>
        <View style={s.legendItem}>
          <View style={{ width: 14, height: 8, borderRadius: 4, overflow: "hidden" }}>
            <HatchFill c={c} stripe={2} />
          </View>
          <Text style={s.legendText}>Fora</Text>
        </View>
        <View style={s.legendItem}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.chartUnder }} />
          <Text style={s.legendText}>Sem meta</Text>
        </View>
      </View>
      <View style={{ paddingHorizontal: 4, gap: 4 }}>
        {[
          <>Média por dia com lançamento ({daysText(summary)}).</>,
          <>Barra cheia = referência atingida; acima dela a barra não cresce, só muda a cor.</>,
          <>
            Embaixo de cada meta: <Text style={{ fontWeight: "700" }}>máximo</Text> = o ideal é não passar; <Text style={{ fontWeight: "700" }}>mínimo</Text> = o ideal
            é atingir ou passar.
          </>,
          <>* Parcial: algum item não informa o nutriente, então a média pode ser maior.</>,
          <>Sem meta de referência (—): açúcares adicionados e gorduras mono e poli-insaturadas; a média aparece, mas não há certo ou errado.</>,
          <>{MICRO_REFERENCE_NOTE}</>,
        ].map((line, i) => (
          <View key={i} style={{ flexDirection: "row", gap: 6 }}>
            <Text style={s.note}>•</Text>
            <Text style={[s.note, { flex: 1 }]}>{line}</Text>
          </View>
        ))}
      </View>
    </>
  );
  if (!wide) return table;
  return (
    <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <View style={{ flex: 1, gap: 8, minWidth: 0 }}>{table}</View>
      <View style={{ width: 400, ...(Platform.OS === "web" ? ({ position: "sticky", top: 12 } as object) : {}) }}>
        <MicroExpanded data={data} nutrient={sel} onClose={() => setSel(null)} onContrib={onPick} c={c} s={s} />
      </View>
    </View>
  );
}

/** Coluna da direita (layout largo): o gráfico do nutriente escolhido, por dia, com a média e a meta. */
function MicroExpanded({
  data,
  nutrient,
  onClose,
  onContrib,
  c,
  s,
}: {
  data: ProgressResponse;
  nutrient: ReportNutrient | null;
  onClose: () => void;
  onContrib: (key: ReportNutrient) => void;
  c: Palette;
  s: Styles;
}) {
  if (!nutrient)
    return (
      <View style={[s.card, { alignItems: "center", paddingVertical: 40 }]}>
        <Text style={{ color: c.textMuted, fontSize: 14, textAlign: "center" }}>Escolha um nutriente na tabela para ver o gráfico dele ampliado.</Text>
      </View>
    );
  const { summary, rows } = data;
  const ref = MICRO_REFERENCES.find((r) => r.key === nutrient);
  const info = NUTRIENT_INFO[nutrient];
  const avg = summary.avg[nutrient];
  const goal = ref ? ref.goal(summary.goals.kcal) : null;
  const values = rows.map((r) => ({ label: `${r.start.slice(8, 10)}/${r.start.slice(5, 7)}`, v: r.daysLogged ? r.avg[nutrient] : null, goal: ref ? ref.goal(r.goals.kcal) : null }));
  const top = Math.max(...values.map((x) => Math.max(x.v ?? 0, x.goal ?? 0))) * 1.1 || 1;
  const H = 180;
  return (
    <View style={s.card}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 16, fontWeight: "700", color: c.text }}>{info.name}</Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fechar gráfico ampliado" hitSlop={10}>
          <Text style={{ fontSize: 20, color: c.textMuted }}>×</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: 16 }}>
        <View>
          <Text style={s.muted}>Média</Text>
          <Text style={{ fontSize: 18, fontWeight: "700", color: c.text }}>{summary.daysLogged ? fmtNutrient(nutrient, avg) : "—"}</Text>
        </View>
        <View>
          <Text style={s.muted}>{ref ? (ref.kind === "max" ? "Meta (máximo)" : "Meta (mínimo)") : "Meta"}</Text>
          <Text style={{ fontSize: 18, fontWeight: "700", color: c.text }}>{goal != null ? fmtNutrient(nutrient, goal) : "—"}</Text>
        </View>
      </View>
      <View style={{ height: H + 34, flexDirection: "row", alignItems: "flex-end", gap: 4, paddingTop: 14 }}>
        {values.map((x, i) => {
          const bad = ref != null && x.v != null && x.goal != null && outOfReference(x.v, x.goal, ref.kind);
          return (
            <View key={i} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
              {x.v != null && <Text style={{ fontSize: 10, color: c.textMuted, marginBottom: 2 }} numberOfLines={1}>{fmtNutrient(nutrient, x.v)}</Text>}
              <View style={{ width: "100%", maxWidth: 28, height: H, borderRadius: 5, overflow: "hidden", justifyContent: "flex-end", backgroundColor: c.surfaceAlt }}>
                {x.v != null && (
                  <View
                    style={{
                      width: "100%",
                      height: Math.max(3, Math.round(Math.min(1, x.v / top) * H)),
                      borderRadius: 5,
                      overflow: "hidden",
                      backgroundColor: ref && x.goal != null ? (bad ? c.chartOver : c.chartOk) : c.chartUnder,
                    }}
                  >
                    {bad && <HatchFill c={c} stripe={2} />}
                  </View>
                )}
                {x.goal != null && <View style={{ position: "absolute", left: 0, right: 0, bottom: Math.round(Math.min(1, x.goal / top) * H), height: 0, borderTopWidth: 1.5, borderTopColor: c.text, borderStyle: "dashed" }} />}
              </View>
              <Text style={{ fontSize: 10, color: c.textMuted, marginTop: 3 }} numberOfLines={1}>{x.label}</Text>
            </View>
          );
        })}
      </View>
      <Text style={s.muted}>Linha tracejada = meta do dia. {goal == null ? "Este nutriente não tem meta de referência." : ""}</Text>
      <Button label="Quem mais contribuiu" kind="link" onPress={() => onContrib(nutrient)} />
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { backgroundColor: c.surface, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4, gap: 8 },
    title: { fontSize: 22, fontWeight: "700", color: c.text },
    nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    rangeBtn: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
    rangeText: { fontSize: 15, fontWeight: "600", color: c.text },
    body: { padding: 12, gap: 8, paddingBottom: 32 },
    card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 12, gap: 10 },
    kcalBig: { color: c.text, fontSize: 22, fontWeight: "700" },
    kcalGoal: { color: c.textMuted, fontSize: 14, fontWeight: "500" },
    muted: { color: c.textMuted, fontSize: 12, fontWeight: "400" },
    chartRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingHorizontal: 8, borderRadius: 8, minHeight: 32 },
    columnBtn: { flex: 1, alignItems: "center", borderWidth: 1.5, borderRadius: 14, paddingVertical: 4, paddingHorizontal: 2 },
    columnTitle: { flex: 1, fontSize: 11, fontWeight: "600", color: c.textSubtle },
    track: { flex: 1, height: 8, borderRadius: 4 },
    details: { gap: 6, borderTopWidth: 1, borderTopColor: c.surfaceAlt, paddingTop: 10 },
    detailsTitle: { fontSize: 13, fontWeight: "600", color: c.text },
    chip: { flex: 1, gap: 1, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 10 },
    legend: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
    legendText: { fontSize: 11, color: c.textMuted },
    microRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 7, borderBottomWidth: 1 },
    microHead: { fontSize: 11, color: c.textMuted },
    microAvg: { width: 70, textAlign: "right" },
    microGoal: { width: 64, textAlign: "right" },
    microChart: { width: 62 },
    calendarLink: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, borderTopWidth: 1, borderTopColor: c.surfaceAlt },
    note: { fontSize: 12, lineHeight: 18, color: c.textMuted, paddingTop: 6 },
  });
