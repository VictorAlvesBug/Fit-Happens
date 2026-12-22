import { useSyncExternalStore } from "react";

/** Avisa o menu inferior que Meus itens está em seleção: a barra de ações ocupa o lugar dele. */
let selecting = false;
const listeners = new Set<() => void>();

export function setItemsSelecting(value: boolean) {
  if (selecting === value) return;
  selecting = value;
  listeners.forEach((l) => l());
}

export const useItemsSelecting = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => selecting,
  );
