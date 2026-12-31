import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  statusCodes,
} from "@react-native-google-signin/google-signin";
import { ApiError } from "./api";
import { GOOGLE_WEB_CLIENT_ID } from "./config";

/** Login com o Google no Android (a versão web usa o botão do Google: googleSignIn.web.ts). */

export const configureGoogle = () => GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });

/** ID token do Google, ou null se a pessoa cancelou. */
export async function signInWithGoogle(): Promise<string | null> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (isCancelledResponse(response)) return null;
  const idToken = response.data.idToken;
  if (!idToken) throw new Error("O Google não devolveu o ID token");
  return idToken;
}

export const signOutGoogle = () => GoogleSignin.signOut().catch(() => {});

export function describeSignInError(e: unknown): string | null {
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
