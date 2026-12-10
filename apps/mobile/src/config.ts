import Constants from "expo-constants";

/** Configuração lida de app.json (expo.extra). */
const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string; googleWebClientId?: string; e2eToken?: string };

export const API_URL = (extra.apiUrl ?? "https://fit-happens-api.vercel.app").replace(/\/$/, "");

/** Client ID OAuth "Web": o ID token do Google é emitido para ele e a API o valida. */
export const GOOGLE_WEB_CLIENT_ID = extra.googleWebClientId ?? "";

/** Só no APK do teste ponta a ponta do CI: sessão de um usuário de teste. */
export const E2E_TOKEN = extra.e2eToken;
