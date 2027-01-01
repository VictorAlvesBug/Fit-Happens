import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { PanResponder, Vibration, type View } from "react-native";

/** Tempo segurando a alça antes de o arrasto começar. */
export const HOLD_TO_DRAG_MS = 350;

export type ReorderDrag = {
  /** Índice do item arrastado (na lista original). */
  from: number;
  /** Posição do dedo, relativa ao topo de `rootRef`. */
  y: number;
  /** O vão se abre antes do item com este índice (a quantidade de itens = no fim). */
  gapBefore: number;
  /** Altura, largura e posição horizontal da linha arrastada (o card flutuante e o vão têm o mesmo tamanho). */
  h: number;
  w: number;
  x: number;
};

type Rect = { i: number; y1: number; y2: number };

/**
 * Reordenar uma lista arrastando pela alça: segurar a alça por um instante, arrastar, soltar.
 * - `rowRef(i)`: ref de cada linha (para medir);
 * - `handleProps(i)`: props da alça (toque + gestos);
 * - `drag`: estado enquanto arrasta (nulo fora do arrasto).
 * Mexer antes do tempo cancela, e a tela pode rolar normalmente.
 *
 * Enquanto arrasta, a tela some com a linha arrastada e abre um vão do tamanho dela onde ela cairá.
 * As posições são medidas uma vez, ao começar, e convertidas para a lista "sem a linha e sem o vão"
 * (coordenadas do conteúdo, que não mudam com a rolagem): assim o vão fica sempre junto do dedo.
 */
export function useHoldReorder({
  count,
  rootRef,
  onMove,
  scrollBy,
  getScrollY,
}: {
  count: number;
  rootRef: RefObject<View | null>;
  onMove: (from: number, to: number) => void;
  scrollBy?: (dy: number) => void;
  /** Rolagem atual da lista (para as posições medidas valerem mesmo depois de rolar sozinha). */
  getScrollY?: () => number;
}) {
  const rows = useRef(new Map<number, View | null>());
  /** Linhas sem a arrastada, nas posições da lista sem o vão, em coordenadas do conteúdo. */
  const base = useRef<Rect[]>([]);
  const geom = useRef({ h: 0, w: 0, x: 0 });
  const ready = useRef(false);
  const rootTop = useRef(0);
  const rootH = useRef(0);
  const scrollRef = useRef(scrollBy);
  scrollRef.current = scrollBy;
  const scrollYRef = useRef(getScrollY);
  scrollYRef.current = getScrollY;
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
  const sy = () => scrollYRef.current?.() ?? 0;

  /** Mede a raiz e as linhas (uma vez, com a linha arrastada ainda no lugar) e monta a lista de base. */
  const measure = (from: number): Promise<void> => {
    const root = new Promise<void>((resolve) => {
      if (!rootRef.current) return resolve();
      rootRef.current.measureInWindow((_x, top, _w, h) => {
        rootTop.current = top;
        rootH.current = h;
        resolve();
      });
    });
    const measured = [...rows.current]
      .filter(([, v]) => !!v)
      .map(
        ([i, view]) =>
          new Promise<{ i: number; x: number; w: number; y1: number; y2: number }>((resolve) => {
            view!.measureInWindow((x, top, w, h) => resolve({ i, x, w, y1: top, y2: top + h }));
          }),
      );
    return Promise.all([root, ...measured]).then(([, ...rects]) => {
      const list = rects as { i: number; x: number; w: number; y1: number; y2: number }[];
      const f = list.find((r) => r.i === from);
      if (!f) return;
      const h = f.y2 - f.y1;
      geom.current = { h, w: f.w, x: f.x };
      const scroll = sy();
      base.current = list
        .filter((r) => r.i !== from)
        .map((r) => ({ i: r.i, y1: r.y1 - (r.i > from ? h : 0) + scroll, y2: r.y2 - (r.i > from ? h : 0) + scroll }))
        .sort((a, b) => a.i - b.i);
      ready.current = true;
    });
  };
  /** Posição entre os outros itens (sem o arrastado) e o índice original onde o vão se abre. */
  const slotAt = (pageY: number) => {
    const contentY = pageY + sy();
    const pos = base.current.filter((r) => contentY >= (r.y1 + r.y2) / 2).length;
    return { pos, gapBefore: base.current[pos]?.i ?? countRef.current };
  };
  const state = (y: number): ReorderDrag => ({ from: fromRef.current!, y: y - rootTop.current, gapBefore: slotAt(y).gapBefore, ...geom.current });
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
        if (fromRef.current != null && ready.current) setDrag(state(yRef.current));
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
          ready.current = false;
          clear();
          timer.current = setTimeout(() => {
            timer.current = null;
            const from = fromRef.current;
            if (from == null) return;
            armed.current = true;
            Vibration.vibrate(15);
            void measure(from).then(() => {
              if (!armed.current || fromRef.current !== from || !ready.current) return;
              setDrag(state(yRef.current));
            });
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
          if (fromRef.current != null && ready.current) setDrag(state(y));
        },
        onPanResponderRelease: (e) => {
          clear();
          const was = armed.current && ready.current;
          armed.current = false;
          const from = fromRef.current;
          fromRef.current = null;
          if (!was || from == null) {
            setDrag(null);
            return;
          }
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
    handleProps: (i: number) => {
      const mark = () => {
        fromRef.current = i;
      };
      // Na web o mouse não dispara onTouchStart: sem onMouseDown o arrasto nunca sabia qual linha segurar.
      return {
        ...pan.panHandlers,
        onTouchStart: mark,
        onMouseDown: (e: { preventDefault?: () => void }) => {
          mark();
          // Sem isso, arrastar com o mouse seleciona texto e o navegador cancela o gesto no meio do arrasto.
          e.preventDefault?.();
        },
      };
    },
  };
}
