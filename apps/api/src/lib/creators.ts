import type { Db } from "mongodb";
import { isValidHandle, type AdminCreator } from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";

/** Criadores aprovados pela administração, do mais antigo ao mais novo. Sem e-mail. */
export async function listCreators(db: Db): Promise<AdminCreator[]> {
  const users = await collections(db).users.find({ creatorSince: { $exists: true } }).sort({ creatorSince: 1 }).toArray();
  return users.map((u) => ({ handle: u.handle ?? "", name: u.name, since: u.creatorSince! }));
}

/** Aprova uma pessoa pelo @usuário. Aprovar quem já é criador não muda a data. */
export async function approveCreator(db: Db, handle: string): Promise<AdminCreator> {
  if (!isValidHandle(handle)) throw new HttpError(400, "Nome de usuário inválido.");
  const users = collections(db).users;
  const user = await users.findOne({ handle });
  if (!user) throw new HttpError(404, "Não existe ninguém com esse nome de usuário.");
  const since = user.creatorSince ?? new Date().toISOString();
  if (!user.creatorSince) await users.updateOne({ _id: user._id }, { $set: { creatorSince: since } });
  return { handle, name: user.name, since };
}

/** Retira a aprovação. As receitas já publicadas saem do ar na etapa de publicação (a checagem fica em requireCreator). */
export async function revokeCreator(db: Db, handle: string): Promise<void> {
  const res = await collections(db).users.updateOne({ handle }, { $unset: { creatorSince: "" } });
  if (res.matchedCount === 0) throw new HttpError(404, "Não existe ninguém com esse nome de usuário.");
}

/** Barra quem não é criador aprovado (usado pela publicação de receitas). */
export async function requireCreator(db: Db, userId: string): Promise<void> {
  const user = await collections(db).users.findOne({ _id: userId }, { projection: { creatorSince: 1 } });
  if (!user?.creatorSince) throw new HttpError(403, "Só criadores aprovados podem publicar receitas.");
}
