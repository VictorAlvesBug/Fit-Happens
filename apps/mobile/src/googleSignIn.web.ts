import { ApiError } from "./api";

/** Web: o login é feito pelo botão do Google (components/GoogleWebButton.web.tsx), que entrega o ID token. */
export const configureGoogle = () => {};
export const signInWithGoogle = async (): Promise<string | null> => null;
export const signOutGoogle = async () => {
  (globalThis as { google?: { accounts?: { id?: { disableAutoSelect?: () => void } } } }).google?.accounts?.id?.disableAutoSelect?.();
};

export function describeSignInError(e: unknown): string | null {
  if (e instanceof ApiError) return e.message;
  return "Não foi possível entrar. Tente de novo.";
}
