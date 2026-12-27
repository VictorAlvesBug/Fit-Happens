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
