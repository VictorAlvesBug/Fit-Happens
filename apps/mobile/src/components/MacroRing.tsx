import { Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { usePalette } from "@/theme";

/** Cores dos macros no anel: carboidratos, proteínas e gorduras. */
export const MACRO_COLORS = { carbs: "#2563eb", protein: "#16a34a", fat: "#f59e0b" } as const;

/** Anel com as calorias no centro e o peso de cada macro (em kcal) nos arcos. */
export function MacroRing({ kcal, carbs, protein, fat, size = 92, stroke }: { kcal: number; carbs: number; protein: number; fat: number; size?: number; stroke?: number }) {
  const c = usePalette();
  stroke ??= Math.round(size * 0.16); // espessura intermediária: 16% do diâmetro
  const parts = [
    { color: MACRO_COLORS.carbs, v: carbs * 4 },
    { color: MACRO_COLORS.protein, v: protein * 4 },
    { color: MACRO_COLORS.fat, v: fat * 9 },
  ];
  const total = parts.reduce((a, p) => a + p.v, 0);
  const r = (size - stroke) / 2;
  const cx = size / 2;
  // Cada macro é um arco desenhado como Path (sem strokeDasharray, que no Android
  // errava o fim do último arco e o fazia invadir o começo do primeiro).
  const pt = (a: number) => `${cx + r * Math.sin(a)} ${cx - r * Math.cos(a)}`;
  let acc = 0;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={cx} cy={cx} r={r} stroke={c.border} strokeWidth={stroke} fill="none" />
        {total > 0 &&
          parts
            .filter((p) => p.v > 0)
            .map((p) => {
              const a0 = acc;
              acc += (p.v / total) * 2 * Math.PI;
              const a1 = acc;
              if (a1 - a0 >= 2 * Math.PI - 1e-6) return <Circle key={p.color} cx={cx} cy={cx} r={r} stroke={p.color} strokeWidth={stroke} fill="none" />;
              return <Path key={p.color} d={`M ${pt(a0)} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${pt(a1)}`} stroke={p.color} strokeWidth={stroke} fill="none" />;
            })}
      </Svg>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: "800" }}>{Math.round(kcal)}</Text>
      <Text style={{ color: c.textMuted, fontSize: 10 }}>kcal</Text>
    </View>
  );
}
