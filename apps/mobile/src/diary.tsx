import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { DiaryEntry, ResolvedRecipe } from "@fit-happens/shared";
import { useAuth } from "./auth";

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
  load: (date: string, force?: boolean) => Promise<void>;
  findEntry: (id: string) => DiaryEntry | undefined;
  add: (input: NewEntryInput) => Promise<DiaryEntry>;
  update: (id: string, patch: EntryPatch) => Promise<DiaryEntry>;
  remove: (id: string) => Promise<void>;
  copy: (ids: string[], target: { date: string; mealSlotId: string }) => Promise<DiaryEntry[]>;
  /** Nota do dia (texto vazio = sem nota). */
  notesByDate: Record<string, string | undefined>;
  saveNote: (date: string, text: string) => Promise<void>;
  moveMany: (ids: string[], target: { date: string; mealSlotId: string }) => Promise<DiaryEntry[]>;
  /** Exclui e devolve os ids removidos, para o "Desfazer". */
  removeMany: (ids: string[]) => Promise<string[]>;
  restore: (ids: string[]) => Promise<void>;
  copyMeals: (from: string, to: string, mealSlotIds: string[]) => Promise<DiaryEntry[]>;
  /** "Agrupar como receita": cria a receita e, com `replace`, troca os itens por ela. */
  groupAsRecipe: (input: { ids: string[]; name: string; servings: number; replace: boolean }) => Promise<ResolvedRecipe>;
  /** Receita lançada desatualizada: troca a composição pela da receita atual (mesmos gramas). */
  refreshRecipe: (id: string) => Promise<DiaryEntry>;
  /** "Salvar versão lançada": receita nova com a composição do lançamento, que passa a apontar para ela. */
  saveLaunchedRecipe: (id: string, name: string) => Promise<ResolvedRecipe>;
  /** Itens marcados no modo "Selecionar vários" (null = fora do modo). */
  selection: string[] | null;
  setSelection: (ids: string[] | null) => void;
}

const DiaryContext = createContext<DiaryState | null>(null);

export function useDiary(): DiaryState {
  const ctx = useContext(DiaryContext);
  if (!ctx) throw new Error("useDiary fora do DiaryProvider");
  return ctx;
}

const byCreation = (a: DiaryEntry, b: DiaryEntry) => a.createdAt.localeCompare(b.createdAt);

export function DiaryProvider({ children }: { children: ReactNode }) {
  const { call, user } = useAuth();
  const [entriesByDate, setEntriesByDate] = useState<Record<string, DiaryEntry[] | undefined>>({});
  const [errorByDate, setErrorByDate] = useState<Record<string, string | undefined>>({});
  const [selection, setSelection] = useState<string[] | null>(null);
  const [notesByDate, setNotesByDate] = useState<Record<string, string | undefined>>({});
  const inFlight = useRef(new Set<string>());
  const entriesRef = useRef(entriesByDate);
  entriesRef.current = entriesByDate;

  // Outra conta (ou saiu): descarta o que estava em memória.
  const userId = user?._id;
  useEffect(() => {
    setEntriesByDate({});
    setErrorByDate({});
    setNotesByDate({});
    setSelection(null);
  }, [userId]);

  const load = useCallback(
    async (date: string, force = false) => {
      if (inFlight.current.has(date) || (!force && entriesRef.current[date])) return;
      inFlight.current.add(date);
      try {
        const { entries, note } = await call<{ entries: DiaryEntry[]; note?: string }>(`/api/diary?date=${date}`);
        setEntriesByDate((prev) => ({ ...prev, [date]: entries }));
        setNotesByDate((prev) => ({ ...prev, [date]: note ?? "" }));
        setErrorByDate((prev) => ({ ...prev, [date]: undefined }));
      } catch (e) {
        setErrorByDate((prev) => ({ ...prev, [date]: e instanceof Error ? e.message : String(e) }));
      } finally {
        inFlight.current.delete(date);
      }
    },
    [call],
  );

  const findEntry = useCallback(
    (id: string) => Object.values(entriesRef.current).flatMap((list) => list ?? []).find((e) => e._id === id),
    [],
  );

  /** Insere/substitui lançamentos no cache, tirando-os de qualquer outra data. */
  const upsertLocal = useCallback((entries: DiaryEntry[]) => {
    setEntriesByDate((prev) => {
      const ids = new Set(entries.map((e) => e._id));
      const next: typeof prev = {};
      for (const [date, list] of Object.entries(prev)) next[date] = list?.filter((e) => !ids.has(e._id));
      for (const e of entries) {
        // Só entra no cache de datas já carregadas; as outras carregam da API ao abrir.
        if (next[e.date]) next[e.date] = [...next[e.date]!, e].sort(byCreation);
      }
      return next;
    });
  }, []);

  const add = useCallback(
    async (input: NewEntryInput) => {
      const { entry } = await call<{ entry: DiaryEntry }>("/api/diary", { body: input });
      upsertLocal([entry]);
      return entry;
    },
    [call, upsertLocal],
  );

  const update = useCallback(
    async (id: string, patch: EntryPatch) => {
      const { entry } = await call<{ entry: DiaryEntry }>(`/api/diary/${id}`, { method: "PATCH", body: patch });
      upsertLocal([entry]);
      return entry;
    },
    [call, upsertLocal],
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
      await call(`/api/diary/${id}`, { method: "DELETE" });
      dropLocal([id]);
    },
    [call, dropLocal],
  );

  const removeMany = useCallback(
    async (ids: string[]) => {
      await call("/api/diary/batch", { body: { action: "delete", ids } });
      dropLocal(ids);
      return ids;
    },
    [call, dropLocal],
  );

  const restore = useCallback(
    async (ids: string[]) => {
      const { entries } = await call<{ entries: DiaryEntry[] }>("/api/diary/restore", { body: { ids } });
      upsertLocal(entries);
    },
    [call, upsertLocal],
  );

  const moveMany = useCallback(
    async (ids: string[], target: { date: string; mealSlotId: string }) => {
      const { entries } = await call<{ entries: DiaryEntry[] }>("/api/diary/batch", {
        body: { action: "move", ids, ...target },
      });
      upsertLocal(entries);
      return entries;
    },
    [call, upsertLocal],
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
      const { note } = await call<{ note: string }>("/api/diary/note", { method: "PUT", body: { date, text } });
      setNotesByDate((prev) => ({ ...prev, [date]: note }));
    },
    [call],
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
      saveLaunchedRecipe,
      selection,
      setSelection,
    }),
    [entriesByDate, errorByDate, load, findEntry, add, update, remove, copy, notesByDate, saveNote, moveMany, removeMany, restore, copyMeals, groupAsRecipe, refreshRecipe, saveLaunchedRecipe, selection],
  );
  return <DiaryContext.Provider value={value}>{children}</DiaryContext.Provider>;
}
