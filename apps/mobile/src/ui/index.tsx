import type { Href } from "expo-router";
import { NavPressable } from "@/components/NavPressable";
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Reanimated, { useAnimatedStyle } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsWide } from "@/useAppWidth";
import { usePalette, type Palette } from "@/theme";
import { Icon, type IconName } from "./Icon";
import { ExpandedContext, PanelHandle, usePanelGesture } from "./panelGesture";

export { Icon, type IconName };

/**
 * Componentes de interface compartilhados, no estilo dos wireframes:
 * cards brancos com borda clara, raio 16, alvos de toque de pelo menos 44 px.
 */

const useStyles = <T,>(make: (c: Palette) => T): [T, Palette] => {
  const c = usePalette();
  return [useMemo(() => make(c), [c, make]), c];
};

/**
 * Espaço com a altura do teclado, menos `minus`. Anima na thread de UI
 * (react-native-keyboard-controller), sem re-renderizar a tela: no Android com
 * a tela de ponta a ponta, mudar o layout pelo JS a cada evento do teclado
 * fazia o campo perder a primeira tecla digitada.
 */
export function KeyboardSpacer({ minus = 0 }: { minus?: number }) {
  const { height } = useReanimatedKeyboardAnimation();
  const style = useAnimatedStyle(() => ({ height: Math.max(0, -height.value - minus) }));
  return <Reanimated.View style={style} />;
}

/** Tela de aba: título grande no topo, conteúdo rolável e área segura. */
export function Screen({ title, right, children, scroll = true }: { title: string; right?: ReactNode; children: ReactNode; scroll?: boolean }) {
  const [s] = useStyles(screenStyles);
  return (
    <SafeAreaView edges={["top"]} style={s.root}>
      <View style={s.header}>
        <Text style={s.title} accessibilityRole="header">
          {title}
        </Text>
        {right}
      </View>
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
          {children}
          <KeyboardSpacer />
        </ScrollView>
      ) : <View style={[s.body, { flex: 1 }]}>{children}</View>}
    </SafeAreaView>
  );
}
const screenStyles = (c: Palette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: c.background },
    header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: c.surface },
    title: { fontSize: 22, fontWeight: "700", color: c.text },
    body: { padding: 12, gap: 16 },
  });

export function Card({ children, style, dashed }: { children: ReactNode; style?: StyleProp<ViewStyle>; dashed?: boolean }) {
  const c = usePalette();
  return (
    <View
      style={[
        { backgroundColor: c.surface, borderWidth: 1, borderColor: dashed ? c.borderStrong : c.border, borderStyle: dashed ? "dashed" : "solid", borderRadius: 16, padding: 14 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Rótulo de seção acima de um grupo de linhas ("Diário", "App", "Dados"…). */
export function SectionLabel({ children }: { children: ReactNode }) {
  const c = usePalette();
  return <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted, paddingHorizontal: 4, marginBottom: 6 }}>{children}</Text>;
}

/** Grupo de linhas dentro de um card (como em Ajustes). */
export function ListGroup({ children }: { children: ReactNode }) {
  const c = usePalette();
  return <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 14 }}>{children}</View>;
}

export function ListRow({
  label,
  hint,
  value,
  onPress,
  href,
  last,
  disabled,
  valueColor,
  dot,
}: {
  label: string;
  hint?: string;
  value?: string;
  onPress?: () => void;
  /** Tela de destino: na web a linha vira um link (botão do meio e Ctrl+clique abrem em outra aba). */
  href?: Href;
  last?: boolean;
  disabled?: boolean;
  valueColor?: string;
  /** Ponto vermelho de "tem novidade" ao lado do nome. */
  dot?: boolean;
}) {
  const c = usePalette();
  const clickable = !!onPress || href !== undefined;
  return (
    <NavPressable
      href={disabled ? undefined : href}
      onPress={onPress}
      disabled={disabled || !clickable}
      accessibilityRole={clickable ? "button" : undefined}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        minHeight: 52,
        gap: 8,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: c.surfaceAlt,
        opacity: disabled ? 0.5 : pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flex: 1, paddingVertical: 8, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ fontSize: 15, color: c.text }}>{label}</Text>
          {dot && <View accessibilityLabel="Novidade" style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.negative }} />}
        </View>
        {hint && <Text style={{ fontSize: 12, color: c.textMuted }}>{hint}</Text>}
      </View>
      {value != null && <Text style={{ fontSize: 13, color: valueColor ?? c.textMuted, fontWeight: valueColor ? "600" : "400" }}>{value}</Text>}
      {clickable && !disabled && <Icon name="chevronRight" size={16} color={c.borderStrong} />}
    </NavPressable>
  );
}

type ButtonKind = "primary" | "secondary" | "danger" | "link";
export function Button({
  label,
  onPress,
  href,
  kind = "primary",
  busy,
  disabled,
  style,
  immediate,
}: {
  label: string;
  onPress?: () => void;
  /** Tela de destino (no lugar de `onPress`): na web o botão vira um link e abre em outra aba com o botão do meio. */
  href?: Href;
  /** Age ao encostar o dedo, não ao soltar: em painéis com teclado aberto o painel se mexe quando o teclado fecha e o toque se perdia. */
  immediate?: boolean;
  kind?: ButtonKind;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = usePalette();
  const box: ViewStyle =
    kind === "primary"
      ? { backgroundColor: c.primary, minHeight: 52, borderRadius: 14 }
      : kind === "link"
        ? { minHeight: 44 }
        : { backgroundColor: c.surface, borderWidth: 1, borderColor: kind === "danger" ? c.negativeSoft : c.border, minHeight: 48, borderRadius: 12 };
  const color = kind === "primary" ? c.onPrimary : kind === "danger" ? c.negative : kind === "link" ? c.primary : c.text;
  return (
    <NavPressable
      href={disabled || busy ? undefined : href}
      onPress={immediate ? undefined : onPress}
      onPressIn={immediate ? onPress : undefined}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      style={({ pressed }) => [{ alignItems: "center", justifyContent: "center", paddingHorizontal: 16, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }, box, style]}
    >
      {busy ? <ActivityIndicator color={color} /> : <Text style={{ color, fontSize: kind === "primary" ? 16 : 15, fontWeight: "600" }}>{label}</Text>}
    </NavPressable>
  );
}

/** Etiqueta selecionável (borda azul de 2 px quando marcada). */
export function Chip({ label, selected, onPress, compact }: { label: string; selected?: boolean; onPress?: () => void; compact?: boolean }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      hitSlop={compact ? 6 : undefined}
      style={{
        // Altura fixa e borda sempre de 2 px (só a cor muda): a etiqueta selecionada não
        // cresce nem fica cortada por baixo dentro de listas e rolagens.
        height: compact ? 32 : 38,
        paddingHorizontal: compact ? 8 : 12,
        borderRadius: 19,
        justifyContent: "center",
        backgroundColor: c.surface,
        borderWidth: 2,
        borderColor: selected ? c.primary : c.border,
      }}
    >
      <Text numberOfLines={1} style={{ fontSize: compact ? 12 : 13, lineHeight: compact ? 16 : 18, includeFontPadding: false, color: selected ? c.primary : c.textMuted, fontWeight: selected ? "600" : "400" }}>{label}</Text>
    </Pressable>
  );
}

/** Etiqueta só informativa (fundo cinza, sem borda). */
/** Forma cinza com um pulso suave, no lugar do conteúdo que ainda está carregando (mesmo tamanho do conteúdo real). */
export function Skeleton({ w = "100%", h = 12, r = 6, style }: { w?: number | `${number}%`; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View accessible={false} style={[{ width: w, height: h, borderRadius: r, backgroundColor: c.border, opacity: pulse }, style]} />;
}

/** Linhas de lista carregando: nome, origem e calorias, como uma linha de item. */
export function SkeletonRows({ count = 4 }: { count?: number }) {
  return (
    <View accessibilityLabel="Carregando" accessibilityRole="progressbar" style={{ gap: 14, paddingVertical: 8 }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ gap: 6 }}>
          <Skeleton w="62%" h={14} />
          <Skeleton w="40%" h={10} />
          <Skeleton w="78%" h={10} />
        </View>
      ))}
    </View>
  );
}

/** Cartão com números carregando (resumos e médias). */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  const c = usePalette();
  return (
    <View accessibilityLabel="Carregando" accessibilityRole="progressbar" style={{ borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 16, gap: 10 }}>
      <Skeleton w="42%" h={26} r={8} />
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} w={i % 2 ? "70%" : "100%"} h={10} />
      ))}
    </View>
  );
}

/** Anel do gráfico de macros carregando: um círculo pulsando com o miolo vazado. */
export function SkeletonRing({ size = 128 }: { size?: number }) {
  const c = usePalette();
  const hole = Math.round(size * 0.6);
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Skeleton w={size} h={size} r={size / 2} />
      <View style={{ position: "absolute", width: hole, height: hole, borderRadius: hole / 2, backgroundColor: c.surface }} />
    </View>
  );
}

/**
 * Tela de alimento ou receita carregando, com o desenho de verdade: cartão do nome, cartão de
 * calorias e macros (quatro campos à esquerda e o anel à direita) e um cartão de linhas.
 */
export function SkeletonItemScreen() {
  const c = usePalette();
  const card = { borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 16, gap: 12, backgroundColor: c.surface } as const;
  return (
    <View accessibilityLabel="Carregando" accessibilityRole="progressbar" style={{ gap: 12 }}>
      <View style={card}>
        <Skeleton w="64%" h={20} r={8} />
        <Skeleton w="38%" h={10} />
      </View>
      <View style={card}>
        <Skeleton w="46%" h={14} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 164, gap: 6 }}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Skeleton w={58} h={10} />
                <Skeleton w={94} h={40} r={10} />
              </View>
            ))}
          </View>
          <View style={{ flex: 1, alignItems: "center" }}>
            <SkeletonRing />
          </View>
        </View>
      </View>
      <View style={card}>
        <Skeleton w="40%" h={14} />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} w={i % 2 ? "72%" : "100%"} h={10} />
        ))}
      </View>
    </View>
  );
}

/** Colunas de gráfico carregando. */
export function SkeletonChart({ h = 110 }: { h?: number }) {
  return (
    <View accessibilityLabel="Carregando" accessibilityRole="progressbar" style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, height: h }}>
      {[0.4, 0.7, 0.55, 0.85, 0.6, 0.75, 0.45].map((f, i) => (
        <Skeleton key={i} w="11%" h={h * f} r={6} />
      ))}
    </View>
  );
}

export function Tag({
  label,
  tone = "neutral",
  icon,
}: {
  label: string;
  tone?: "neutral" | "positive" | "negative" | "warning" | "info";
  icon?: IconName;
}) {
  const c = usePalette();
  const bg = { neutral: c.surfaceAlt, positive: c.positiveSoft, negative: c.negativeSoft, warning: c.warningSoft, info: c.primarySoft }[tone];
  const fg = { neutral: c.textMuted, positive: c.positive, negative: c.negative, warning: c.warning, info: c.primary }[tone];
  return (
    <View
      style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, flexDirection: "row", alignItems: "center", gap: 4 }}
    >
      {icon && <Icon name={icon} size={12} color={fg} />}
      <Text style={{ fontSize: 12, color: fg, fontWeight: icon ? "700" : "400" }}>{label}</Text>
    </View>
  );
}

export function Radio({ label, hint, selected, onPress }: { label: string; hint?: string; selected: boolean; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, borderTopWidth: 1, borderTopColor: c.surfaceAlt }}
    >
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: selected ? 6 : 2, borderColor: selected ? c.primary : c.borderStrong }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 15, color: c.text }}>{label}</Text>
        {selected && hint && <Text style={{ fontSize: 12, color: c.textMuted }}>{hint}</Text>}
      </View>
    </Pressable>
  );
}

/** Controle segmentado (ex.: "Calorias e macros | Micronutrientes"). */
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", backgroundColor: c.surfaceAlt, borderRadius: 12, padding: 4 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={{ flex: 1, minHeight: 38, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.surface : "transparent" }}
          >
            <Text style={{ fontSize: 13, color: on ? c.text : c.textMuted, fontWeight: on ? "600" : "400" }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Painel que sobe de baixo, com o fundo escurecido. Toque fora fecha. */
/** Posição de um botão na janela (de measureInWindow), para o Sheet abrir como janela flutuante ao lado dele. */
export type Anchor = { x: number; y: number; w: number; h: number };

/** Posição do botão tocado (web), a partir do evento do toque: serve de `anchor` do Sheet. No celular devolve null. */
export function anchorFromEvent(e: unknown): Anchor | null {
  if (Platform.OS !== "web") return null;
  const el = (e as { currentTarget?: { getBoundingClientRect?: () => { left: number; top: number; width: number; height: number } } } | undefined)?.currentTarget;
  const r = el?.getBoundingClientRect?.();
  return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}

/**
 * Toque no espaço vazio do painel recolhe o teclado. Na web o clique num campo de texto também sobe até aqui e
 * tirava o foco do campo logo depois de focá-lo (o valor selecionava e deselecionava, sem cursor): campos ficam de fora.
 */
function dismissKeyboardUnlessField(e?: { target?: unknown }) {
  const t = e?.target as { tagName?: string; isContentEditable?: boolean } | undefined;
  if (Platform.OS === "web" && t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
  Keyboard.dismiss();
}

export function Sheet({ visible, onClose, title, children, anchor }: { visible: boolean; onClose: () => void; title?: string; children: ReactNode; anchor?: Anchor | null }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const wide = useIsWide();
  const { width: windowWidth } = useWindowDimensions();
  const content = (
    <>
      {title && <Text style={{ fontSize: 18, fontWeight: "700", color: c.text, paddingVertical: 6 }}>{title}</Text>}
      {/* "always": com o teclado aberto, o primeiro toque num botão do painel age na hora (com "handled" o toque só fechava o teclado e era preciso tocar de novo).
          O toque num espaço vazio continua recolhendo o teclado: o fundo é um Pressable que o fecha, e botões e campos filhos ficam com o próprio toque. */}
      <ScrollView keyboardShouldPersistTaps="always" contentContainerStyle={{ gap: 4 }} style={{ flexGrow: 0, flexShrink: 1 }}>
        <Pressable onPress={dismissKeyboardUnlessField} accessible={false} android_ripple={null} style={{ gap: 4 }}>
          {children}
        </Pressable>
      </ScrollView>
    </>
  );
  // Layout largo com âncora (ex.: o "…" de um painel): janela flutuante ao lado do botão, sem cobrir o painel.
  if (wide && anchor) {
    const cardW = Math.min(340, windowWidth - 24);
    const left = Math.max(12, Math.min(windowWidth - cardW - 12, anchor.x + anchor.w - cardW));
    const top = anchor.y + anchor.h + 6;
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fechar" />
        <View style={{ position: "absolute", left, top, width: cardW, maxHeight: windowHeight - top - 12, backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.border, paddingHorizontal: 14, paddingVertical: 10, ...({ boxShadow: "0 8px 28px rgba(0,0,0,0.28)" } as object) }}>
          {content}
        </View>
      </Modal>
    );
  }
  // Layout largo (web ≥ 900 px): janela centralizada de 520 px, como nos desenhos, em vez de painel esticado embaixo.
  if (wide) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} onPress={onClose} accessibilityLabel="Fechar" />
          <View style={{ width: "100%", maxWidth: 520, maxHeight: windowHeight - 48, backgroundColor: c.surface, borderRadius: 20, paddingHorizontal: 20, paddingVertical: 16 }}>
            {content}
          </View>
        </View>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: c.overlay }} onPress={onClose} accessibilityLabel="Fechar" />
      <SheetBody onClose={onClose} style={{
          backgroundColor: c.surface,
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          paddingHorizontal: 20,
          paddingTop: 10,
          paddingBottom: 20 + insets.bottom,
          maxHeight: windowHeight - insets.top - 24,
        }}>
        {content}
        {/* Teclado aberto: o painel sobe acima dele. */}
        <KeyboardSpacer minus={8 + insets.bottom} />
      </SheetBody>
    </Modal>
  );
}

export type SelectOption<T extends string> = { value: T; label: string };

/**
 * Select simples: campo com "▾" que mostra a escolha atual. Na web abre o seletor nativo do navegador;
 * no app abre uma lista de opções (uma por linha, sem chips). `pill` deixa o campo arredondado
 * (usado ao lado de outros botões, como em "Almoço ▾ de Hoje ▾").
 */
export function Select<T extends string>({
  options,
  value,
  onChange,
  label,
  title,
  placeholder,
  pill,
  disabled,
}: {
  options: SelectOption<T>[];
  value: T | null | undefined;
  onChange: (v: T) => void;
  /** Nome do campo, para leitores de tela. */
  label: string;
  /** Título da lista no app (padrão: o nome do campo). */
  title?: string;
  placeholder?: string;
  pill?: boolean;
  disabled?: boolean;
}) {
  const c = usePalette();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  const text = current?.label ?? placeholder ?? "Escolher";
  const box = {
    minHeight: 44,
    flex: pill ? 1 : undefined,
    minWidth: 0,
    paddingHorizontal: pill ? 16 : 12,
    borderRadius: pill ? 999 : 10,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    opacity: disabled ? 0.5 : 1,
  };
  const textStyle = { color: current ? c.text : c.textMuted, fontSize: 15, flexShrink: 1 };
  if (Platform.OS === "web") {
    return (
      <View style={box}>
        <Text style={textStyle} numberOfLines={1}>{text}</Text>
        <Text style={{ color: c.textMuted, fontSize: 12 }}>▾</Text>
        {createElement("select", {
          value: value ?? "",
          disabled,
          "aria-label": label,
          onChange: (e: { target: { value: string } }) => onChange(e.target.value as T),
          style: { position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer", fontSize: 16 },
          children: [
            !current && createElement("option", { key: "_", value: "", disabled: true }, placeholder ?? "Escolher"),
            ...options.map((o) => createElement("option", { key: o.value, value: o.value }, o.label)),
          ],
        })}
      </View>
    );
  }
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${text} ▾`}
        accessibilityHint={label}
        style={({ pressed }) => ({ ...box, opacity: pressed ? 0.6 : box.opacity })}
      >
        <Text style={textStyle} numberOfLines={1}>{text}</Text>
        <Text style={{ color: c.textMuted, fontSize: 12 }}>▾</Text>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={title ?? label}>
        {options.map((o) => (
          <Radio
            key={o.value}
            label={o.label}
            selected={o.value === value}
            onPress={() => {
              onChange(o.value);
              setOpen(false);
            }}
          />
        ))}
      </Sheet>
    </>
  );
}

/** Corpo animado dos painéis: a alça fecha ao arrastar para baixo. */
function SheetBody({ onClose, style, children }: { onClose: () => void; style: object; children: ReactNode }) {
  const { translateY, expanded, handleProps } = usePanelGesture(onClose);
  return (
    <Animated.View style={[style, { transform: [{ translateY }] }]}>
      <PanelHandle handleProps={handleProps} />
      <ExpandedContext.Provider value={expanded}>{children}</ExpandedContext.Provider>
    </Animated.View>
  );
}

/**
 * Botão "i" (contorno cinza) que mostra um balão com a explicação. O balão abre numa camada por cima de
 * tudo (Modal), perto do botão: dentro do cartão ele ficava por baixo do cartão seguinte e cortado.
 */
export function InfoTip({ text, label }: { text: string; label: string }) {
  const c = usePalette();
  const { width: windowWidth } = useWindowDimensions();
  const button = useRef<View>(null);
  const [at, setAt] = useState<{ top: number; left?: number; right?: number } | null>(null);
  const open = () =>
    button.current?.measureInWindow((x, y, w, h) => {
      // Botão na metade esquerda da tela: o balão cresce para a direita; senão, para a esquerda (nunca fora da tela).
      const leftHalf = x + w / 2 < windowWidth / 2;
      setAt(leftHalf ? { top: y + h + 4, left: Math.max(8, x) } : { top: y + h + 4, right: Math.max(8, windowWidth - (x + w)) });
    });
  return (
    <View>
      <Pressable ref={button} onPress={open} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}>
        <Icon name="info" size={16} color={c.textSubtle} />
      </Pressable>
      <Modal visible={!!at} transparent animationType="fade" onRequestClose={() => setAt(null)} statusBarTranslucent>
        <Pressable style={{ flex: 1 }} onPress={() => setAt(null)} accessibilityLabel="Fechar explicação">
          {at && (
            <View style={{ position: "absolute", top: at.top, left: at.left, right: at.right, backgroundColor: c.toast, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, minWidth: 180, maxWidth: windowWidth - 16 }}>
              <Text style={{ color: c.onToast, fontSize: 12, lineHeight: 18 }}>{text}</Text>
            </View>
          )}
        </Pressable>
      </Modal>
    </View>
  );
}

/** Círculo com as iniciais do nome. */
export function Avatar({ name, size, uri }: { name: string; size: number; uri?: string }) {
  const c = usePalette();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.surfaceAlt, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <Text style={{ color: c.textMuted, fontWeight: "700", fontSize: size * 0.36 }}>{initials}</Text>
      {/* Foto da conta Google por cima das iniciais; se não carregar (sem rede), ficam as iniciais. */}
      {uri && !failed && <Image source={{ uri }} onError={() => setFailed(true)} accessibilityIgnoresInvertColors style={{ position: "absolute", width: size, height: size }} />}
    </View>
  );
}

/** Tela temporária de uma aba que chega numa próxima entrega. */
export function ComingSoon({ title, items }: { title: string; items: string[] }) {
  const c = usePalette();
  return (
    <Card dashed style={{ gap: 8 }}>
      <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>{title}</Text>
      {items.map((t) => (
        <Text key={t} style={{ fontSize: 13, lineHeight: 19, color: c.textMuted }}>
          • {t}
        </Text>
      ))}
    </Card>
  );
}

// ---------- Aviso na parte de baixo, com ação opcional (ex.: "Desfazer") ----------

interface ToastOptions {
  message: string;
  action?: { label: string; onPress: () => void };
  /** Duração em ms (padrão 5 s; 8 s com botão de ação). */
  duration?: number;
  /** "error": na tela larga fica fixo até fechar (no celular segue o tempo normal). */
  kind?: "error";
}
const ToastContext = createContext<(t: ToastOptions) => void>(() => {});

export const useToast = () => useContext(ToastContext);

/** Quantos pop-ups aparecem ao mesmo tempo na tela larga; o mais antigo sai quando chega mais um. */
const MAX_POPUPS = 3;
interface PopupItem extends ToastOptions {
  id: number;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  const wideRef = useRef(wide);
  wideRef.current = wide;
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const [popups, setPopups] = useState<PopupItem[]>([]);
  const nextId = useRef(1);
  const opacity = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => setToast(null));
  }, [opacity]);

  const show = useCallback(
    (t: ToastOptions) => {
      if (wideRef.current) {
        setPopups((list) => [...list, { ...t, id: nextId.current++ }].slice(-MAX_POPUPS));
        return;
      }
      if (timer.current) clearTimeout(timer.current);
      setToast(t);
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();
      timer.current = setTimeout(hide, t.duration ?? 5000);
    },
    [opacity, hide],
  );
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const closePopup = useCallback((id: number) => setPopups((list) => list.filter((p) => p.id !== id)), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {wide && popups.length > 0 && (
        <View pointerEvents="box-none" style={{ position: "absolute", top: 68, right: 16, width: 360, gap: 8 }}>
          {popups.map((p) => (
            <Popup key={p.id} item={p} onClose={closePopup} />
          ))}
        </View>
      )}
      {!wide && toast && (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={{
            position: "absolute",
            left: 12,
            right: 12,
            bottom: insets.bottom + 72,
            opacity,
            backgroundColor: c.toast,
            borderRadius: 12,
            minHeight: 52,
            paddingLeft: 16,
            paddingRight: 8,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text style={{ color: c.onToast, fontSize: 14, flex: 1 }}>{toast.message}</Text>
          {toast.action && (
            <Pressable
              onPress={() => {
                toast.action!.onPress();
                hide();
              }}
              accessibilityRole="button"
              style={{ minHeight: 44, paddingHorizontal: 12, justifyContent: "center" }}
            >
              <Text style={{ color: c.toastAction, fontSize: 14, fontWeight: "700" }}>{toast.action.label}</Text>
            </Pressable>
          )}
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

/** Pop-up de aviso da tela larga: barra de progresso que diminui, X e sumiço automático (erros ficam até fechar). */
function Popup({ item, onClose }: { item: PopupItem; onClose: (id: number) => void }) {
  const c = usePalette();
  const sticky = item.kind === "error";
  const total = item.duration ?? (item.action ? 8000 : 5000);
  const progress = useRef(new Animated.Value(1)).current;
  const left = useRef(total);
  const startedAt = useRef(0);

  const run = useCallback(() => {
    startedAt.current = Date.now();
    Animated.timing(progress, { toValue: 0, duration: left.current, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
      if (finished) onClose(item.id);
    });
  }, [progress, item.id, onClose]);
  useEffect(() => {
    if (!sticky) run();
    return () => progress.stopAnimation();
  }, [sticky, run, progress]);

  const pause = () => {
    if (sticky) return;
    progress.stopAnimation();
    left.current = Math.max(500, left.current - (Date.now() - startedAt.current));
  };
  const resume = () => {
    if (!sticky) run();
  };

  return (
    <Pressable
      onHoverIn={pause}
      onHoverOut={resume}
      accessible={false}
      style={{ backgroundColor: c.toast, borderRadius: 12, borderWidth: 1, borderColor: sticky ? c.negative : c.border, overflow: "hidden", shadowColor: "#000", shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }}
    >
      <View accessibilityLiveRegion={sticky ? "assertive" : "polite"} accessibilityRole={sticky ? "alert" : undefined} style={{ flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 6, paddingVertical: 6, minHeight: 48, paddingBottom: 9 }}>
        <Text style={{ color: c.onToast, fontSize: 14, flex: 1, paddingVertical: 6 }}>{item.message}</Text>
        {item.action && (
          <Pressable
            onPress={() => {
              item.action!.onPress();
              onClose(item.id);
            }}
            accessibilityRole="button"
            style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: "center" }}
          >
            <Text style={{ color: c.toastAction, fontSize: 14, fontWeight: "700" }}>{item.action.label}</Text>
          </Pressable>
        )}
        <Pressable onPress={() => onClose(item.id)} accessibilityRole="button" accessibilityLabel="Fechar aviso" style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 8 }}>
          <Text style={{ color: c.onToast, opacity: 0.7, fontSize: 20, lineHeight: 22 }}>×</Text>
        </Pressable>
      </View>
      {!sticky && <Animated.View style={{ position: "absolute", left: 0, bottom: 0, height: 3, backgroundColor: c.toastAction, width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }} />}
    </Pressable>
  );
}

/** Props só da web para o Switch: sem isso o react-native-web pinta o botão de verde-água quando ligado. */
export const webSwitch = { activeThumbColor: "#fff" } as object;
