/** Perfil público: o que a pessoa escolhe mostrar a outras pessoas logadas. Começa desligado. */
export const PROFILE_BIO_MAX = 160;
export const PROFILE_NAME_MAX = 60;
export const PROFILE_LINKS_MAX = 5;
export const PROFILE_LINK_URL_MAX = 200;

export const PROFILE_LINK_KINDS = ["instagram", "youtube", "tiktok", "site", "other"] as const;
export type ProfileLinkKind = (typeof PROFILE_LINK_KINDS)[number];

export interface ProfileLink {
  kind: ProfileLinkKind;
  /** Endereço https completo. */
  url: string;
}

export interface UserProfile {
  /** Chave "Perfil público": desligado = ninguém vê o perfil nem as receitas públicas. */
  public: boolean;
  /** Nome mostrado no perfil (começa com o da conta Google). */
  displayName: string;
  bio?: string;
  links: ProfileLink[];
}

/** O que outra pessoa vê: nunca e-mail, diário, corpo nem metas. */
export interface PublicProfile {
  handle: string;
  name: string;
  /** Foto da conta Google; sem ela o app mostra as iniciais. */
  picture?: string;
  bio?: string;
  links: ProfileLink[];
  /** Quando a conta foi criada (AAAA-MM-DD). */
  memberSince: string;
}

/**
 * Normaliza um endereço digitado: aceita "instagram.com/x" (põe https://), recusa qualquer outro
 * protocolo (javascript:, http:, ftp:...) e endereços sem ponto no domínio. Devolve null se inválido.
 */
export function normalizeProfileUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw || raw.length > PROFILE_LINK_URL_MAX || /\s/.test(raw)) return null;
  const withProtocol = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  if (!url.hostname.includes(".") || url.hostname.endsWith(".")) return null;
  return url.toString();
}

/** Criador aprovado, como a administração o vê (sem e-mail). */
export interface AdminCreator {
  handle: string;
  name: string;
  since: string;
}

/** Receita publicada, como aparece na lista do perfil de quem publicou. */
export interface PublicRecipeSummary {
  _id: string;
  name: string;
  servings: number;
  /** Peso de 1 porção (g). */
  servingGrams: number;
  /** Valores por porção. */
  perServing: { kcal: number; carbs: number; fat: number; protein: number };
  publishedAt: string;
}
