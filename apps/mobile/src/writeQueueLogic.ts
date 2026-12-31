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
  /**
   * Valores que os campos alterados tinham quando a alteração foi feita. Com ele a API confere se
   * outro aparelho mudou o mesmo campo no meio tempo (alterações antigas da fila não têm: sem conferência).
   */
  base?: Record<string, unknown>;
}

/** Um campo mudado nos dois aparelhos: o que este aparelho queria e o que o outro deixou. */
export interface ReviewField {
  key: string;
  mine: unknown;
  theirs: unknown;
}

/** Item da tela "Para revisar": a API avisou que outro aparelho mudou o mesmo campo. */
export interface ReviewItem {
  id: string;
  kind: "entry" | "note";
  /** Nome do lançamento ou "Nota do dia". */
  label: string;
  /** Lançamento (entry) ou dia (note). */
  targetId: string;
  /** Quando este aparelho fez a alteração (ms). */
  at: number;
  /** Quando o outro aparelho fez a dele (ISO), se a API soube. */
  theirsAt: string | null;
  /** Quem vale agora: a mudança mais recente. */
  winner: "mine" | "theirs";
  fields: ReviewField[];
}

export interface RefusedWrite extends QueuedWrite {
  error: string;
}

export interface QueueState {
  pending: QueuedWrite[];
  refused: RefusedWrite[];
  /** Mudanças em que outro aparelho tinha mexido no mesmo campo (tela "Para revisar"). */
  review: ReviewItem[];
}

export const EMPTY_QUEUE: QueueState = { pending: [], refused: [], review: [] };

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
    review: Array.isArray(o.review) ? o.review.filter((r): r is ReviewItem => !!r && typeof r === "object" && typeof (r as ReviewItem).id === "string" && Array.isArray((r as ReviewItem).fields)) : [],
  };
}

export const withPending = (state: QueueState, write: QueuedWrite): QueueState => ({ ...state, pending: [...state.pending, write] });

/** A primeira alteração foi enviada. */
export const afterSent = (state: QueueState): QueueState => ({ ...state, pending: state.pending.slice(1) });

/** A primeira alteração foi recusada pela API: sai da fila e vai para as recusadas. */
export const afterRefused = (state: QueueState, error: string): QueueState => {
  const [first, ...rest] = state.pending;
  if (!first) return state;
  return { ...state, pending: rest, refused: [...state.refused, { ...first, error }] };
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

/** A primeira alteração foi enviada, mas a API avisou de conflito: vai para "Para revisar". */
export const afterConflict = (state: QueueState, item: ReviewItem): QueueState => ({
  ...state,
  pending: state.pending.slice(1),
  review: [...state.review, item],
});

export const withoutReview = (state: QueueState, id: string): QueueState => ({ ...state, review: state.review.filter((r) => r.id !== id) });

/** Há algo para guardar no aparelho? */
export const hasQueueData = (state: QueueState) => state.pending.length > 0 || state.refused.length > 0 || state.review.length > 0;

/** Texto da linha do Diário ("Para revisar · 2 mudanças"). */
export const reviewNotice = (n: number) => (n === 1 ? "1 mudança" : `${n} mudanças`);

const NAMES: Record<string, string> = { grams: "Quantidade", serving: "Porção", date: "Dia", mealSlotId: "Refeição", text: "Texto" };
export const reviewFieldName = (key: string) => NAMES[key] ?? key;

const kg = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

/** Valor de um campo em texto curto: "200 g", "2 unidades", "27/12", "Jantar", ou o começo da nota. */
export function formatReviewValue(key: string, value: unknown, mealName?: (id: string) => string | undefined): string {
  if (key === "grams" && typeof value === "number") return `${kg(value)} g`;
  if (key === "serving") {
    const sv = value as { name?: string; quantity?: number } | null | undefined;
    return sv && typeof sv.name === "string" && typeof sv.quantity === "number" ? `${kg(sv.quantity)} ${sv.name}` : "só em gramas";
  }
  if (key === "date" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
  if (key === "mealSlotId" && typeof value === "string") return mealName?.(value) ?? value;
  if (key === "text") {
    const t = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
    return t ? (t.length > 60 ? `${t.slice(0, 57)}…` : t) : "(vazia)";
  }
  return value == null ? "–" : String(value);
}

/** Valores de um dos lados, juntos: "200 g · Jantar". */
export const reviewSide = (item: ReviewItem, side: "mine" | "theirs", mealName?: (id: string) => string | undefined) =>
  item.fields.map((f) => formatReviewValue(f.key, f[side], mealName)).join(" · ");

/** O que enviar para trocar para o outro lado (o que não está valendo). */
export function reviewSwitchBody(item: ReviewItem): Record<string, unknown> {
  const other = item.winner === "mine" ? "theirs" : "mine";
  const body: Record<string, unknown> = {};
  for (const f of item.fields) body[f.key] = f[other];
  return body;
}
