import { randomUUID } from "node:crypto";
import { MongoServerError, type Db } from "mongodb";
import { BODY_FIELD_KEYS, customValuesError, photoPosesError, type BodyLog } from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections, type BodyPhoto } from "./mongodb.ts";
import { photoStore, photoStoreFor, sniffImageType, type StoredPhoto } from "./photoStore.ts";
import type { output } from "zod";
import type { bodyLogInput } from "./schemas.ts";

/**
 * Registros corporais (um por dia) e as fotos deles.
 *
 * Fotos: o app envia cada foto antes (POST /api/body/photos, recebe um id) e
 * depois salva o registro com a lista { id, pose }. Foto enviada e nunca salva
 * num registro é apagada depois de 1 dia. Excluir um registro guarda uma cópia
 * por RESTORE_WINDOW_MS para o "Desfazer"; passado esse tempo, o registro e as
 * fotos são apagados de vez (na próxima chamada do usuário).
 */

export type BodyLogInput = output<typeof bodyLogInput>;

/** Tamanho máximo de uma foto. A Vercel limita o corpo da requisição a 4,5 MB; o app comprime antes (~0,5 MB). */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
/** Por quanto tempo um registro excluído pode ser restaurado. */
export const RESTORE_WINDOW_MS = 10 * 60 * 1000;
/** Depois disso, foto enviada e não usada em nenhum registro é apagada. */
export const ORPHAN_PHOTO_MS = 24 * 3600 * 1000;
/** Fotos enviadas e ainda não salvas num registro, por usuário. */
const MAX_PENDING_PHOTOS = 30;

const duplicateDate = (date: string) => {
  const [y, m, d] = date.split("-");
  return new HttpError(409, `Já existe um registro em ${d}/${m}/${y}`);
};
const isDuplicateKey = (e: unknown) => e instanceof MongoServerError && e.code === 11000;

/** Apaga fotos (bytes e metadados). */
async function deletePhotos(db: Db, photos: BodyPhoto[]): Promise<void> {
  if (!photos.length) return;
  for (const storage of ["blob", "mongo"] as const) {
    const keys = photos.filter((p) => p.storage === storage).map((p) => p.key);
    if (keys.length) await photoStoreFor(db, storage).delete(keys);
  }
  await collections(db).bodyPhotos.deleteMany({ _id: { $in: photos.map((p) => p._id) } });
}

/** Apaga de vez os registros excluídos há mais de RESTORE_WINDOW_MS e as fotos órfãs antigas do usuário. */
export async function purgeExpired(db: Db, userId: string, now = Date.now()): Promise<void> {
  const c = collections(db);
  const expired = await c.deletedBodyLogs
    .find({ ownerId: userId, deletedAt: { $lt: new Date(now - RESTORE_WINDOW_MS) } }, { projection: { _id: 1 } })
    .toArray();
  const expiredIds = expired.map((l) => l._id);
  const orphanBefore = new Date(now - ORPHAN_PHOTO_MS).toISOString();
  const photos = await c.bodyPhotos
    .find({
      ownerId: userId,
      $or: [{ logId: { $in: expiredIds } }, { logId: null, createdAt: { $lt: orphanBefore } }],
    })
    .toArray();
  await deletePhotos(db, photos);
  if (expiredIds.length) await c.deletedBodyLogs.deleteMany({ _id: { $in: expiredIds }, ownerId: userId });
}

export async function listBodyLogs(db: Db, userId: string): Promise<BodyLog[]> {
  await purgeExpired(db, userId);
  return collections(db).bodyLogs.find({ ownerId: userId }).sort({ date: -1 }).toArray();
}

export async function getBodyLog(db: Db, userId: string, id: string): Promise<BodyLog> {
  const log = await collections(db).bodyLogs.findOne({ _id: id, ownerId: userId });
  if (!log) throw new HttpError(404, "Registro não encontrado");
  return log;
}

/** Confere que as fotos são do usuário e estão livres (ou já neste registro). */
async function assertPhotos(db: Db, userId: string, input: BodyLogInput, logId: string): Promise<void> {
  const ids = input.photos.map((p) => p.id);
  if (!ids.length) return;
  const user = await collections(db).users.findOne({ _id: userId }, { projection: { "settings.bodyPoses": 1 } });
  const poseError = photoPosesError(user?.settings?.bodyPoses, input.photos.map((p) => p.pose));
  if (poseError) throw new HttpError(400, poseError);
  const found = await collections(db)
    .bodyPhotos.find({ _id: { $in: ids }, ownerId: userId, logId: { $in: [null, logId] } }, { projection: { _id: 1 } })
    .toArray();
  if (found.length !== ids.length) throw new HttpError(400, "Foto não encontrada. Envie a foto de novo.");
}

/** Confere que as medidas personalizadas enviadas existem nas medidas do usuário e estão na faixa. */
async function assertCustom(db: Db, userId: string, input: BodyLogInput): Promise<void> {
  if (!input.custom || !Object.keys(input.custom).length) return;
  const user = await collections(db).users.findOne({ _id: userId }, { projection: { "settings.bodyMetrics": 1 } });
  const error = customValuesError(user?.settings?.bodyMetrics, input.custom);
  if (error) throw new HttpError(400, error);
}

/** Monta o documento a partir do que o app enviou (campos ausentes ficam de fora). */
function buildLog(userId: string, id: string, input: BodyLogInput, createdAt: string): BodyLog {
  const log: BodyLog = {
    _id: id,
    ownerId: userId,
    date: input.date,
    weightKg: input.weightKg,
    exam: input.exam,
    photos: input.photos,
    createdAt,
    updatedAt: new Date().toISOString(),
  };
  if (input.exam !== "weight") {
    for (const key of BODY_FIELD_KEYS) if (input[key] != null) log[key] = input[key];
  }
  if (input.custom && Object.keys(input.custom).length) log.custom = input.custom;
  if (input.note) log.note = input.note;
  return log;
}

export async function createBodyLog(db: Db, userId: string, input: BodyLogInput): Promise<BodyLog> {
  const c = collections(db);
  await purgeExpired(db, userId);
  const id = randomUUID();
  await assertPhotos(db, userId, input, id);
  await assertCustom(db, userId, input);
  const log = buildLog(userId, id, input, new Date().toISOString());
  try {
    await c.bodyLogs.insertOne(log);
  } catch (e) {
    if (isDuplicateKey(e)) throw duplicateDate(input.date);
    throw e;
  }
  if (log.photos.length) {
    await c.bodyPhotos.updateMany({ _id: { $in: log.photos.map((p) => p.id) }, ownerId: userId }, { $set: { logId: id } });
  }
  return log;
}

/** Substitui o registro pelo que o app enviou. Fotos tiradas do registro são apagadas. */
export async function updateBodyLog(db: Db, userId: string, id: string, input: BodyLogInput): Promise<BodyLog> {
  const c = collections(db);
  const current = await getBodyLog(db, userId, id);
  await assertPhotos(db, userId, input, id);
  await assertCustom(db, userId, input);
  const log = buildLog(userId, id, input, current.createdAt);
  try {
    await c.bodyLogs.replaceOne({ _id: id, ownerId: userId }, log);
  } catch (e) {
    if (isDuplicateKey(e)) throw duplicateDate(input.date);
    throw e;
  }
  const keep = new Set(log.photos.map((p) => p.id));
  if (keep.size) await c.bodyPhotos.updateMany({ _id: { $in: [...keep] }, ownerId: userId }, { $set: { logId: id } });
  const removed = await c.bodyPhotos.find({ ownerId: userId, logId: id, _id: { $nin: [...keep] } }).toArray();
  await deletePhotos(db, removed);
  return log;
}

/** Exclui o registro, guardando uma cópia para o "Desfazer". As fotos são apagadas quando a cópia expira. */
export async function deleteBodyLog(db: Db, userId: string, id: string): Promise<BodyLog> {
  const c = collections(db);
  const log = await getBodyLog(db, userId, id);
  await c.deletedBodyLogs.deleteOne({ _id: id });
  await c.deletedBodyLogs.insertOne({ ...log, deletedAt: new Date() });
  await c.bodyLogs.deleteOne({ _id: id, ownerId: userId });
  await purgeExpired(db, userId);
  return log;
}

/** Desfaz uma exclusão recente. */
export async function restoreBodyLog(db: Db, userId: string, id: string): Promise<BodyLog> {
  const c = collections(db);
  await purgeExpired(db, userId);
  const found = await c.deletedBodyLogs.findOne({ _id: id, ownerId: userId });
  if (!found) throw new HttpError(404, "Nada para desfazer");
  const { deletedAt: _d, ...log } = found;
  try {
    await c.bodyLogs.insertOne(log);
  } catch (e) {
    if (isDuplicateKey(e)) throw duplicateDate(log.date);
    throw e;
  }
  await c.deletedBodyLogs.deleteOne({ _id: id, ownerId: userId });
  return log;
}

/** Guarda uma foto enviada pelo app (ainda sem registro). */
export async function uploadPhoto(db: Db, userId: string, bytes: Uint8Array): Promise<{ _id: string }> {
  if (bytes.length === 0) throw new HttpError(400, "Envie uma imagem");
  if (bytes.length > MAX_PHOTO_BYTES) throw new HttpError(413, "Foto grande demais (máximo de 4 MB)");
  const contentType = sniffImageType(bytes);
  if (!contentType) throw new HttpError(415, "Envie uma imagem JPEG, PNG ou WebP");
  const c = collections(db);
  await purgeExpired(db, userId);
  if ((await c.bodyPhotos.countDocuments({ ownerId: userId, logId: null })) >= MAX_PENDING_PHOTOS) {
    throw new HttpError(429, "Muitas fotos enviadas sem salvar. Salve o registro ou tente mais tarde.");
  }
  const store = photoStore(db);
  const id = randomUUID();
  const photo: BodyPhoto = {
    _id: id,
    ownerId: userId,
    logId: null,
    storage: store.kind,
    key: `body/${userId}/${id}`,
    contentType,
    size: bytes.length,
    createdAt: new Date().toISOString(),
  };
  await store.put(photo.key, bytes, contentType);
  await c.bodyPhotos.insertOne(photo);
  return { _id: id };
}

/** Lê a foto, só se for do usuário. */
export async function readPhoto(db: Db, userId: string, photoId: string): Promise<StoredPhoto> {
  const photo = await collections(db).bodyPhotos.findOne({ _id: photoId, ownerId: userId });
  if (!photo) throw new HttpError(404, "Foto não encontrada");
  const stored = await photoStoreFor(db, photo.storage).get(photo.key);
  if (!stored) throw new HttpError(404, "Foto não encontrada");
  return stored;
}

/** Apaga todos os registros corporais e fotos do usuário (para excluir a conta). */
export async function deleteAllBodyData(db: Db, userId: string): Promise<void> {
  const c = collections(db);
  await deletePhotos(db, await c.bodyPhotos.find({ ownerId: userId }).toArray());
  await c.bodyLogs.deleteMany({ ownerId: userId });
  await c.deletedBodyLogs.deleteMany({ ownerId: userId });
}
