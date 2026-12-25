import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { PanResponder, Vibration, type View } from "react-native";

/** Tempo segurando a alça antes de o arrasto começar. */
export const HOLD_TO_DRAG_MS = 350;

export type ReorderDrag = {
  /** Índice do item arrastado (na lista original). */
  from: number;
  /** Posição do dedo, relativa ao topo de `rootRef`. */
  y: number;
  /** O espaço se abre antes do item com este índice (a quantidade de itens = no fim). */
  gapBefore: number;
};

/**
 * Reordenar uma lista arrastando pela alça: segurar a alça por um instante, arrastar, soltar.
 * - `rowRef(i)`: ref de cada linha (para medir);
 * - `handleProps(i)`: props da alça (toque + gestos);
 * - `drag`: estado enquanto arrasta (nulo fora do arrasto).
 * Mexer antes do tempo cancela, e a tela pode rolar normalmente.
 */
export function useHoldReorder({ count, rootRef, onMove, scrollBy }: { count: number; rootRef: RefObject<View | null>; onMove: (from: number, to: number) => void; scrollBy?: (dy: number) => void }) {
  const rows = useRef(new Map<number, View | null>());
  const rects = useRef<{ i: number; y1: number; y2: number }[]>([]);
  const rootTop = useRef(0);
  const rootH = useRef(0);
  const scrollRef = useRef(scrollBy);
  scrollRef.current = scrollBy;
  const fromRef = useRef<number | null>(null);
  const armed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startY = useRef(0);
  const yRef = useRef(0);
  const countRef = useRef(count);
  countRef.current = count;
  const moveRef = useRef(onMove);
  moveRef.current = onMove;
  const [drag, setDrag] = useState<ReorderDrag | null>(null);

  const measure = () => {
    rootRef.current?.measureInWindow((_x, top, _w, h) => {
      rootTop.current = top;
      rootH.current = h;
    });
    const next: { i: number; y1: number; y2: number }[] = [];
    const entries = [...rows.current].filter(([, v]) => !!v);
    let pending = entries.length;
    for (const [i, view] of entries) {
      view!.measureInWindow((_x, top, _w, h) => {
        next.push({ i, y1: top, y2: top + h });
        pending -= 1;
        if (pending === 0) rects.current = next.sort((a, b) => a.i - b.i);
      });
    }
  };
  /** Posição entre os outros itens (sem o arrastado) e o índice original onde o espaço se abre. */
  const slotAt = (pageY: number) => {
    const others = rects.current.filter((r) => r.i !== fromRef.current);
    const pos = others.filter((r) => pageY >= (r.y1 + r.y2) / 2).length;
    return { pos, gapBefore: others[pos]?.i ?? countRef.current };
  };
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  // Perto da borda de cima/baixo, a tela rola sozinha para alcançar os itens fora da vista.
  const dragging = drag != null;
  useEffect(() => {
    if (!dragging) return;
    const t = setInterval(() => {
      const y = yRef.current - rootTop.current;
      const edge = 90;
      let delta = 0;
      if (y < edge) delta = -Math.round(((edge - y) / edge) * 18 + 4);
      else if (rootH.current > 0 && y > rootH.current - edge) delta = Math.round(((y - (rootH.current - edge)) / edge) * 18 + 4);
      if (delta && scrollRef.current) {
        scrollRef.current(delta);
        measure();
        if (fromRef.current != null) setDrag({ from: fromRef.current, y, gapBefore: slotAt(yRef.current).gapBefore });
      }
    }, 40);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragging]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => !armed.current,
        onPanResponderGrant: (e) => {
          startY.current = yRef.current = e.nativeEvent.pageY;
          armed.current = false;
          clear();
          timer.current = setTimeout(() => {
            timer.current = null;
            if (fromRef.current == null) return;
            armed.current = true;
            Vibration.vibrate(15);
            measure();
            setDrag({ from: fromRef.current, y: yRef.current - rootTop.current, gapBefore: slotAt(yRef.current).gapBefore });
          }, HOLD_TO_DRAG_MS);
        },
        onPanResponderMove: (e) => {
          const y = e.nativeEvent.pageY;
          yRef.current = y;
          if (!armed.current) {
            if (Math.abs(y - startY.current) > 10) {
              clear();
              fromRef.current = null;
            }
            return;
          }
          if (fromRef.current != null) setDrag({ from: fromRef.current, y: y - rootTop.current, gapBefore: slotAt(y).gapBefore });
        },
        onPanResponderRelease: (e) => {
          clear();
          const was = armed.current;
          armed.current = false;
          const from = fromRef.current;
          fromRef.current = null;
          if (!was || from == null) return;
          const { pos } = slotAt(e.nativeEvent.pageY);
          setDrag(null);
          if (pos !== from) moveRef.current(from, pos);
        },
        onPanResponderTerminate: () => {
          clear();
          armed.current = false;
          fromRef.current = null;
          setDrag(null);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return {
    drag,
    rowRef: (i: number) => (v: View | null) => {
      rows.current.set(i, v);
    },
    handleProps: (i: number) => ({ ...pan.panHandlers, onTouchStart: () => (fromRef.current = i) }),
  };
}
