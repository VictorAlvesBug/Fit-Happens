/**
 * Pedido para abrir o Diário num dia específico (ex.: tocar num dia de "Onde foi usado").
 * A tela do Diário consome o pedido quando ganha o foco.
 */
let pending: string | null = null;

export function openDiaryAt(date: string) {
  pending = date;
}

export function takePendingDiaryDate(): string | null {
  const d = pending;
  pending = null;
  return d;
}
