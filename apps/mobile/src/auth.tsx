import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as SecureStore from "./secureStorage";
import { configureGoogle, describeSignInError, signInWithGoogle, signOutGoogle } from "./googleSignIn";
import type { User } from "@fit-happens/shared";
import { api, ApiError, isNetworkError } from "./api";
import { clearReads, isCacheable, readRead, writeRead } from "./readCache";
import { cachedFood, clearKnownFoods, loadKnownFoods } from "./foodCache";
import type { Food, ResolvedRecipe } from "@fit-happens/shared";
import { E2E_TOKEN } from "./config";

/**
 * Sessão do usuário:
 * - login com o Google no aparelho → ID token → POST /api/auth/google → token de sessão da API;
 * - o token fica no armazenamento seguro do Android (expo-secure-store);
 * - o usuário também fica salvo no aparelho: ao abrir o app, o diário aparece na hora
 *   com esses dados e GET /api/me confere a sessão e atualiza o usuário em segundo plano.
 */

const TOKEN_KEY = "session-token";
const USER_KEY = "session-user";

async function loadCachedUser(): Promise<User | null> {
  try {
    const raw = await SecureStore.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

const saveCachedUser = (user: User) => SecureStore.setItem(USER_KEY, JSON.stringify(user)).catch(() => {});

type Status = "loading" | "signedOut" | "signedIn";

interface AuthState {
  status: Status;
  user: User | null;
  token: string | null;
  /** Mensagem do último erro (login ou conexão), para a tela de login exibir. */
  error: string | null;
  /** true enquanto o login com o Google está em andamento. */
  busy: boolean;
  signIn: () => Promise<void>;
  /** Conclui o login com um ID token do Google já obtido (botão do Google na web). */
  signInWithIdToken: (idToken: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Tenta de novo carregar a sessão salva (após erro de conexão). */
  retry: () => Promise<void>;
  setUser: (user: User) => void;
  /** Chama a API com o token da sessão; sessão inválida (401) volta para o login. */
  call: <T>(path: string, options?: { method?: string; body?: unknown; signal?: AbortSignal; headers?: Record<string, string> }) => Promise<T>;
}

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth fora do AuthProvider");
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const clearSession = useCallback(async () => {
    await SecureStore.deleteItem(TOKEN_KEY).catch(() => {});
    await SecureStore.deleteItem(USER_KEY).catch(() => {});
    setToken(null);
    setUser(null);
    setStatus("signedOut");
  }, []);

  /** Confere a sessão salva na API e atualiza o usuário. */
  const refresh = useCallback(
    async (saved: string, hasCachedUser: boolean) => {
      try {
        const { user } = await api<{ user: User }>("/api/me", { token: saved });
        setToken(saved);
        setUser(user);
        setStatus("signedIn");
        void saveCachedUser(user);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          await clearSession(); // sessão expirada ou revogada
        } else if (!hasCachedUser) {
          // Sem dados salvos para mostrar: a tela de login oferece "Tentar de novo".
          setError(isNetworkError(e) ? (e as ApiError).message : "Você está sem internet. Tente de novo quando a conexão voltar.");
          setStatus("signedOut");
        }
        // Com dados salvos, falha de rede ou do servidor não desconecta: segue com eles.
      }
    },
    [clearSession],
  );

  const restore = useCallback(async () => {
    setError(null);
    const saved = (await SecureStore.getItem(TOKEN_KEY).catch(() => null)) ?? E2E_TOKEN ?? null;
    if (!saved) {
      setStatus("signedOut");
      return;
    }
    const cached = await loadCachedUser();
    if (cached) {
      // Abre o diário na hora; a API confere a sessão em segundo plano.
      setToken(saved);
      setUser(cached);
      setStatus("signedIn");
      void refresh(saved, true);
    } else {
      await refresh(saved, false);
    }
  }, [refresh]);

  useEffect(() => {
    configureGoogle();
    void restore();
  }, [restore]);

  // App Android: avisa a API, uma vez por abertura, que esta conta abriu o app e de onde veio a instalação
  // (a Administração › Testadores mostra "baixou da Play Store" ou "baixou um APK"). Falha em silêncio.
  const reportedAccess = useRef<string | null>(null);
  useEffect(() => {
    if (Platform.OS !== "android" || status !== "signedIn" || !token || !user || reportedAccess.current === user._id) return;
    reportedAccess.current = user._id;
    const extra = Constants.expoConfig?.extra as { distribution?: string; build?: number } | undefined;
    const distribution = extra?.distribution;
    const build = extra?.build;
    api("/api/me/app-access", { method: "PUT", body: { source: distribution === "play" ? "play" : "apk", ...(build ? { build } : {}) }, token }).catch(() => {
      reportedAccess.current = null;
    });
  }, [status, token, user]);

  const signInWithIdToken = useCallback(async (idToken: string) => {
    setBusy(true);
    setError(null);
    try {
      const session = await api<{ token: string; user: User }>("/api/auth/google", { body: { idToken } });
      await SecureStore.setItem(TOKEN_KEY, session.token);
      void saveCachedUser(session.user);
      setToken(session.token);
      setUser(session.user);
      setStatus("signedIn");
    } catch (e) {
      setError(describeSignInError(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const signIn = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const idToken = await signInWithGoogle();
      if (idToken) await signInWithIdToken(idToken);
    } catch (e) {
      setError(describeSignInError(e));
    } finally {
      setBusy(false);
    }
  }, [signInWithIdToken]);

  const signOut = useCallback(async () => {
    await signOutGoogle();
    if (user) {
      await clearReads(user._id); // sair da conta apaga as cópias locais; sessão expirada não
      await clearKnownFoods(user._id);
    }
    await clearSession();
  }, [clearSession, user]);

  const call = useCallback(
    async <T,>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal; headers?: Record<string, string> } = {}): Promise<T> => {
      const isRead = (options.method ?? "GET") === "GET" && options.body === undefined;
      const cacheUser = isRead && user && isCacheable(path) ? user._id : null;
      try {
        const data = await api<T>(path, { ...options, token });
        if (cacheUser) void writeRead(cacheUser, path, data);
        return data;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) await clearSession();
        // Sem conexão: devolve a última cópia desta leitura, se houver.
        if (cacheUser && isNetworkError(e)) {
          const saved = await readRead<T>(cacheUser, path);
          if (saved) return saved.data;
          // Detalhe nunca aberto: monta a partir das listas guardadas (Meus alimentos / Minhas receitas).
          const one = /^\/api\/(foods|recipes)\/([^/?]+)(\?|$)/.exec(path);
          if (one) {
            const id = decodeURIComponent(one[2]!);
            if (one[1] === "foods") {
              const list = await readRead<{ foods: Food[] }>(cacheUser, "/api/foods");
              const hit = list?.data.foods.find((f) => f._id === id) ?? cachedFood(id);
              if (hit) return { food: hit, mine: hit.ownerId === cacheUser } as T;
            } else {
              const list = await readRead<{ recipes: ResolvedRecipe[] }>(cacheUser, "/api/recipes");
              const hit = list?.data.recipes.find((r) => r._id === id);
              if (hit) return { recipe: hit } as T;
            }
          }
        }
        throw e;
      }
    },
    [token, user, clearSession],
  );

  const value = useMemo<AuthState>(
    () => ({
      status,
      user,
      token,
      error,
      busy,
      signIn,
      signInWithIdToken,
      signOut,
      retry: restore,
      setUser: (u: User) => {
        setUser(u);
        void saveCachedUser(u);
      },
      call,
    }),
    [status, user, token, error, busy, signIn, signInWithIdToken, signOut, restore, call],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
