/** Avisos (da equipe para todos) e mensagens (o que a pessoa enviou como feedback e as respostas da equipe). */
export const NOTICE_TITLE_MAX = 80;
export const NOTICE_MAX_CHARS = 1000;
export const REPLY_MAX_CHARS = 1000;

export interface NoticeView {
  _id: string;
  title: string;
  text: string;
  /** Quando foi publicado (ISO). */
  publishedAt: string;
  /** Publicado depois da última vez que a pessoa abriu a aba Avisos. */
  unread: boolean;
}

/** Em que pé está um feedback enviado: o selo da aba Mensagens. */
export type FeedbackStatus = "sent" | "seen" | "answered";
export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = { sent: "Enviado", seen: "Visto pela equipe", answered: "Respondido" };

export interface MyFeedbackView {
  _id: string;
  type: "suggestion" | "bug" | "opinion";
  text: string;
  photos: number;
  createdAt: string;
  status: FeedbackStatus;
  reply?: { text: string; createdAt: string; unread: boolean };
}

export interface InboxSummary {
  /** Avisos publicados que a pessoa ainda não viu. */
  notices: number;
  /** Respostas da equipe que a pessoa ainda não viu. */
  replies: number;
}

/** ---- Administração (só a conta administradora; ver apps/api/src/lib/admin.ts) ---- */
export type AdminFeedbackFilter = "all" | "new" | "bug" | "suggestion" | "handled" | "opinion";

export interface AdminNoticeView {
  _id: string;
  title: string;
  text: string;
  status: "draft" | "published";
  createdAt: string;
  publishedAt?: string;
  /** Quantas pessoas já abriram a aba Avisos depois da publicação. */
  reads: number;
}

export interface AdminFeedbackView {
  _id: string;
  type: "suggestion" | "bug" | "opinion";
  /** Nome de usuário de quem enviou (sem @). */
  handle: string;
  text: string;
  photos: number;
  createdAt: string;
  /** Ainda não aberto pela administração. */
  isNew: boolean;
  handled: boolean;
}

export interface AdminFeedbackDetail extends AdminFeedbackView {
  appVersion: string;
  device: string;
  reply?: { text: string; createdAt: string };
}

export interface AdminSummary {
  notices: { published: number; drafts: number };
  feedback: { total: number; news: number };
  /** Criadores aprovados (podem publicar receitas). */
  creators: number;
  /** Receitas fora do ar por denúncias, esperando decisão. */
  reports: number;
  testers?: number;
}

export interface AdminStats {
  signups: number;
  signupsThisWeek: number;
  active7d: number;
  entriesToday: number;
  newFeedback: number;
  accounts: { handle: string; emailMasked: string; createdAt: string; lastAccess?: string }[];
}
