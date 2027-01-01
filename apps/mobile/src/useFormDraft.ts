import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@/auth";
import { useOnBackground } from "@/useOnBackground";

/** Rascunho mais velho que isso é ignorado (e apagado). */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Rascunho de formulário no aparelho: quando o app vai para segundo plano com alterações não salvas,
 * o conteúdo é guardado; ao voltar a abrir a mesma tela ele é restaurado. Salvar ou descartar apaga o rascunho.
 * `ready` só fica verdadeiro depois que a tela carregou o item e começou a edição (para a restauração
 * não ser sobrescrita pelo carregamento).
 */
export function useFormDraft<T>({
  screenKey,
  ready,
  dirty,
  get,
  apply,
  onRestored,
}: {
  screenKey: string;
  ready: boolean;
  dirty: boolean;
  get: () => T;
  apply: (draft: T) => void;
  onRestored?: () => void;
}): (() => void) & { stash: () => void } {
  const { user } = useAuth();
  const userId = user?._id ?? null;
  const key = userId ? `fh:draft:${userId}:${screenKey}` : null;
  const tried = useRef(false);
  const latest = useRef({ get, apply, onRestored });
  latest.current = { get, apply, onRestored };
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    if (!key || !ready || tried.current) return;
    tried.current = true;
    void AsyncStorage.getItem(key)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as { at: number; draft: T };
        if (Date.now() - saved.at > MAX_AGE_MS) {
          void AsyncStorage.removeItem(key);
          return;
        }
        latest.current.apply(saved.draft);
        latest.current.onRestored?.();
      })
      .catch(() => {});
  }, [key, ready]);

  useOnBackground(() => {
    if (!key || !dirty) return;
    void AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), draft: latest.current.get() })).catch(() => {});
  }, !!key);

  const clear = useCallback(() => {
    if (key) void AsyncStorage.removeItem(key).catch(() => {});
  }, [key]);
  /** Guarda o rascunho agora (a tela segue aberta e as alterações continuam na tela). */
  const stash = useCallback(() => {
    if (!key || !dirtyRef.current) return;
    void AsyncStorage.setItem(key, JSON.stringify({ at: Date.now(), draft: latest.current.get() })).catch(() => {});
  }, [key]);
  return Object.assign(clear, { stash });
}

/** Há um rascunho guardado e ainda válido para esta tela? Confere de novo toda vez que a tela de origem ganha foco. */
export function useHasDraft(screenKey: string): boolean {
  const { user } = useAuth();
  const key = user ? `fh:draft:${user._id}:${screenKey}` : null;
  const [has, setHas] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!key) return;
      let alive = true;
      void AsyncStorage.getItem(key)
        .then((raw) => {
          if (!alive) return;
          const saved = raw ? (JSON.parse(raw) as { at: number }) : null;
          setHas(!!saved && Date.now() - saved.at <= MAX_AGE_MS);
        })
        .catch(() => alive && setHas(false));
      return () => {
        alive = false;
      };
    }, [key]),
  );
  return has;
}

/** Telas com rascunho guardado e ainda válido (ex.: "recipe:abc", "food:new"). Confere de novo toda vez que a tela ganha foco. */
export function usePendingDrafts(): Set<string> {
  const { user } = useAuth();
  const prefix = user ? `fh:draft:${user._id}:` : null;
  const [keys, setKeys] = useState<Set<string>>(new Set());
  useFocusEffect(
    useCallback(() => {
      if (!prefix) return;
      let alive = true;
      void (async () => {
        try {
          const all = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
          const pairs = await AsyncStorage.multiGet(all);
          const found = new Set<string>();
          for (const [k, raw] of pairs) {
            const saved = raw ? (JSON.parse(raw) as { at: number }) : null;
            if (saved && Date.now() - saved.at <= MAX_AGE_MS) found.add(k.slice(prefix.length));
          }
          if (alive) setKeys(found);
        } catch {
          if (alive) setKeys(new Set());
        }
      })();
      return () => {
        alive = false;
      };
    }, [prefix]),
  );
  return keys;
}
