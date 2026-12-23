import Svg, { Path } from "react-native-svg";

/** Marca do app: página do diário com uma mordida curva no canto. */
export function Logo({ size = 72, color = "#1d4ed8" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" accessibilityLabel="Fit Happens">
      <Path
        strokeWidth={6}
        d="M34 8H18a8 8 0 0 0-8 8v32a8 8 0 0 0 8 8h28a8 8 0 0 0 8-8V28A5.5 5.5 0 0 1 44 25.3A5.5 5.5 0 0 1 36.7 18A5.5 5.5 0 0 1 34 8z"
      />
      <Path strokeWidth={5} d="M20 32h17M20 43h14" />
    </Svg>
  );
}
