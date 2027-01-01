import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { examLabel, type BodyLog, type BodyMetric } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { kg, logTitle, num, signed, useBodyLogs } from "@/body";
import { BodyChart } from "@/components/BodyChart";
import { BodyPhoto } from "@/components/BodyPhoto";
import { brDate, todayISO } from "@/format";
import { useIsWide } from "@/useAppWidth";
import { usePalette, type Palette } from "@/theme";
import { Button, Card, Icon, Screen, SectionLabel, Sheet, SkeletonChart, SkeletonRows } from "@/ui";
import { NavPressable } from "@/components/NavPressable";

/** Aba Corpo: gráfico dos registros (peso, BF ou massa magra), lista e comparar fotos. */

type Period = "3m" | "6m" | "1y" | "all";
const PERIODS: { value: Period; label: string; months: number | null; phrase: string }[] = [
  { value: "3m", label: "3 meses", months: 3, phrase: "em 3 meses" },
  { value: "6m", label: "6 meses", months: 6, phrase: "em 6 meses" },
  { value: "1y", label: "1 ano", months: 12, phrase: "em 1 ano" },
  { value: "all", label: "Tudo", months: null, phrase: "" },
];

/** "weightKg", "bodyFatPct", "leanMassKg" ou "c:<id>" (medida personalizada). */
type Metric = string;
type MetricInfo = { value: Metric; label: string; name: string; unit: string; deltaUnit: string };
const METRICS: MetricInfo[] = [
  { value: "weightKg", label: "Peso", name: "Peso", unit: " kg", deltaUnit: " kg" },
  { value: "bodyFatPct", label: "BF", name: "BF", unit: "%", deltaUnit: "%" },
  { value: "leanMassKg", label: "Massa", name: "Massa magra", unit: " kg", deltaUnit: " kg" },
];

function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(d, last));
  return date.toISOString().slice(0, 10);
}

const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export default function CorpoScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { user } = useAuth();
  const goal = user?.settings.profile?.goal;
  const customDefs = user?.settings.bodyMetrics ?? [];
  const allMetrics: MetricInfo[] = [
    ...METRICS,
    ...customDefs.map((d) => ({ value: `c:${d.id}`, label: d.label, name: d.label, unit: d.unit ? ` ${d.unit}` : "", deltaUnit: d.unit ? ` ${d.unit}` : "" })),
  ];
  const { logs, error, loading, reload } = useBodyLogs();
  const [metric, setMetric] = useState<Metric>("weightKg");
  const [metricOpen, setMetricOpen] = useState(false);
  const [period, setPeriod] = useState<Period>("3m");

  // Recarrega ao voltar para a aba (registros feitos em outro aparelho, por exemplo).
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const info = allMetrics.find((m) => m.value === metric) ?? METRICS[0]!;
  const isCustom = metric.startsWith("c:");
  const valueOf = (l: BodyLog): number | undefined => (isCustom ? l.custom?.[metric.slice(2)] : (l[metric as BodyMetric] as number | undefined));
  const per = PERIODS.find((p) => p.value === period)!;
  const today = todayISO();
  const asc = useMemo(() => [...(logs ?? [])].reverse(), [logs]);
  const withMetric = asc.filter((l) => valueOf(l) != null);
  const lastDate = asc.length ? asc[asc.length - 1]!.date : today;
  const to = lastDate > today ? lastDate : today;
  const from = per.months ? addMonths(today, -per.months) : (withMetric[0]?.date ?? addMonths(today, -1));
  const points = withMetric.filter((l) => l.date >= from && l.date <= to).map((l) => ({ date: l.date, value: valueOf(l)! }));
  const first = points[0];
  const last = points[points.length - 1];
  const diff = first && last && points.length > 1 ? last.value - first.value : null;
  const good = diff == null || diff === 0 ? null : metric === "bodyFatPct" ? diff < 0 : metric === "leanMassKg" ? diff > 0 : goal === "lose" ? diff < 0 : goal === "gain" ? diff > 0 : null;
  const fmtValue = (v: number) => (metric === "weightKg" ? kg(v) : num(v, 1)) + info.unit;
  const a11y = last
    ? `${info.name} em ${points.length} ${points.length === 1 ? "registro" : "registros"}, de ${fmtValue(first!.value)} em ${dm(first!.date)} a ${fmtValue(last.value)} em ${dm(last.date)}`
    : `Sem registros de ${info.name} no período`;

  const wide = useIsWide();
  return (
    <>
      <Screen
        title="Corpo"
        right={
          <NavPressable href={"/body/new"} accessibilityRole="button" style={s.addBtn}>
            <Text style={s.addText}>+ Registro</Text>
          </NavPressable>
        }
      >
        <View style={wide ? { flexDirection: "row", gap: 16, alignItems: "flex-start" } : { gap: 16 }}>
        <View style={{ flex: 1, gap: 16, minWidth: 0 }}>
        <Card style={{ gap: 10 }}>
          <Pressable
            onPress={() => setMetricOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Medida: ${info.label}`}
            accessibilityHint="Escolher outra medida"
            style={({ pressed }) => [s.metricSelect, pressed && { opacity: 0.6 }]}
          >
            <Text style={s.metricSelectText} numberOfLines={1}>{info.label}</Text>
            <Icon name="chevronDown" size={18} color={c.textMuted} />
          </Pressable>
          <View style={s.periods}>
            {PERIODS.map((p) => {
              const on = p.value === period;
              return (
                <Pressable
                  key={p.value}
                  onPress={() => setPeriod(p.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  style={[s.period, on && { borderWidth: 2, borderColor: c.primary }]}
                >
                  <Text style={[s.periodText, on && { color: c.primary, fontWeight: "600" }]}>{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {last ? (
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
              <Text style={s.big}>{fmtValue(last.value)}</Text>
              {diff != null && (
                <Text style={{ fontSize: 13, color: good == null ? c.textMuted : good ? c.positive : c.textMuted }}>
                  {signed(diff)}
                  {info.deltaUnit} {per.months ? per.phrase : `desde ${brDate(first!.date)}`}
                </Text>
              )}
            </View>
          ) : (
            <Text style={s.muted}>
              {logs == null ? " " : withMetric.length ? `Nenhum registro de ${info.name} neste período.` : metric === "weightKg" ? "Nenhum registro ainda. Toque em + Registro para começar." : isCustom ? `Nenhum registro de ${info.name} ainda. Preencha em Outras medidas ao criar um registro.` : `Nenhum registro com ${info.name} ainda (vem dos exames de bioimpedância ou DEXA).`}
            </Text>
          )}
          <BodyChart points={points} from={from} to={to} accessibilityLabel={a11y} />
          <Text style={s.caption}>Cada ponto é um registro, na data real. Dias sem registro não têm ponto.</Text>
        </Card>

        {logs && logs.some((l) => l.photos.length) && (
          <Button kind="secondary" label="Comparar fotos lado a lado" href="/body/compare" />
        )}

        </View>
        <View style={wide ? { width: 420 } : undefined}>
          <SectionLabel>Registros</SectionLabel>
          {logs == null ? (
            error ? (
              <Card style={{ gap: 8 }}>
                <Text style={s.muted}>{error}</Text>
                <Button kind="secondary" label="Tentar de novo" onPress={() => void reload()} busy={loading} />
              </Card>
            ) : (
              <View style={{ gap: 12 }}>
                <SkeletonChart />
                <SkeletonRows count={3} />
              </View>
            )
          ) : logs.length === 0 ? (
            <Card>
              <Text style={s.muted}>Registre o peso (e, se quiser, fotos e exames) para acompanhar a evolução.</Text>
            </Card>
          ) : (
            <View style={s.list}>
              {logs.map((l, i) => (
                <LogRow key={l._id} log={l} last={i === logs.length - 1} c={c} s={s} />
              ))}
            </View>
          )}
        </View>
        </View>
      </Screen>

      <Sheet visible={metricOpen} onClose={() => setMetricOpen(false)} title="Medida">
        <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
          {allMetrics.map((m) => (
            <Pressable
              key={m.value}
              onPress={() => {
                setMetric(m.value);
                setMetricOpen(false);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: metric === m.value }}
              accessibilityLabel={m.label}
              style={s.metricOption}
            >
              <Text style={{ fontSize: 15, color: metric === m.value ? c.primary : c.text, fontWeight: metric === m.value ? "700" : "400" }}>{m.label}</Text>
              {metric === m.value && <Icon name="check" size={18} color={c.primary} />}
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </>
  );
}

function LogRow({ log, last, c, s }: { log: BodyLog; last: boolean; c: Palette; s: Styles }) {
  const photo = log.photos.find((p) => p.pose === "front") ?? log.photos[0];
  const details = [
    examLabel(log.exam, true),
    log.leanMassKg != null ? `massa magra ${num(log.leanMassKg, 1)} kg` : null,
    log.custom && Object.keys(log.custom).length ? `${Object.keys(log.custom).length} ${Object.keys(log.custom).length === 1 ? "medida" : "medidas"}` : null,
    log.photos.length ? `${log.photos.length} ${log.photos.length === 1 ? "foto" : "fotos"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <NavPressable
      href={{ pathname: "/body/[id]", params: { id: log._id } }}
      accessibilityRole="button"
      accessibilityLabel={`Registro de ${brDate(log.date)}`}
      style={({ pressed }) => [s.row, !last && s.rowBorder, pressed && { opacity: 0.6 }]}
    >
      {photo ? (
        <BodyPhoto id={photo.id} style={s.thumb} />
      ) : (
        <View style={[s.thumb, { alignItems: "center", justifyContent: "center" }]}>
          <Text style={{ fontSize: 12, color: c.textSubtle }}>—</Text>
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.rowTitle}>{logTitle(log)}</Text>
        <Text style={s.rowInfo}>{details}</Text>
      </View>
      <Text style={s.rowDate}>{brDate(log.date)}</Text>
    </NavPressable>
  );
}

type Styles = ReturnType<typeof styles>;
const styles = (c: Palette) =>
  StyleSheet.create({
    addBtn: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.primary, justifyContent: "center" },
    addText: { color: c.onPrimary, fontSize: 14, fontWeight: "600" },
    metricSelect: { minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 14, gap: 8 },
    metricSelectText: { flex: 1, fontSize: 15, fontWeight: "600", color: c.text },
    metricOption: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: c.surfaceAlt },
    periods: { flexDirection: "row", gap: 6 },
    period: { flex: 1, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", backgroundColor: c.surface },
    periodText: { fontSize: 12, color: c.textMuted },
    big: { fontSize: 28, fontWeight: "700", color: c.text },
    muted: { fontSize: 13, lineHeight: 19, color: c.textMuted },
    caption: { fontSize: 12, color: c.textMuted },
    list: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 14 },
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, minHeight: 64 },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: c.surfaceAlt },
    thumb: { width: 44, height: 44, borderRadius: 8, backgroundColor: c.surfaceAlt },
    rowTitle: { fontSize: 15, fontWeight: "600", color: c.text },
    rowInfo: { fontSize: 12, color: c.textMuted },
    rowDate: { fontSize: 12, color: c.textMuted },
  });
