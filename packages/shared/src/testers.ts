/** Convite para testadores do app Android (teste fechado da Play Store). Só no site. */

export const TESTER_CONSENT_VERSION = "2026-12-31";
export const TESTER_CONSENT_TEXT =
  "Concordo em guardar meu e-mail e meu WhatsApp para ser cadastrado como testador na Play Store e receber o aviso de que o app está disponível.";

export type TesterStatus = "waiting" | "added" | "left";

export interface TesterView {
  email: string;
  /** Só dígitos, com DDI (ex.: 5511900000000). */
  whatsapp: string;
  createdAt: string;
}

/** Instalação do app Android: da Play Store ou de um APK baixado por fora. */
export type AppSource = "play" | "apk";

export interface AppAccessReport {
  source: AppSource;
  /** Build instalado (número do CI). Ausente em app sem número. */
  build?: number;
}

/** Conta do app na Administração › Testadores. */
export interface AdminAccountView {
  _id: string;
  name: string;
  email: string;
  createdAt: string;
  /** Convite de testador desta conta, se houver. */
  invite?: TesterView & { _id: string; status: TesterStatus };
  /** "none" = ainda não baixou o app. `lastAt` é o último acesso pelo app Android. */
  download: { state: AppSource | "none"; lastAt?: string; build?: number };
}

export interface AdminTesters {
  total: number;
  viaInvite: number;
  accounts: AdminAccountView[];
}

export interface NewTester {
  /** E-mail da conta Google do celular Android. */
  email: string;
  whatsapp: string;
  consent: true;
}

/** Só dígitos; sem DDI (10 ou 11 dígitos) assume Brasil (55). Devolve null se não parecer um número. */
export function normalizeWhatsapp(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return "55" + digits;
  if (digits.length >= 12 && digits.length <= 15) return digits;
  return null;
}

export const isEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
