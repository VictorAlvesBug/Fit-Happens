import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import * as SecureStore from "expo-secure-store";
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import type { User } from "@fit-happens/shared";
import { api, ApiError, isNetworkError } from "./api";
import { GOOGLE_WEB_CLIENT_ID } from "./config";

/**
 * Sessão do usuário:
 * - login com o Google no aparelho → ID token → POST /api/auth/google → token de sessão da API;
 * - o token fica no armazenamento seguro do Android (expo-secure-store);
 * - ao abrir o app, o token salvo é validado em GET /api/me.
 */

const TOKEN_KEY = "session-token";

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
  signOut: () => Promise<void>;
  /** Tenta de novo carregar a sessão salva (após erro de conexão). */
  retry: () => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth fora do AuthProvider");
  return ctx;
}

function describeSignInError(e: unknown): string | null {
  if (isErrorWithCode(e)) {
    switch (e.code) {
      case statusCodes.SIGN_IN_CANCELLED:
      case statusCodes.IN_PROGRESS:
        return null;
      case statusCodes.PLAY_SERVICES_NOT_AVAILABLE:
        return "O Google Play Services não está disponível ou precisa ser atualizado neste aparelho.";
      case "10":
      case "DEVELOPER_ERROR":
        return "O login com Google não está configurado para este app (pacote ou SHA-1 no Google Cloud). Código 10.";
      default:
        return `Não foi possível entrar com o Google (código ${e.code}).`;
    }
  }
  if (e instanceof ApiError) return e.message;
  return "Não foi possível entrar. Tente de novo.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const clearSession = useCallback(async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    setToken(null);
    setUser(null);
    setStatus("signedOut");
  }, []);

  const restore = useCallback(async () => {
    setError(null);
    const saved = await SecureStore.getItemAsync(TOKEN_KEY).catch(() => null);
    if (!saved) {
      setStatus("signedOut");
      return;
    }
    try {
      const { user } = await api<{ user: User }>("/api/me", { token: saved });
      setToken(saved);
      setUser(user);
      setStatus("signedIn");
    } catch (e) {
      if (isNetworkError(e)) {
        // Mantém o token salvo: a tela de login oferece "Tentar de novo".
        setError((e as ApiError).message);
        setStatus("signedOut");
      } else {
        await clearSession();
      }
    }
  }, [clearSession]);

  useEffect(() => {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });
    void restore();
  }, [restore]);

  const signIn = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (isCancelledResponse(response)) return;
      const idToken = response.data.idToken;
      if (!idToken) throw new Error("O Google não devolveu o ID token");
      const session = await api<{ token: string; user: User }>("/api/auth/google", { body: { idToken } });
      await SecureStore.setItemAsync(TOKEN_KEY, session.token);
      setToken(session.token);
      setUser(session.user);
      setStatus("signedIn");
    } catch (e) {
      setError(describeSignInError(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    await GoogleSignin.signOut().catch(() => {});
    await clearSession();
  }, [clearSession]);

  const value = useMemo<AuthState>(
    () => ({ status, user, token, error, busy, signIn, signOut, retry: restore, setUser }),
    [status, user, token, error, busy, signIn, signOut, restore],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
