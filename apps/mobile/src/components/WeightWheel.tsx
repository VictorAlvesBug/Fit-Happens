import { memo, useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Platform, Pressable, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { WEIGHT_MAX, WEIGHT_MIN } from "@fit-happens/shared";
import { usePalette, type Palette } from "@/theme";

/**
 * Seletor de peso em roleta vertical (como o do alarme do Android): uma coluna
 * para os quilos e outra para os décimos, com encaixe em cada valor.
 */

const ITEM_H = 44;
const VISIBLE = 5; // linhas visíveis (a do meio é a escolhida)
const PAD = ITEM_H * ((VISIBLE - 1) / 2);

const KILOS = Array.from({ length: WEIGHT_MAX - WEIGHT_MIN }, (_, i) => WEIGHT_MIN + i);
const TENTHS = Array.from({ length: 10 }, (_, i) => i);

/** Divide 82.4 em [82, 4] (arredondando para um décimo). */
export function splitWeight(value: number): [number, number] {
  const tenths = Math.round(value * 10);
  return [Math.floor(tenths / 10), tenths % 10];
}

export function WeightWheel({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const c = usePalette();
  const [kilos, tenths] = splitWeight(value);
  const setKilos = useCallback((k: number) => onChange((k * 10 + tenths) / 10), [onChange, tenths]);
  const setTenths = useCallback((t: number) => onChange((kilos * 10 + t) / 10), [onChange, kilos]);
  return (
    <View style={{ height: ITEM_H * VISIBLE, flexDirection: "row", alignItems: "center", justifyContent: "center" }}>
      {/* Faixa da linha escolhida. */}
      <View
        pointerEvents="none"
        style={{ position: "absolute", left: 0, right: 0, top: PAD, height: ITEM_H, borderRadius: 10, backgroundColor: c.surfaceAlt }}
      />
      <Wheel values={KILOS} selected={kilos} onSelect={setKilos} width={96} label="Quilos" format={String} c={c} />
      <Text style={{ fontSize: 26, fontWeight: "700", color: c.text, marginHorizontal: 2 }}>,</Text>
      <Wheel values={TENTHS} selected={tenths} onSelect={setTenths} width={56} label="Décimos" format={String} c={c} />
      <Text style={{ fontSize: 16, color: c.textMuted, marginLeft: 8 }}>kg</Text>
    </View>
  );
}

const Wheel = memo(function Wheel({
  values,
  selected,
  onSelect,
  width,
  label,
  format,
  c,
}: {
  values: number[];
  selected: number;
  onSelect: (v: number) => void;
  width: number;
  label: string;
  format: (v: number) => string;
  c: Palette;
}) {
  const ref = useRef<FlatList<number>>(null);
  const selectedIndex = Math.max(0, values.indexOf(selected));
  /** Linha no centro enquanto rola (destaque), antes de encaixar. */
  const [center, setCenter] = useState(selectedIndex);
  const scrolling = useRef(false);

  // Valor mudou por fora (digitado, ou ao abrir): leva a roleta até ele.
  useEffect(() => {
    if (scrolling.current) return;
    setCenter(selectedIndex);
    ref.current?.scrollToOffset({ offset: selectedIndex * ITEM_H, animated: false });
  }, [selectedIndex]);

  const indexAt = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    Math.min(values.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.y / ITEM_H)));

  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrolling.current = false;
    const i = indexAt(e);
    setCenter(i);
    if (values[i] !== selected) onSelect(values[i]!);
  };

  // Função estável para os itens memorizados não renderizarem de novo a cada rolagem.
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const select = useCallback((v: number) => onSelectRef.current(v), []);

  // Web (mouse): o FlatList só rola com a roda; o arrastar com o botão pressionado e o encaixe no valor
  // (que no celular o próprio toque faz) são feitos aqui.
  const offsetY = useRef(selectedIndex * ITEM_H);
  const dragStart = useRef(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settleAtOffset = (y: number) => {
    const i = Math.min(values.length - 1, Math.max(0, Math.round(y / ITEM_H)));
    setCenter(i);
    scrolling.current = false;
    if (Math.abs(y - i * ITEM_H) > 1) ref.current?.scrollToOffset({ offset: i * ITEM_H, animated: true });
    if (values[i] !== selected) onSelectRef.current(values[i]!);
  };
  const settleAtOffsetRef = useRef(settleAtOffset);
  settleAtOffsetRef.current = settleAtOffset;
  // Arrastar com o mouse: eventos de ponteiro direto no elemento (o responder do RN não recebe o arrastar do mouse aqui).
  const box = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const el = box.current as unknown as HTMLElement | null;
    if (!el) return;
    let startY = 0;
    let startOffset = 0;
    let active = false;
    let moved = false;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      startY = e.clientY;
      startOffset = offsetY.current;
      active = true;
      moved = false;
    };
    const move = (e: PointerEvent) => {
      if (!active) return;
      const dy = e.clientY - startY;
      if (!moved && Math.abs(dy) < 4) return;
      if (!moved) {
        moved = true;
        scrolling.current = true;
        el.setPointerCapture?.(e.pointerId);
      }
      e.preventDefault();
      const y = Math.min((values.length - 1) * ITEM_H, Math.max(0, startOffset - dy));
      ref.current?.scrollToOffset({ offset: y, animated: false });
    };
    const up = () => {
      if (!active) return;
      active = false;
      if (moved) settleAtOffsetRef.current(offsetY.current);
    };
    // Depois de arrastar, o clique que o navegador gera não deve escolher a linha sob o mouse.
    const click = (e: MouseEvent) => {
      if (moved) {
        e.stopPropagation();
        e.preventDefault();
        moved = false;
      }
    };
    el.style.userSelect = "none";
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("click", click, true);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("click", click, true);
    };
  }, [values]);

  const step = (delta: number) => {
    const i = Math.min(values.length - 1, Math.max(0, selectedIndex + delta));
    onSelect(values[i]!);
  };

  return (
    <View
      ref={box}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(selected) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === "increment" ? 1 : -1)}
      style={{ width, height: ITEM_H * VISIBLE }}
    >
      <FlatList
        ref={ref}
        data={values}
        keyExtractor={String}
        extraData={center}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_H}
        decelerationRate="fast"
        nestedScrollEnabled
        contentContainerStyle={{ paddingVertical: PAD }}
        getItemLayout={(_, index) => ({ length: ITEM_H, offset: PAD + ITEM_H * index, index })}
        initialNumToRender={12}
        windowSize={3}
        onLayout={() => ref.current?.scrollToOffset({ offset: selectedIndex * ITEM_H, animated: false })}
        onScrollBeginDrag={() => (scrolling.current = true)}
        onScroll={(e) => {
          offsetY.current = e.nativeEvent.contentOffset.y;
          setCenter(indexAt(e));
          // Web: a roda do mouse não dispara o fim do impulso; encaixa quando a rolagem para.
          if (Platform.OS === "web" && !scrolling.current) {
            if (settleTimer.current) clearTimeout(settleTimer.current);
            settleTimer.current = setTimeout(() => {
              if (Math.abs(offsetY.current - Math.round(offsetY.current / ITEM_H) * ITEM_H) > 1 || indexAt(e) !== selectedIndex) settleAtOffsetRef.current(offsetY.current);
            }, 140);
          }
        }}
        scrollEventThrottle={32}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={(e) => {
          // Sem impulso (soltou parado), o Android não dispara o fim do impulso.
          const v = e.nativeEvent.velocity?.y ?? 0;
          if (Math.abs(v) < 0.05) settle(e);
        }}
        renderItem={({ item, index }) => (
          <WheelItem value={item} label={format(item)} level={Math.min(2, Math.abs(index - center))} onSelect={select} c={c} />
        )}
      />
    </View>
  );
});

/** Linha da roleta (memorizada: só muda quando o destaque dela muda). */
const WheelItem = memo(function WheelItem({
  value,
  label,
  level,
  onSelect,
  c,
}: {
  value: number;
  label: string;
  level: number;
  onSelect: (v: number) => void;
  c: Palette;
}) {
  return (
    <Pressable
      onPress={() => onSelect(value)}
      importantForAccessibility="no"
      style={{ height: ITEM_H, alignItems: "center", justifyContent: "center" }}
    >
      <Text
        style={{
          fontSize: level === 0 ? 28 : 20,
          fontWeight: level === 0 ? "700" : "400",
          color: level === 0 ? c.text : c.textSubtle,
          opacity: level > 1 ? 0.5 : 1,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
});
