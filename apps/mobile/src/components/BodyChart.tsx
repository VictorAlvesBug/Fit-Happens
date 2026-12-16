import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from "react-native-svg";
import { usePalette } from "@/theme";

/**
 * Gráfico de linha dos registros corporais: um ponto por registro, na data
 * real (dias sem registro não têm ponto; a linha só liga um registro ao
 * próximo). Linhas verticais tracejadas marcam o início de cada semana
 * (segunda) em períodos curtos, ou de cada mês nos longos.
 */

export interface ChartPoint {
  date: string;
  value: number;
}

const HEIGHT = 150;
const LEFT = 34;
const RIGHT = 8;
const TOP = 8;
const BOTTOM = 24;
const DAY = 86400000;

const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fromTime = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Passo "redondo" para o eixo Y (no máximo ~4 divisões). */
function niceStep(range: number): number {
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
  return steps.find((s) => range / s <= 4) ?? 1000;
}

const label = (n: number, step: number) => (step < 1 ? n.toFixed(1).replace(".", ",") : String(Math.round(n)));

export function BodyChart({
  points,
  from,
  to,
  accessibilityLabel,
}: {
  points: ChartPoint[];
  from: string;
  to: string;
  accessibilityLabel: string;
}) {
  const c = usePalette();
  const [width, setWidth] = useState(0);
  const crossesYear = from.slice(0, 4) !== to.slice(0, 4);

  const t0 = toTime(from);
  const t1 = Math.max(toTime(to), t0 + DAY);
  const plotW = Math.max(1, width - LEFT - RIGHT);
  const plotH = HEIGHT - TOP - BOTTOM;
  const x = (iso: string) => LEFT + ((toTime(iso) - t0) / (t1 - t0)) * plotW;

  const values = points.map((p) => p.value);
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 1;
  const step = niceStep(Math.max(max - min, 0.1));
  let yMin = Math.floor(min / step) * step;
  let yMax = Math.ceil(max / step) * step;
  if (yMax - yMin < step) {
    yMin -= step;
    yMax += step;
  }
  const y = (v: number) => TOP + (1 - (v - yMin) / (yMax - yMin)) * plotH;
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + step / 2; v += step) ticks.push(Number(v.toFixed(2)));

  // Guias verticais: segundas (até ~4 meses) ou dia 1 de cada mês.
  const spanDays = (t1 - t0) / DAY;
  const guides: string[] = [];
  if (spanDays <= 120) {
    const first = new Date(t0);
    const offset = (8 - first.getUTCDay()) % 7; // até a próxima segunda (0 se já é)
    for (let t = t0 + offset * DAY; t <= t1; t += 7 * DAY) guides.push(fromTime(t));
  }
  // Rótulos do eixo X: dia 1 de cada mês (espaçados se forem muitos).
  const months: string[] = [];
  {
    const d = new Date(t0);
    let m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (d.getUTCDate() === 1 ? 0 : 1), 1));
    while (m.getTime() <= t1) {
      months.push(fromTime(m.getTime()));
      m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1));
    }
  }
  const labelW = crossesYear ? 46 : 32;
  const every = Math.max(1, Math.ceil((months.length * labelW) / Math.max(plotW, 1)));
  const xLabels = months.filter((_, i) => i % every === 0);
  if (spanDays > 120) guides.push(...months);
  if (xLabels.length === 0) xLabels.push(from);
  const dateLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}${crossesYear ? `/${iso.slice(2, 4)}` : ""}`;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT }} accessible accessibilityLabel={accessibilityLabel}>
      {width > 0 && (
        <Svg width={width} height={HEIGHT}>
          {ticks.map((v) => (
            <G key={`y${v}`}>
              <Line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} stroke={c.surfaceAlt} strokeWidth={1} />
              <SvgText x={0} y={y(v) + 4} fontSize={10} fill={c.textMuted}>
                {label(v, step)}
              </SvgText>
            </G>
          ))}
          {guides.map((g) => (
            <Line key={`g${g}`} x1={x(g)} x2={x(g)} y1={TOP} y2={TOP + plotH} stroke={c.border} strokeDasharray="2 3" strokeWidth={1} />
          ))}
          {xLabels.map((m) => (
            <SvgText key={`x${m}`} x={Math.min(Math.max(x(m) - labelW / 2, LEFT - 12), width - labelW)} y={HEIGHT - 6} fontSize={10} fill={c.textMuted}>
              {dateLabel(m)}
            </SvgText>
          ))}
          {points.length > 1 && (
            <Polyline points={points.map((p) => `${x(p.date)},${y(p.value)}`).join(" ")} fill="none" stroke={c.text} strokeWidth={2} />
          )}
          {points.map((p) => (
            <Circle key={p.date} cx={x(p.date)} cy={y(p.value)} r={3.5} fill={c.surface} stroke={c.text} strokeWidth={2} />
          ))}
        </Svg>
      )}
    </View>
  );
}
