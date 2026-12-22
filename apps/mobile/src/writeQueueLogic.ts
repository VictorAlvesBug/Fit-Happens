/**
 * Fila de alterações feitas sem conexão (Diário).
 * Cada alteração fica guardada no aparelho, por usuário, e é enviada na ordem em que foi feita
 * quando a conexão volta. Se a API recusar uma delas (não é falta de rede), ela sai da fila
 * e vai para "recusadas", para o usuário ver e descartar.
 */

export interface QueuedWrite {
  /** Identifica a alteração na fila (não é o id do lançamento). */
  id: string;
  method: "POST" | "PATCH" | "PUT" | "DELETE";
  path: string;
  body?: unknown;
  /** Texto curto para mostrar ao usuário, ex.: "Arroz · 100 g". */
  label: string;
  at: number;
}

export interface RefusedWrite extends QueuedWrite {
  error: string;
}

export interface QueueState {
  pending: QueuedWrite[];
  refused: RefusedWrite[];
}

export const EMPTY_QUEUE: QueueState = { pending: [], refused: [] };

/** Até quantas alterações guardar (acima disso, a mais antiga seria perdida: melhor avisar). */
export const MAX_PENDING = 300;

/** Id no formato uuid v4, gerado no aparelho (a API aceita como id do lançamento). */
export function newClientId(random: () => number = Math.random): string {
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(random() * 16).toString(16)).join("");
  const variant = (8 + Math.floor(random() * 4)).toString(16);
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
}

export function sane(raw: unknown): QueueState {
  const o = (raw && typeof raw === "object" ? raw : {}) as Partial<QueueState>;
  const ok = (w: unknown): w is QueuedWrite =>
    !!w && typeof w === "object" && typeof (w as QueuedWrite).id === "string" && typeof (w as QueuedWrite).path === "string" && typeof (w as QueuedWrite).method === "string";
  return {
    pending: Array.isArray(o.pending) ? o.pending.filter(ok) : [],
    refused: Array.isArray(o.refused) ? (o.refused.filter(ok) as RefusedWrite[]) : [],
  };
}

export const withPending = (state: QueueState, write: QueuedWrite): QueueState => ({ ...state, pending: [...state.pending, write] });

/** A primeira alteração foi enviada. */
export const afterSent = (state: QueueState): QueueState => ({ ...state, pending: state.pending.slice(1) });

/** A primeira alteração foi recusada pela API: sai da fila e vai para as recusadas. */
export const afterRefused = (state: QueueState, error: string): QueueState => {
  const [first, ...rest] = state.pending;
  if (!first) return state;
  return { pending: rest, refused: [...state.refused, { ...first, error }] };
};

export const withoutRefused = (state: QueueState): QueueState => ({ ...state, refused: [] });

/** Texto do aviso no Diário (vazio quando não há nada a mostrar). */
export function queueNotice(state: QueueState): string {
  const n = state.pending.length;
  const r = state.refused.length;
  const parts: string[] = [];
  if (n) parts.push(n === 1 ? "1 alteração aguardando conexão" : `${n} alterações aguardando conexão`);
  if (r) parts.push(r === 1 ? "1 alteração recusada" : `${r} alterações recusadas`);
  return parts.join(" · ");
}

/** Ids dos lançamentos que ainda têm alteração esperando conexão (aparecem acinzentados com um relógio). */
export function pendingEntryIds(pending: QueuedWrite[]): Set<string> {
  const ids = new Set<string>();
  for (const w of pending) {
    const body = (w.body ?? {}) as { clientId?: unknown; ids?: unknown };
    if (w.path === "/api/diary" && typeof body.clientId === "string") ids.add(body.clientId);
    const m = /^\/api\/diary\/([^/]+)$/.exec(w.path);
    if (m && m[1] !== "note" && m[1] !== "batch") ids.add(m[1]!);
    if (w.path === "/api/diary/batch" && Array.isArray(body.ids)) for (const id of body.ids) if (typeof id === "string") ids.add(id);
  }
  return ids;
}
