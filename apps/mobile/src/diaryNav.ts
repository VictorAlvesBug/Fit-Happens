import { useSyncExternalStore } from "react";

/**
 * Pedido para abrir o Diário num dia específico (ex.: tocar num dia de "Onde foi usado"),
 * opcionalmente destacando um lançamento (ele pisca para ser achado). A tela do Diário
 * consome o pedido quando ganha o foco.
 */
let pending: string | null = null;
let pendingFlash: string | null = null;

export function openDiaryAt(date: string, entryId?: string) {
  pending = date;
  pendingFlash = entryId ?? null;
}

export function takePendingDiaryDate(): string | null {
  const d = pending;
  pending = null;
  return d;
}

export function takePendingFlash(): string | null {
  const f = pendingFlash;
  pendingFlash = null;
  return f;
}

// Lançamento piscando agora (assinado pelas linhas do Diário).
let flashId: string | null = null;
const listeners = new Set<() => void>();

export function setFlash(id: string | null) {
  flashId = id;
  listeners.forEach((l) => l());
}

export function useFlashId(): string | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => flashId,
  );
}
