import Svg, { Circle, Path, Rect } from "react-native-svg";

/** Ícones de traço (24×24), desenhados nos wireframes. */
export type IconName =
  | "diario"
  | "progresso"
  | "corpo"
  | "itens"
  | "ajustes"
  | "info"
  | "chevronRight"
  | "chevronLeft"
  | "close"
  | "check";

export function Icon({ name, size = 24, color, strokeWidth = 2 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  const p = { stroke: color, strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === "diario" && (
        <>
          <Circle cx={13} cy={12} r={7} {...p} />
          <Circle cx={13} cy={12} r={3.5} {...p} />
          <Path d="M3 4v5a1.5 1.5 0 0 0 3 0V4M4.5 9v11" {...p} />
          <Path d="M22 4c-1.5 1-2 3-2 6h2v10" {...p} />
        </>
      )}
      {name === "progresso" && (
        <>
          <Path d="M4 20h17" {...p} />
          <Path d="M6 16v-3M10.5 16v-6M15 16v-4M19.5 16V8" {...p} />
          <Path d="M5 9l5-4 4 3 6-5M16 3h4v4" {...p} />
        </>
      )}
      {name === "corpo" && (
        <>
          <Rect x={3} y={3} width={18} height={18} rx={4} {...p} />
          <Path d="M7.5 10a5 5 0 0 1 9 0" {...p} />
          <Path d="M12 10.5l1.5-2.5" {...p} />
          <Path d="M8 16h8" {...p} />
        </>
      )}
      {name === "itens" && (
        <>
          <Path d="M12 7c-2-1.5-7-1.5-7 4.5C5 17 8 21 10 21c1 0 1.3-.6 2-.6s1 .6 2 .6c2 0 5-4 5-9.5C19 5.5 14 5.5 12 7z" {...p} />
          <Path d="M12 7c0-2 1-3.5 3-4" {...p} />
        </>
      )}
      {name === "ajustes" && (
        <>
          <Path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" {...p} />
          <Circle cx={15} cy={6} r={2} {...p} />
          <Circle cx={9} cy={12} r={2} {...p} />
          <Circle cx={17} cy={18} r={2} {...p} />
        </>
      )}
      {name === "info" && (
        <>
          <Circle cx={12} cy={12} r={10} {...p} />
          <Path d="M12 11v6" {...p} />
          <Path d="M12 7.5h.01" {...p} strokeWidth={strokeWidth * 1.3} />
        </>
      )}
      {name === "chevronRight" && <Path d="M9 6l6 6-6 6" {...p} />}
      {name === "chevronLeft" && <Path d="M15 6l-6 6 6 6" {...p} />}
      {name === "close" && <Path d="M6 6l12 12M18 6L6 18" {...p} />}
      {name === "check" && <Path d="M5 12l5 5 9-10" {...p} />}
    </Svg>
  );
}
