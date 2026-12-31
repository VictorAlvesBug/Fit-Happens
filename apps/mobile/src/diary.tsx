import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { QUICK_ADD_NAME, byEntryOrder, placeKeys, quickNutrients, textFingerprint, type DiaryEntry, type Food, type Nutrients, type ResolvedRecipe } from "@fit-happens/shared";
import { ApiError } from "./api";
import { useAuth } from "./auth";
import { cacheWindow, clearDiaryCache, readDiaryCache, writeDiaryCache } from "./diaryCache";
import { todayISO } from "./format";
import {
  EMPTY_QUEUE,
  MAX_PENDING,
  afterConflict,
  afterRefused,
  afterSent,
  newClientId,
  pendingEntryIds,
  readQueue,
  saveQueue,
  reviewSwitchBody,
  withPending,
  withoutRefused,
  withoutReview,
  type QueueState,
  type QueuedWrite,
  type ReviewItem,
} from "./writeQueue";

/**
 * Lançamentos do diário em memória, por data. As telas leem daqui e as
 * alterações (lançar, editar, mover, copiar, excluir) atualizam a API e o cache.
 */

/** Ingrediente na quantidade que foi para o prato (receita ajustada só neste lançamento). */
export interface PlateIngredient {
  type: "food" | "recipe";
  refId: string;
  grams: number;
}

export interface NewFoodEntryInput {
  date: string;
  mealSlotId: string;
  /** Padrão: "food". */
  type?: "food" | "recipe";
  ingredients?: PlateIngredient[];
  refId: string;
  grams: number;
  serving?: { name: string; quantity: number };
}

/** Adição rápida: só macros; a API calcula as calorias. */
export interface NewQuickEntryInput {
  date: string;
  mealSlotId: string;
  type: "quick";
  name?: string;
  carbs: number;
  fat: number;
  protein: number;
  alcohol?: number;
}

export type NewEntryInput = NewFoodEntryInput | NewQuickEntryInput;

/** Nome e nutrientes do alimento, para o lançamento aparecer sem conexão (a API congela o mesmo no snapshot). */
export interface EntryPreview {
  name: string;
  per100g: Nutrients;
}

export const foodPreview = (food: Pick<Food, "name" | "brand" | "per100g">): EntryPreview => ({
  name: food.brand ? `${food.name} (${food.brand})` : food.name,
  per100g: food.per100g,
});

/** Falta de conexão (e não uma recusa da API). */
const isOffline = (e: unknown) => e instanceof ApiError && e.status === 0;

/** Lançamento montado no aparelho, igual ao que a API devolveria; null quando só a API consegue montar (receitas). */
function offlineEntry(input: NewEntryInput, id: string, ownerId: string, preview?: EntryPreview): DiaryEntry | null {
  const createdAt = new Date().toISOString();
  if (input.type === "quick") {
    const macros = { carbs: input.carbs, fat: input.fat, protein: input.protein, alcohol: input.alcohol ?? 0 };
    return {
      _id: id,
      ownerId,
      date: input.date,
      mealSlotId: input.mealSlotId,
      type: "quick",
      refId: "quick",
      grams: 100,
      quick: macros,
      snapshot: { name: input.name?.trim() || QUICK_ADD_NAME, per100g: quickNutrients(macros) },
      createdAt,
    };
  }
  if (input.type === "recipe" || input.ingredients || !preview) return null;
  return {
    _id: id,
    ownerId,
    date: input.date,
    mealSlotId: input.mealSlotId,
    type: "food",
    refId: input.refId,
    grams: input.grams,
    ...(input.serving ? { serving: input.serving } : {}),
    snapshot: { name: preview.name, per100g: preview.per100g },
    createdAt,
  };
}

export interface EntryPatch {
  grams?: number;
  serving?: { name: string; quantity: number } | null;
  date?: string;
  mealSlotId?: string;
  ingredients?: PlateIngredient[];
  /** Só adição rápida. */
  name?: string;
  carbs?: number;
  fat?: number;
  protein?: number;
  alcohol?: number;
}

interface DiaryState {
  entriesByDate: Record<string, DiaryEntry[] | undefined>;
  errorByDate: Record<string, string | undefined>;
  load: (date: string, force?: boolean, freshMs?: number) => Promise<void>;
  findEntry: (id: string) => DiaryEntry | undefined;
  add: (input: NewEntryInput, preview?: EntryPreview) => Promise<DiaryEntry>;
  update: (id: string, patch: EntryPatch) => Promise<DiaryEntry>;
  remove: (id: string) => Promise<void>;
  copy: (ids: string[], target: { date: string; mealSlotId: string }) => Promise<DiaryEntry[]>;
  /** Nota do dia (texto vazio = sem nota). */
  notesByDate: Record<string, string | undefined>;
  saveNote: (date: string, text: string) => Promise<void>;
  /** `beforeId`: os itens entram antes deste lançamento da refeição de destino (sem ele, vão para o fim). */
  moveMany: (ids: string[], target: { date: string; mealSlotId: string }, beforeId?: string | null) => Promise<DiaryEntry[]>;
  /** Exclui e devolve os ids removidos, para o "Desfazer". */
  removeMany: (ids: string[]) => Promise<string[]>;
  restore: (ids: string[]) => Promise<void>;
  copyMeals: (from: string, to: string, mealSlotIds: string[]) => Promise<DiaryEntry[]>;
  /** "Agrupar como receita": cria a receita e, com `replace`, troca os itens por ela. */
  groupAsRecipe: (input: { ids: string[]; name: string; servings: number; replace: boolean }) => Promise<ResolvedRecipe>;
  /** Receita lançada desatualizada: troca a composição pela da receita atual (mesmos gramas). */
  refreshRecipe: (id: string) => Promise<DiaryEntry>;
  refreshFood: (id: string) => Promise<DiaryEntry>;
  /** "Explodir": troca a receita lançada por um lançamento por ingrediente. */
  explode: (id: string) => Promise<{ created: DiaryEntry[]; removed: DiaryEntry; skipped: string[] }>;
  /** "Salvar versão lançada": receita nova com a composição do lançamento, que passa a apontar para ela. */
  saveLaunchedRecipe: (id: string, name: string) => Promise<ResolvedRecipe>;
  /** Itens marcados no modo "Selecionar vários" (null = fora do modo). */
  selection: string[] | null;
  setSelection: (ids: string[] | null) => void;
  /** Alterações feitas sem conexão: as que esperam envio e as que a API recusou. */
  queue: QueueState;
  /** Lançamentos com alteração ainda esperando conexão (aparecem acinzentados, com um relógio). */
  unsyncedIds: ReadonlySet<string>;
  /** Tenta enviar agora as alterações guardadas. */
  flushQueue: () => Promise<void>;
  /** Esquece as alterações que a API recusou. */
  discardRefused: () => void;
  /** "Para revisar": fica com o que está valendo (some da lista) ou troca para a outra mudança (envia e some). */
  keepReview: (id: string) => void;
  switchReview: (id: string) => Promise<void>;
}

/** O que a API devolve quando outro aparelho mexeu no mesmo campo (ver apps/api/src/lib/conflict.ts). */
interface ConflictInfo {
  winner: "mine" | "theirs";
  theirsAt: string | null;
  fields?: { key: string; mine: unknown; theirs: unknown }[];
  theirs?: string;
}

/** Cabeçalhos opcionais que pedem a conferência de conflito (a API antiga ignora). */
function changeHeaders(w: QueuedWrite): Record<string, string> | undefined {
  if (!w.base || (w.method !== "PATCH" && w.method !== "PUT")) return undefined;
  return { "X-Changed-At": String(w.at), "X-Base": encodeURIComponent(JSON.stringify(w.base)) };
}

function reviewItemFrom(w: QueuedWrite, c: ConflictInfo): ReviewItem {
  const isNote = w.path === "/api/diary/note";
  const body = (w.body ?? {}) as { date?: string; text?: string };
  return {
    id: w.id,
    kind: isNote ? "note" : "entry",
    label: w.label,
    targetId: isNote ? (body.date ?? "") : (/\/api\/diary\/([^/]+)$/.exec(w.path)?.[1] ?? ""),
    at: w.at,
    theirsAt: c.theirsAt,
    winner: c.winner,
    fields: isNote ? [{ key: "text", mine: (body.text ?? "").trim(), theirs: c.theirs ?? "" }] : (c.fields ?? []),
  };
}

const DiaryContext = createContext<DiaryState | null>(null);

export function useDiary(): DiaryState {
  const ctx = useContext(DiaryContext);
  if (!ctx) throw new Error("useDiary fora do DiaryProvider");
  return ctx;
}


export function DiaryProvider({ children }: { children: ReactNode }) {
  const { call, user } = useAuth();
  const [entriesByDate, setEntriesByDate] = useState<Record<string, DiaryEntry[] | undefined>>({});
  const [errorByDate, setErrorByDate] = useState<Record<string, string | undefined>>({});
  const [selection, setSelection] = useState<string[] | null>(null);
  const [notesByDate, setNotesByDate] = useState<Record<string, string | undefined>>({});
  const inFlight = useRef(new Set<string>());
  const entriesRef = useRef(entriesByDate);
  entriesRef.current = entriesByDate;

  // Dias vindos do cache local: aparecem na hora, mas ainda precisam conferir com a API.
  const hydrated = useRef(new Set<string>());
  const lastUser = useRef<string | undefined>(undefined);

  // Outra conta (ou saiu): descarta o que estava em memória; com a conta nova,
  // mostra o que o aparelho já guardou dos 15 dias em volta de hoje.
  const userId = user?._id;
  const userIdRef = useRef(userId);
  userIdRef.current = userId;

  // Fila de alterações feitas sem conexão (guardada no aparelho, enviada na ordem quando a rede volta).
  const [queue, setQueue] = useState<QueueState>(EMPTY_QUEUE);
  const unsyncedIds = useMemo(() => pendingEntryIds(queue.pending), [queue.pending]);
  const queueRef = useRef(queue);
  const flushing = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const setQueueBoth = useCallback((next: QueueState) => {
    queueRef.current = next;
    setQueue(next);
    if (userIdRef.current) void saveQueue(userIdRef.current, next);
  }, []);
  const enqueue = useCallback(
    (w: Pick<QueuedWrite, "method" | "path" | "body" | "label" | "base">) => {
      if (queueRef.current.pending.length >= MAX_PENDING) throw new ApiError(0, "Há alterações demais esperando conexão. Conecte-se para enviar.");
      setQueueBoth(withPending(queueRef.current, { ...w, id: newClientId(), at: Date.now() }));
    },
    [setQueueBoth],
  );

  useEffect(() => {
    if (lastUser.current && lastUser.current !== userId) void clearDiaryCache(lastUser.current); // saiu da conta
    lastUser.current = userId;
    hydrated.current = new Set();
    setEntriesByDate({});
    setErrorByDate({});
    setNotesByDate({});
    setSelection(null);
    queueRef.current = EMPTY_QUEUE;
    setQueue(EMPTY_QUEUE);
    if (!userId) return;
    let alive = true;
    void readQueue(userId).then((q) => {
      if (!alive) return;
      queueRef.current = q;
      setQueue(q);
      void flushRef.current();
    });
    void readDiaryCache(userId, todayISO()).then((cached) => {
      if (!alive || !cached) return;
      for (const date of Object.keys(cached.entriesByDate)) hydrated.current.add(date);
      setEntriesByDate((prev) => ({ ...cached.entriesByDate, ...prev }));
      setNotesByDate((prev) => ({ ...cached.notesByDate, ...prev }));
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  const loadedAt = useRef<Record<string, number>>({});
  const load = useCallback(
    async (date: string, force = false, freshMs = 0) => {
      // Dia lido há pouco (ex.: já carregado como vizinho) não é buscado de novo ao abri-lo.
      if (freshMs && Date.now() - (loadedAt.current[date] ?? 0) < freshMs && !hydrated.current.has(date)) return;
      // Alterações feitas sem conexão vão primeiro, para a leitura não apagar o que ainda não foi enviado.
      if (queueRef.current.pending.length) await flushRef.current();
      const cachedOnly = hydrated.current.has(date);
      if (inFlight.current.has(date) || (!force && entriesRef.current[date] && !cachedOnly)) return;
      inFlight.current.add(date);
      try {
        const { entries, note } = await call<{ entries: DiaryEntry[]; note?: string }>(`/api/diary?date=${date}`);
        hydrated.current.delete(date);
        loadedAt.current[date] = Date.now();
        setEntriesByDate((prev) => ({ ...prev, [date]: entries }));
        setNotesByDate((prev) => ({ ...prev, [date]: note ?? "" }));
        setErrorByDate((prev) => ({ ...prev, [date]: undefined }));
      } catch (e) {
        // Sem conexão: o que veio do cache continua na tela.
        if (!entriesRef.current[date]) setErrorByDate((prev) => ({ ...prev, [date]: e instanceof Error ? e.message : String(e) }));
      } finally {
        inFlight.current.delete(date);
      }
    },
    [call],
  );

  const flush = useCallback(async () => {
    if (flushing.current || !userIdRef.current) return;
    flushing.current = true;
    let sent = 0;
    try {
      while (queueRef.current.pending.length) {
        const w = queueRef.current.pending[0]!;
        try {
          const res = await call<{ conflict?: ConflictInfo; entry?: DiaryEntry }>(w.path, { method: w.method, body: w.body, headers: changeHeaders(w) });
          if (res?.conflict && w.base) {
            // Outro aparelho mexeu no mesmo campo: a API já aplicou o que vale; a pessoa vê em "Para revisar".
            setQueueBoth(afterConflict(queueRef.current, reviewItemFrom(w, res.conflict)));
          } else setQueueBoth(afterSent(queueRef.current));
          sent++;
        } catch (e) {
          if (isOffline(e) || (e instanceof ApiError && e.status === 401)) break; // sem rede (ou sessão vencida): tenta depois
          setQueueBoth(afterRefused(queueRef.current, e instanceof Error ? e.message : String(e)));
        }
      }
    } finally {
      flushing.current = false;
    }
    // Tudo enviado: confere os dias abertos com a API.
    if (sent && !queueRef.current.pending.length) for (const date of Object.keys(entriesRef.current)) void load(date, true);
  }, [call, load, setQueueBoth]);
  flushRef.current = flush;

  // Tenta enviar quando o app volta para a frente e, enquanto houver o que enviar, a cada 15 s.
  useEffect(() => {
    if (!userId) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void flushRef.current();
    });
    return () => sub.remove();
  }, [userId]);
  useEffect(() => {
    if (!queue.pending.length) return;
    const timer = setInterval(() => void flushRef.current(), 15000);
    return () => clearInterval(timer);
  }, [queue.pending.length]);

  const discardRefused = useCallback(() => setQueueBoth(withoutRefused(queueRef.current)), [setQueueBoth]);


  // Guarda no aparelho os 15 dias em volta de hoje (com uma pequena espera, para juntar alterações).
  const notesRef = useRef(notesByDate);
  notesRef.current = notesByDate;
  useEffect(() => {
    if (!userId) return;
    const timer = setTimeout(() => {
      const days = new Set(cacheWindow(todayISO()));
      const entries: Record<string, DiaryEntry[]> = {};
      const notes: Record<string, string> = {};
      for (const date of days) {
        // Dias que ainda são só do cache antigo não precisam ser regravados, mas também não atrapalham.
        if (entriesByDate[date]) entries[date] = entriesByDate[date]!;
        if (notesRef.current[date] != null) notes[date] = notesRef.current[date]!;
      }
      void writeDiaryCache(userId, { entriesByDate: entries, notesByDate: notes }, todayISO());
    }, 600);
    return () => clearTimeout(timer);
  }, [userId, entriesByDate, notesByDate]);

  // Depois do login, busca em segundo plano os 15 dias que ainda não estão em memória (ou vieram do cache).
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const run = async () => {
      await new Promise((r) => setTimeout(r, 1500)); // deixa o dia aberto carregar primeiro
      const today = todayISO();
      // Do mais perto de hoje para o mais longe.
      const order = cacheWindow(today).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(today)) - Math.abs(Date.parse(b) - Date.parse(today)));
      for (const date of order) {
        if (!alive) return;
        if (!entriesRef.current[date] || hydrated.current.has(date)) await load(date);
      }
    };
    void run();
    return () => {
      alive = false;
    };
  }, [userId, load]);

  const findEntry = useCallback(
    (id: string) => Object.values(entriesRef.current).flatMap((list) => list ?? []).find((e) => e._id === id),
    [],
  );

  /** Insere/substitui lançamentos no cache, tirando-os de qualquer outra data. */
  const upsertLocal = useCallback((entries: DiaryEntry[]) => {
    setEntriesByDate((prev) => {
      const ids = new Set(entries.map((e) => e._id));
      // A origem ("Nativo", "Receita"…) vem só da leitura do dia; respostas de mover/copiar não trazem.
      // Sem isso, o item movido perderia "Nativo", "Receita" etc. até recarregar.
      const old = new Map<string, DiaryEntry>();
      for (const list of Object.values(prev)) for (const e of list ?? []) if (ids.has(e._id)) old.set(e._id, e);
      const keep = (e: DiaryEntry): DiaryEntry => {
        const o = old.get(e._id);
        if (!o) return e;
        return {
          ...e,
          ...(e.origin === undefined && o.origin !== undefined ? { origin: o.origin } : {}),
        };
      };
      entries = entries.map(keep);
      const next: typeof prev = {};
      for (const [date, list] of Object.entries(prev)) next[date] = list?.filter((e) => !ids.has(e._id));
      for (const e of entries) {
        // Só entra no cache de datas já carregadas; as outras carregam da API ao abrir.
        if (next[e.date]) next[e.date] = [...next[e.date]!, e].sort(byEntryOrder);
      }
      return next;
    });
  }, []);

  const keepReview = useCallback((id: string) => setQueueBoth(withoutReview(queueRef.current, id)), [setQueueBoth]);
  const switchReview = useCallback(
    async (id: string) => {
      const item = queueRef.current.review.find((r) => r.id === id);
      if (!item) return;
      const body = reviewSwitchBody(item);
      // Sem os cabeçalhos de conferência: é uma escolha explícita, vale agora.
      if (item.kind === "note") {
        const { note } = await call<{ note: string }>("/api/diary/note", { method: "PUT", body: { date: item.targetId, text: String(body.text ?? "") } });
        setNotesByDate((prev) => ({ ...prev, [item.targetId]: note }));
      } else {
        const { entry } = await call<{ entry: DiaryEntry }>(`/api/diary/${item.targetId}`, { method: "PATCH", body });
        upsertLocal([entry]);
      }
      setQueueBoth(withoutReview(queueRef.current, id));
    },
    [call, setQueueBoth, upsertLocal],
  );
  const add = useCallback(
    async (input: NewEntryInput, preview?: EntryPreview) => {
      // O id nasce no aparelho: reenviar o mesmo lançamento não duplica.
      const clientId = newClientId();
      const body = { ...input, clientId };
      try {
        const { entry } = await call<{ entry: DiaryEntry }>("/api/diary", { body });
        upsertLocal([entry]);
        return entry;
      } catch (e) {
        const entry = isOffline(e) && userIdRef.current ? offlineEntry(input, clientId, userIdRef.current, preview) : null;
        if (!entry) throw e; // receitas dependem da conta da API
        enqueue({ method: "POST", path: "/api/diary", body, label: entry.snapshot.name });
        upsertLocal([entry]);
        return entry;
      }
    },
    [call, upsertLocal, enqueue],
  );

  const update = useCallback(
    async (id: string, patch: EntryPatch) => {
      // Muda na tela na hora quando o aparelho sabe o resultado (quantidade, porção, dia, refeição);
      // o resto (composição, adição rápida) depende da conta do servidor.
      const before = findEntry(id);
      const keys = Object.keys(patch);
      const local = !!before && keys.length > 0 && keys.every((k) => k === "grams" || k === "serving" || k === "date" || k === "mealSlotId");
      const optimistic = local
        ? ({ ...before!, ...patch, serving: patch.serving === undefined ? before!.serving : (patch.serving ?? undefined) } as DiaryEntry)
        : null;
      if (optimistic) upsertLocal([optimistic]);
      try {
        const { entry } = await call<{ entry: DiaryEntry }>(`/api/diary/${id}`, { method: "PATCH", body: patch });
        upsertLocal([entry]);
        return entry;
      } catch (e) {
        if (optimistic && isOffline(e)) {
          const base: Record<string, unknown> = {};
          for (const k of Object.keys(patch)) base[k] = (before as unknown as Record<string, unknown>)[k] ?? null;
          enqueue({ method: "PATCH", path: `/api/diary/${id}`, body: patch, label: before!.snapshot.name, base });
          return optimistic; // fica como o usuário deixou e segue na fila
        }
        if (local) upsertLocal([before!]); // o servidor recusou: volta ao que era
        throw e;
      }
    },
    [call, upsertLocal, findEntry, enqueue],
  );

  const dropLocal = useCallback((ids: string[]) => {
    const set = new Set(ids);
    setEntriesByDate((prev) => {
      const next: typeof prev = {};
      for (const [date, list] of Object.entries(prev)) next[date] = list?.filter((e) => !set.has(e._id));
      return next;
    });
  }, []);

  const remove = useCallback(
    async (id: string) => {
      const before = findEntry(id);
      dropLocal([id]); // some da tela na hora
      try {
        await call(`/api/diary/${id}`, { method: "DELETE" });
      } catch (e) {
        if (isOffline(e)) {
          enqueue({ method: "DELETE", path: `/api/diary/${id}`, label: before?.snapshot.name ?? "Lançamento" });
          return;
        }
        if (before) upsertLocal([before]); // o servidor recusou: volta
        throw e;
      }
    },
    [call, dropLocal, upsertLocal, findEntry, enqueue],
  );

  const removeMany = useCallback(
    async (ids: string[]) => {
      const before = ids.map((id) => findEntry(id)).filter((e): e is DiaryEntry => !!e);
      dropLocal(ids);
      try {
        await call("/api/diary/batch", { body: { action: "delete", ids } });
      } catch (e) {
        if (isOffline(e)) {
          enqueue({ method: "POST", path: "/api/diary/batch", body: { action: "delete", ids }, label: ids.length === 1 ? (before[0]?.snapshot.name ?? "Lançamento") : `${ids.length} lançamentos` });
          return ids;
        }
        upsertLocal(before);
        throw e;
      }
      return ids;
    },
    [call, dropLocal, upsertLocal, findEntry, enqueue],
  );

  const restore = useCallback(
    async (ids: string[]) => {
      const { entries } = await call<{ entries: DiaryEntry[] }>("/api/diary/restore", { body: { ids } });
      upsertLocal(entries);
    },
    [call, upsertLocal],
  );

  const moveMany = useCallback(
    async (ids: string[], target: { date: string; mealSlotId: string }, beforeId?: string | null) => {
      // Os itens já aparecem na posição nova; se o servidor recusar, voltam para onde estavam.
      const before = ids.map((id) => findEntry(id)).filter((e): e is DiaryEntry => !!e);
      const moving = new Set(ids);
      const siblings = (entriesRef.current[target.date] ?? []).filter((e) => e.mealSlotId === target.mealSlotId && !moving.has(e._id));
      const keys = placeKeys(siblings, before.length, beforeId);
      const placed = before.map((e, i) => ({ ...e, date: target.date, mealSlotId: target.mealSlotId, sortKey: keys[i]! }));
      upsertLocal(placed);
      const body = { action: "move", ids, ...target, ...(beforeId ? { beforeId } : {}) };
      try {
        const { entries } = await call<{ entries: DiaryEntry[] }>("/api/diary/batch", { body });
        upsertLocal(entries);
        return entries;
      } catch (e) {
        if (isOffline(e)) {
          enqueue({ method: "POST", path: "/api/diary/batch", body, label: ids.length === 1 ? (before[0]?.snapshot.name ?? "Lançamento") : `${ids.length} lançamentos` });
          return placed;
        }
        upsertLocal(before);
        throw e;
      }
    },
    [call, upsertLocal, findEntry, enqueue],
  );

  const copyMeals = useCallback(
    async (from: string, to: string, mealSlotIds: string[]) => {
      const { entries } = await call<{ entries: DiaryEntry[] }>("/api/diary/copy-meals", {
        body: { from, to, mealSlotIds },
      });
      upsertLocal(entries);
      return entries;
    },
    [call, upsertLocal],
  );

  const saveNote = useCallback(
    async (date: string, text: string) => {
      const previous = notesRef.current[date];
      setNotesByDate((prev) => ({ ...prev, [date]: text.trim() })); // aparece na hora
      try {
        const { note } = await call<{ note: string }>("/api/diary/note", { method: "PUT", body: { date, text } });
        setNotesByDate((prev) => ({ ...prev, [date]: note }));
      } catch (e) {
        if (isOffline(e)) {
          enqueue({ method: "PUT", path: "/api/diary/note", body: { date, text }, label: "Nota do dia", base: { text: textFingerprint(previous ?? "") } });
          return;
        }
        setNotesByDate((prev) => ({ ...prev, [date]: previous ?? "" }));
        throw e;
      }
    },
    [call, enqueue],
  );

  const copy = useCallback(
    async (ids: string[], target: { date: string; mealSlotId: string }) => {
      const { entries } = await call<{ entries: DiaryEntry[] }>("/api/diary/copy", { body: { ids, ...target } });
      upsertLocal(entries);
      return entries;
    },
    [call, upsertLocal],
  );

  const groupAsRecipe = useCallback(
    async (input: { ids: string[]; name: string; servings: number; replace: boolean }) => {
      const res = await call<{ recipe: ResolvedRecipe; entry: DiaryEntry | null; removed: string[] }>("/api/recipes/from-diary", {
        body: input,
      });
      if (res.removed.length) dropLocal(res.removed);
      if (res.entry) upsertLocal([res.entry]);
      return res.recipe;
    },
    [call, dropLocal, upsertLocal],
  );

  const refreshRecipe = useCallback(
    async (id: string) => {
      const { entry } = await call<{ entry: DiaryEntry }>(`/api/diary/${id}/refresh-recipe`, { method: "POST", body: {} });
      upsertLocal([entry]);
      return entry;
    },
    [call, upsertLocal],
  );

  const explode = useCallback(
    async (id: string) => {
      const out = await call<{ created: DiaryEntry[]; removed: DiaryEntry; skipped: string[] }>(`/api/diary/${id}/explode`, { method: "POST", body: {} });
      dropLocal([id]);
      upsertLocal(out.created);
      return out;
    },
    [call, dropLocal, upsertLocal],
  );

  const refreshFood = useCallback(
    async (id: string) => {
      const { entry } = await call<{ entry: DiaryEntry }>(`/api/diary/${id}/refresh-food`, { method: "POST", body: {} });
      upsertLocal([entry]);
      return entry;
    },
    [call, upsertLocal],
  );

  const saveLaunchedRecipe = useCallback(
    async (id: string, name: string) => {
      const { recipe, entry } = await call<{ recipe: ResolvedRecipe; entry: DiaryEntry }>("/api/recipes/from-entry", {
        body: { entryId: id, name },
      });
      upsertLocal([entry]);
      return recipe;
    },
    [call, upsertLocal],
  );

  const value = useMemo(
    () => ({
      entriesByDate,
      errorByDate,
      load,
      findEntry,
      add,
      update,
      remove,
      copy,
      notesByDate,
      saveNote,
      moveMany,
      removeMany,
      restore,
      copyMeals,
      groupAsRecipe,
      refreshRecipe,
      refreshFood,
      explode,
      saveLaunchedRecipe,
      selection,
      setSelection,
      queue,
      unsyncedIds,
      flushQueue: flush,
      keepReview,
      switchReview,
      discardRefused,
    }),
    [queue, unsyncedIds, flush, discardRefused, keepReview, switchReview, entriesByDate, errorByDate, load, findEntry, add, update, remove, copy, notesByDate, saveNote, moveMany, removeMany, restore, copyMeals, groupAsRecipe, refreshRecipe, refreshFood, explode, saveLaunchedRecipe, selection],
  );
  return <DiaryContext.Provider value={value}>{children}</DiaryContext.Provider>;
}
