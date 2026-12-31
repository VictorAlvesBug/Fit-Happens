import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { FEEDBACK_MAX_CHARS, FEEDBACK_MAX_PHOTOS, FEEDBACK_TYPES, type FeedbackType } from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections, type Feedback } from "./mongodb.ts";
import { photoStore, photoStoreFor, sniffImageType } from "./photoStore.ts";

/** Tamanho máximo de cada foto (o app reduz antes; a Vercel limita o corpo da requisição a 4,5 MB no total). */
export const MAX_FEEDBACK_PHOTO_BYTES = 2 * 1024 * 1024;
/** Mensagens por usuário nas últimas 24 horas. */
export const MAX_FEEDBACK_PER_DAY = 10;

export interface FeedbackInput {
  type: string;
  text: string;
  appVersion?: string;
  device?: string;
}

/** Guarda o feedback e as fotos. Só o dono (e quem lê o banco) vê. */
export async function createFeedback(db: Db, userId: string, input: FeedbackInput, photos: Uint8Array[]): Promise<{ _id: string }> {
  if (!(FEEDBACK_TYPES as readonly string[]).includes(input.type)) throw new HttpError(400, "Escolha o tipo: sugestão, problema ou opinião");
  const text = input.text.trim();
  if (!text) throw new HttpError(400, "Escreva a mensagem");
  if ([...text].length > FEEDBACK_MAX_CHARS) throw new HttpError(400, `A mensagem passa de ${FEEDBACK_MAX_CHARS} caracteres`);
  if (photos.length > FEEDBACK_MAX_PHOTOS) throw new HttpError(400, `No máximo ${FEEDBACK_MAX_PHOTOS} fotos`);
  const types = photos.map((bytes) => {
    if (bytes.length === 0) throw new HttpError(400, "Uma das fotos está vazia");
    if (bytes.length > MAX_FEEDBACK_PHOTO_BYTES) throw new HttpError(413, "Foto grande demais (máximo de 2 MB cada)");
    const contentType = sniffImageType(bytes);
    if (!contentType) throw new HttpError(415, "Envie imagens JPEG, PNG ou WebP");
    return contentType;
  });
  const c = collections(db);
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  if ((await c.feedback.countDocuments({ ownerId: userId, createdAt: { $gte: since } })) >= MAX_FEEDBACK_PER_DAY) {
    throw new HttpError(429, "Você já enviou várias mensagens hoje. Tente de novo amanhã.");
  }
  const id = randomUUID();
  const store = photoStore(db);
  const stored: Feedback["photos"] = [];
  for (const [i, bytes] of photos.entries()) {
    const key = `feedback/${userId}/${id}/${i + 1}`;
    await store.put(key, bytes, types[i]!);
    stored.push({ key, storage: store.kind, contentType: types[i]!, size: bytes.length });
  }
  const doc: Feedback = {
    _id: id,
    ownerId: userId,
    type: input.type as FeedbackType,
    text,
    appVersion: (input.appVersion ?? "").slice(0, 40),
    device: (input.device ?? "").slice(0, 80),
    photos: stored,
    createdAt: new Date().toISOString(),
  };
  await c.feedback.insertOne(doc);
  return { _id: id };
}

/** Apaga os feedbacks do usuário e as fotos (para excluir a conta). */
export async function deleteAllFeedback(db: Db, userId: string): Promise<void> {
  const c = collections(db);
  const all = await c.feedback.find({ ownerId: userId }).toArray();
  for (const storage of ["blob", "mongo"] as const) {
    const keys = all.flatMap((f) => f.photos.filter((p) => p.storage === storage).map((p) => p.key));
    if (keys.length) await photoStoreFor(db, storage).delete(keys);
  }
  await c.feedback.deleteMany({ ownerId: userId });
}

/** A foto n (1 a 3) de uma mensagem do próprio usuário. Mensagem de outra pessoa responde 404 (não revela que existe). */
export async function readMyFeedbackPhoto(db: Db, userId: string, id: string, n: number) {
  const f = await collections(db).feedback.findOne({ _id: id, ownerId: userId });
  const p = f?.photos[n - 1];
  if (!f || !p) throw new HttpError(404, "Foto não encontrada");
  const stored = await photoStoreFor(db, p.storage).get(p.key);
  if (!stored) throw new HttpError(404, "Foto não encontrada");
  return stored;
}
