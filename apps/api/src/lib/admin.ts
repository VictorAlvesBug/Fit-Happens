import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import {
  NOTICE_MAX_CHARS,
  REPLY_MAX_CHARS,
  type AdminFeedbackDetail,
  type AdminFeedbackFilter,
  type AdminFeedbackView,
  type AdminNoticeView,
  type AdminStats,
  type AdminSummary,
} from "@fit-happens/shared";
import { requireUser } from "./auth.ts";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";
import { photoStoreFor, type StoredPhoto } from "./photoStore.ts";

/**
 * Administração: só quem tem o e-mail na variável ADMIN_EMAILS do servidor (separados por vírgula;
 * fica fora do código e do repositório). Não vê diário, medidas, metas nem fotos do corpo de ninguém;
 * só feedback, avisos e números agregados. Toda consulta fica registrada em `adminLog`.
 */
export const adminEmails = (): string[] =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

export async function requireAdmin(req: Request, db: Db, action: string, target?: string): Promise<string> {
  const userId = await requireUser(req);
  const user = await collections(db).users.findOne({ _id: userId }, { projection: { email: 1 } });
  if (!user || !adminEmails().includes(user.email.toLowerCase())) throw new HttpError(403, "Acesso restrito à administração");
  await db.collection("adminLog").insertOne({ _id: randomUUID() as never, at: new Date().toISOString(), adminId: userId, action, ...(target ? { target } : {}) });
  return userId;
}

const len = (s: string) => [...s].length;

export async function adminSummary(db: Db): Promise<AdminSummary> {
  const c = collections(db);
  const [published, drafts, total, news, creators, testers, reports] = await Promise.all([
    c.notices.countDocuments({ status: "published" }),
    c.notices.countDocuments({ status: "draft" }),
    c.feedback.countDocuments({}),
    c.feedback.countDocuments({ seenAt: { $exists: false } }),
    c.users.countDocuments({ creatorSince: { $exists: true } }),
    c.testers.countDocuments({ status: { $ne: "left" } }),
    c.recipes.countDocuments({ takenDownAt: { $exists: true } }),
  ]);
  return { notices: { published, drafts }, feedback: { total, news }, creators, testers, reports };
}

// ---------- Avisos ----------

export async function listAdminNotices(db: Db): Promise<AdminNoticeView[]> {
  const c = collections(db);
  const items = await c.notices.find({}).sort({ createdAt: -1 }).limit(200).toArray();
  return Promise.all(
    items.map(async (n) => ({
      _id: n._id,
      title: n.title,
      text: n.text,
      status: n.status,
      createdAt: n.createdAt,
      ...(n.publishedAt ? { publishedAt: n.publishedAt } : {}),
      reads: n.publishedAt ? await c.users.countDocuments({ noticesReadAt: { $gte: n.publishedAt } }) : 0,
    })),
  );
}

function checkNotice(text: string) {
  if (len(text) > NOTICE_MAX_CHARS) throw new HttpError(400, `O texto passa de ${NOTICE_MAX_CHARS} caracteres`);
}

export async function createNotice(db: Db, input: { title: string; text: string; publish?: boolean }): Promise<{ _id: string }> {
  checkNotice(input.text);
  const now = new Date().toISOString();
  const _id = randomUUID();
  await collections(db).notices.insertOne({
    _id,
    title: input.title,
    text: input.text,
    status: input.publish ? "published" : "draft",
    createdAt: now,
    ...(input.publish ? { publishedAt: now } : {}),
  });
  return { _id };
}

/** Edita título e texto; `publish` publica um rascunho (aviso já publicado só tem o texto corrigido). */
export async function updateNotice(db: Db, id: string, input: { title: string; text: string; publish?: boolean }): Promise<void> {
  checkNotice(input.text);
  const c = collections(db);
  const found = await c.notices.findOne({ _id: id });
  if (!found) throw new HttpError(404, "Aviso não encontrado");
  const set: Record<string, string> = { title: input.title, text: input.text };
  if (input.publish && found.status === "draft") {
    set.status = "published";
    set.publishedAt = new Date().toISOString();
  }
  await c.notices.updateOne({ _id: id }, { $set: set });
}

export async function deleteNotice(db: Db, id: string): Promise<void> {
  if ((await collections(db).notices.deleteOne({ _id: id })).deletedCount === 0) throw new HttpError(404, "Aviso não encontrado");
}

// ---------- Feedback ----------

async function handlesOf(db: Db, ids: string[]): Promise<Map<string, string>> {
  const users = await collections(db).users.find({ _id: { $in: [...new Set(ids)] } }, { projection: { handle: 1, name: 1 } }).toArray();
  return new Map(users.map((u) => [u._id, u.handle ?? u.name]));
}

export async function listAdminFeedback(db: Db, filter: AdminFeedbackFilter): Promise<AdminFeedbackView[]> {
  const q: Record<string, unknown> = {};
  if (filter === "new") q.seenAt = { $exists: false };
  else if (filter === "handled") q.handledAt = { $exists: true };
  else if (filter === "bug" || filter === "suggestion" || filter === "opinion") q.type = filter;
  const items = await collections(db).feedback.find(q).sort({ createdAt: -1 }).limit(200).toArray();
  const handles = await handlesOf(db, items.map((f) => f.ownerId));
  return items.map((f) => ({
    _id: f._id,
    type: f.type,
    handle: handles.get(f.ownerId) ?? "?",
    text: f.text,
    photos: f.photos.length,
    createdAt: f.createdAt,
    isNew: !f.seenAt,
    handled: !!f.handledAt,
  }));
}

/** Abrir os detalhes já marca como visto (some o ponto vermelho e a pessoa vê "Visto pela equipe"). */
export async function openAdminFeedback(db: Db, id: string): Promise<AdminFeedbackDetail> {
  const c = collections(db);
  const f = await c.feedback.findOne({ _id: id });
  if (!f) throw new HttpError(404, "Mensagem não encontrada");
  const wasNew = !f.seenAt;
  if (wasNew) await c.feedback.updateOne({ _id: id }, { $set: { seenAt: new Date().toISOString() } });
  const handles = await handlesOf(db, [f.ownerId]);
  return {
    _id: f._id,
    type: f.type,
    handle: handles.get(f.ownerId) ?? "?",
    text: f.text,
    photos: f.photos.length,
    createdAt: f.createdAt,
    isNew: wasNew,
    handled: !!f.handledAt,
    appVersion: f.appVersion,
    device: f.device,
    ...(f.reply ? { reply: { text: f.reply.text, createdAt: f.reply.createdAt } } : {}),
  };
}

export async function handleFeedback(db: Db, id: string): Promise<void> {
  const now = new Date().toISOString();
  const r = await collections(db).feedback.updateOne({ _id: id }, [{ $set: { handledAt: { $ifNull: ["$handledAt", now] }, seenAt: { $ifNull: ["$seenAt", now] } } }]);
  if (r.matchedCount === 0) throw new HttpError(404, "Mensagem não encontrada");
}

/** Resposta em particular: só a conta que enviou vê (aba Mensagens). Marca como tratado. Uma por mensagem. */
export async function replyFeedback(db: Db, id: string, text: string): Promise<void> {
  if (len(text) > REPLY_MAX_CHARS) throw new HttpError(400, `A resposta passa de ${REPLY_MAX_CHARS} caracteres`);
  const c = collections(db);
  const f = await c.feedback.findOne({ _id: id });
  if (!f) throw new HttpError(404, "Mensagem não encontrada");
  if (f.reply) throw new HttpError(409, "Esta mensagem já foi respondida");
  const now = new Date().toISOString();
  await c.feedback.updateOne({ _id: id }, { $set: { reply: { text, createdAt: now }, handledAt: f.handledAt ?? now, seenAt: f.seenAt ?? now } });
}

/** Foto n (1, 2 ou 3) de um feedback, para a administração. */
export async function readFeedbackPhoto(db: Db, id: string, n: number): Promise<StoredPhoto> {
  const f = await collections(db).feedback.findOne({ _id: id });
  const p = f?.photos[n - 1];
  if (!f || !p) throw new HttpError(404, "Foto não encontrada");
  const stored = await photoStoreFor(db, p.storage).get(p.key);
  if (!stored) throw new HttpError(404, "Foto não encontrada");
  return stored;
}

// ---------- Números e contas ----------

export const maskEmail = (email: string): string => {
  const [local = "", domain = ""] = email.split("@");
  const tld = domain.includes(".") ? domain.slice(domain.lastIndexOf(".")) : "";
  return `${local.slice(0, 1)}•••@•••${tld}`;
};

export async function adminStats(db: Db): Promise<AdminStats> {
  const c = collections(db);
  const day = 24 * 3600 * 1000;
  const weekAgo = new Date(Date.now() - 7 * day).toISOString();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const [signups, signupsThisWeek, active, entriesToday, newFeedback, recent] = await Promise.all([
    c.users.countDocuments({}),
    c.users.countDocuments({ createdAt: { $gte: weekAgo } }),
    c.diaryEntries.distinct("ownerId", { createdAt: { $gte: weekAgo } }),
    c.diaryEntries.countDocuments({ date: today }),
    c.feedback.countDocuments({ seenAt: { $exists: false } }),
    c.users.find({}, { projection: { handle: 1, name: 1, email: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(50).toArray(),
  ]);
  const last = await c.diaryEntries
    .aggregate<{ _id: string; at: string }>([{ $match: { ownerId: { $in: recent.map((u) => u._id) } } }, { $group: { _id: "$ownerId", at: { $max: "$createdAt" } } }])
    .toArray();
  const lastBy = new Map(last.map((l) => [l._id, l.at]));
  return {
    signups,
    signupsThisWeek,
    active7d: active.length,
    entriesToday,
    newFeedback,
    accounts: recent.map((u) => ({ handle: u.handle ?? u.name, emailMasked: maskEmail(u.email), createdAt: u.createdAt, ...(lastBy.get(u._id) ? { lastAccess: lastBy.get(u._id)! } : {}) })),
  };
}
