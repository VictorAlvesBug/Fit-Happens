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
  | "chevronDown"
  | "close"
  | "check"
  | "list"
  | "move"
  | "copy"
  | "group"
  | "trash"
  | "lock"
  | "note"
  | "more"
  | "menu"
  | "clock"
  | "star"
  | "starFilled"
  | "barcode"
  | "filter"
  | "plus"
  | "search"
  | "details"
  | "swap"
  | "sort"
  | "save"
  | "camera"
  | "edit"
  | "bolt"
  | "timer"
  | "timerOff"
  | "refresh"
  | "recipe"
  | "food";

export function Icon({ name, size = 24, color, strokeWidth = 2 }: { name: IconName; size?: number; color: string; strokeWidth?: number }) {
  const p = { stroke: color, strokeWidth, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {(name === "diario" || name === "food") && (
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
      {name === "chevronDown" && <Path d="M6 9l6 6 6-6" {...p} />}
      {name === "close" && <Path d="M6 6l12 12M18 6L6 18" {...p} />}
      {name === "details" && (
        <>
          <Path d="M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5" {...p} />
          <Path d="M13 3l4 4v2.5" {...p} />
          <Path d="M8.5 9h3M8.5 13h2" {...p} />
          <Circle cx={16} cy={16} r={3.2} {...p} />
          <Path d="M18.4 18.4L21 21" {...p} />
        </>
      )}
      {name === "plus" && <Path d="M12 5v14M5 12h14" {...p} />}
      {name === "camera" && (
        <>
          <Path d="M4 8h3l2-3h6l2 3h3v11H4z" {...p} />
          <Circle cx={12} cy={13} r={3.5} {...p} />
        </>
      )}
      {name === "check" && <Path d="M5 12l5 5 9-10" {...p} />}
      {name === "timer" && (
        <>
          <Circle cx={12} cy={13} r={8} {...p} />
          <Path d="M12 9v4l2.5 2M9.5 2h5M12 2v3" {...p} />
        </>
      )}
      {name === "timerOff" && (
        <>
          <Circle cx={12} cy={13} r={8} {...p} />
          <Path d="M12 9v4l2.5 2M9.5 2h5M12 2v3" {...p} />
          <Path d="M3 3l18 18" {...p} />
        </>
      )}
      {name === "refresh" && <Path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5" {...p} />}
      {name === "filter" && (
        <>
          <Path d="M4 7h9M19 7h1M4 17h1M11 17h9M4 12h5M15 12h5" {...p} />
          <Circle cx={16} cy={7} r={2.2} {...p} />
          <Circle cx={8} cy={17} r={2.2} {...p} />
          <Circle cx={12} cy={12} r={2.2} {...p} />
        </>
      )}
      {name === "list" && <Path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" {...p} />}
      {name === "move" && <Path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" {...p} />}
      {name === "copy" && (
        <>
          <Rect x={8} y={8} width={12} height={13} rx={2} {...p} />
          <Path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2" {...p} />
        </>
      )}
      {name === "group" && (
        <>
          <Rect x={3} y={3} width={10} height={10} rx={2} {...p} />
          <Rect x={11} y={7} width={10} height={10} rx={2} {...p} />
          <Rect x={6} y={11} width={10} height={10} rx={2} {...p} />
        </>
      )}
      {name === "lock" && <Path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3" {...p} />}
      {name === "trash" && <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" {...p} />}
      {name === "note" && <Path d="M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h6" {...p} />}
      {name === "barcode" && <Path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8M18 8v8" {...p} />}
      {name === "search" && (
        <>
          <Circle cx={11} cy={11} r={6.5} {...p} />
          <Path d="M16 16l4.5 4.5" {...p} />
        </>
      )}
      {name === "sort" && <Path d="M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4" {...p} />}
      {name === "swap" && <Path d="M7 7h12l-3-3M17 17H5l3 3" {...p} />}
      {name === "clock" && (
        <>
          <Circle cx="12" cy="12" r="9" {...p} />
          <Path d="M12 7v5l3 2" {...p} />
        </>
      )}
      {name === "menu" && <Path d="M4 7h16M4 12h16M4 17h16" {...p} />}
      {name === "star" && <Path d="M12 3.5l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.9l6-.9z" {...p} />}
      {name === "starFilled" && <Path d="M12 3.5l2.7 5.5 6 .9-4.4 4.2 1 6-5.3-2.8-5.3 2.8 1-6L3.3 9.9l6-.9z" {...p} fill={color} />}
      {name === "more" && (
        <>
          <Circle cx={5} cy={12} r={1.6} fill={color} />
          <Circle cx={12} cy={12} r={1.6} fill={color} />
          <Circle cx={19} cy={12} r={1.6} fill={color} />
        </>
      )}
      {name === "save" && (
        <>
          <Path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" {...p} />
          <Path d="M17 21v-8H7v8M7 3v5h8" {...p} />
        </>
      )}
      {name === "bolt" && <Path d="M13 3L5 14h6l-1 7 8-11h-6z" {...p} />}
      {name === "recipe" && (
        <>
          <Path d="M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" {...p} />
          <Path d="M14 3v5h5M8.5 12h7M8.5 15.5h7M8.5 19h4" {...p} />
        </>
      )}
      {name === "edit" && <Path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" {...p} />}
    </Svg>
  );
}
