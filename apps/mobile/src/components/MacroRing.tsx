import { Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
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
  const len = 2 * Math.PI * r;
  let offset = 0;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.border} strokeWidth={stroke} fill="none" />
        {total > 0 &&
          parts.map((p) => {
            const seg = (p.v / total) * len;
            const el = (
              <Circle
                key={p.color}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={p.color}
                strokeWidth={stroke}
                fill="none"
                strokeDasharray={`${seg} ${len - seg}`}
                strokeDashoffset={-offset}
                rotation={-90}
                originX={size / 2}
                originY={size / 2}
              />
            );
            offset += seg;
            return el;
          })}
      </Svg>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: "800" }}>{Math.round(kcal)}</Text>
      <Text style={{ color: c.textMuted, fontSize: 10 }}>kcal</Text>
    </View>
  );
}
