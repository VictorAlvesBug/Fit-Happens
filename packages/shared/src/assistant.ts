/** Acesso para assistente: chaves que um assistente de IA usa para ler (e, se a chave permitir, criar e editar) a conta (via MCP). */

export const ASSISTANT_KEY_MAX = 5;
export const ASSISTANT_KEY_VALIDITY = ["30d", "90d", "none"] as const;
export type AssistantKeyValidity = (typeof ASSISTANT_KEY_VALIDITY)[number];
export const ASSISTANT_KEY_VALIDITY_DAYS: Record<AssistantKeyValidity, number | null> = { "30d": 30, "90d": 90, none: null };
export const ASSISTANT_KEY_NAME_MAX = 40;

/** Chave como a lista do app a mostra (nunca traz a chave nem o hash). */
export interface AssistantKeyView {
  _id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** null = sem validade. */
  expiresAt: string | null;
  /** Se o assistente também pode ler peso, medidas e notas do corpo (fotos do corpo nunca). */
  includeBody: boolean;
  /** Se o assistente também pode criar e editar (lançamentos, alimentos, receitas, favoritas). Nunca exclui. */
  allowWrite: boolean;
}
