import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTVerifyGetKey } from "jose";
import { HttpError } from "./http.ts";

/**
 * Autenticação:
 * 1. O app faz login com o Google e envia o ID token para POST /api/auth/google.
 * 2. A API valida o token com as chaves públicas do Google (assinatura, emissor,
 *    audiência = nosso Client ID "Web", e-mail verificado).
 * 3. A API devolve um token de sessão próprio (JWT HS256), enviado depois no
 *    cabeçalho Authorization: Bearer <token>.
 */

const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const SESSION_ISSUER = "fit-happens";
const SESSION_TTL = "30d";

let googleKeys: JWTVerifyGetKey | undefined;

/** Troca as chaves do Google (só para testes, com chaves geradas localmente). */
export function setGoogleKeysForTests(keys: JWTVerifyGetKey | undefined) {
  googleKeys = keys;
}

function getGoogleKeys(): JWTVerifyGetKey {
  googleKeys ??= createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
  return googleKeys;
}

function googleAudiences(): string[] {
  const ids = (process.env.GOOGLE_WEB_CLIENT_ID ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (ids.length === 0) throw new Error("GOOGLE_WEB_CLIENT_ID não configurado (veja apps/api/.env.example).");
  return ids;
}

export interface GoogleIdentity {
  googleId: string;
  email: string;
  name: string;
  /** Foto da conta Google (https, servida pelo Google), quando o token traz. */
  picture?: string;
}

/** Só aceita endereço https de imagem servida pelo Google (googleusercontent.com): o resto é ignorado. */
export function googlePicture(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 500) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "googleusercontent.com" || url.hostname.endsWith(".googleusercontent.com")) ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Valida o ID token do Google. Lança HttpError 401 se for inválido. */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity> {
  const audience = googleAudiences();
  let payload;
  try {
    ({ payload } = await jwtVerify(idToken, getGoogleKeys(), { issuer: GOOGLE_ISSUERS, audience }));
  } catch {
    throw new HttpError(401, "Token do Google inválido ou expirado");
  }
  const { sub, email, email_verified, name, picture } = payload as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };
  if (!sub || !email) throw new HttpError(401, "Token do Google sem identificação do usuário");
  if (email_verified !== true) throw new HttpError(401, "E-mail do Google não verificado");
  const photo = googlePicture(picture);
  return { googleId: sub, email: email.toLowerCase(), name: name ?? email.split("@")[0]!.trim(), ...(photo ? { picture: photo } : {}) };
}

function sessionSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET ausente ou curto demais (mínimo 32 caracteres; veja apps/api/.env.example).");
  }
  return new TextEncoder().encode(secret);
}

/** Emite o token de sessão do usuário. */
export async function signSession(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuer(SESSION_ISSUER)
    .setIssuedAt()
    .setExpirationTime(SESSION_TTL)
    .sign(sessionSecret());
}

/** Valida o token de sessão e devolve o id do usuário. */
export async function verifySession(token: string): Promise<string> {
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), {
      issuer: SESSION_ISSUER,
      algorithms: ["HS256"],
    });
    if (!payload.sub) throw new Error("sem sub");
    return payload.sub;
  } catch {
    throw new HttpError(401, "Sessão inválida ou expirada");
  }
}

/** Exige Authorization: Bearer <token> e devolve o id do usuário. */
export async function requireUser(req: Request): Promise<string> {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match) throw new HttpError(401, "Faça login para continuar");
  return verifySession(match[1]!);
}
