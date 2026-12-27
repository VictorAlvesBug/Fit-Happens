import type { Db } from "mongodb";
import type { InboxSummary, MyFeedbackView, NoticeView } from "@fit-happens/shared";
import { collections, type Feedback } from "./mongodb.ts";

/** Quantos avisos e respostas a pessoa ainda não viu (para o ponto vermelho dos Ajustes e o número de cada aba). */
export async function inboxSummary(db: Db, userId: string): Promise<InboxSummary> {
  const c = collections(db);
  const user = await c.users.findOne({ _id: userId }, { projection: { noticesReadAt: 1, createdAt: 1 } });
  // Quem acabou de entrar não recebe como "novos" os avisos de antes do cadastro.
  const since = user?.noticesReadAt ?? user?.createdAt ?? "";
  const [notices, replies] = await Promise.all([
    c.notices.countDocuments({ status: "published", publishedAt: { $gt: since } }),
    c.feedback.countDocuments({ ownerId: userId, "reply.text": { $exists: true }, "reply.readAt": { $exists: false } }),
  ]);
  return { notices, replies };
}

/** Avisos publicados, do mais novo ao mais antigo. */
export async function listNotices(db: Db, userId: string): Promise<NoticeView[]> {
  const c = collections(db);
  const user = await c.users.findOne({ _id: userId }, { projection: { noticesReadAt: 1, createdAt: 1 } });
  const since = user?.noticesReadAt ?? user?.createdAt ?? "";
  const items = await c.notices.find({ status: "published" }).sort({ publishedAt: -1 }).limit(100).toArray();
  return items.map((n) => ({ _id: n._id, title: n.title, text: n.text, publishedAt: n.publishedAt ?? n.createdAt, unread: (n.publishedAt ?? "") > since }));
}

/** Abrir a aba Avisos marca tudo como lido. */
export async function markNoticesRead(db: Db, userId: string): Promise<void> {
  await collections(db).users.updateOne({ _id: userId }, { $set: { noticesReadAt: new Date().toISOString() } });
}

export function feedbackStatus(f: Pick<Feedback, "seenAt" | "handledAt" | "reply">): MyFeedbackView["status"] {
  if (f.reply) return "answered";
  return f.seenAt || f.handledAt ? "seen" : "sent";
}

/** O que a pessoa enviou, do mais novo ao mais antigo, com o status e a resposta. Só os dela. */
export async function listMyFeedback(db: Db, userId: string): Promise<MyFeedbackView[]> {
  const items = await collections(db).feedback.find({ ownerId: userId }).sort({ createdAt: -1 }).limit(100).toArray();
  return items.map((f) => ({
    _id: f._id,
    type: f.type,
    text: f.text,
    photos: f.photos.length,
    createdAt: f.createdAt,
    status: feedbackStatus(f),
    ...(f.reply ? { reply: { text: f.reply.text, createdAt: f.reply.createdAt, unread: !f.reply.readAt } } : {}),
  }));
}

/** Abrir a aba Mensagens marca as respostas como lidas. */
export async function markRepliesRead(db: Db, userId: string): Promise<void> {
  await collections(db).feedback.updateMany(
    { ownerId: userId, "reply.text": { $exists: true }, "reply.readAt": { $exists: false } },
    { $set: { "reply.readAt": new Date().toISOString() } },
  );
}
