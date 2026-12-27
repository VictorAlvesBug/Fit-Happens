import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { defaultUserSettings, deriveHandle, HANDLE_MAX, isValidHandle, type User } from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import type { GoogleIdentity } from "./auth.ts";
import { collections } from "./mongodb.ts";

/**
 * Encontra o usuário pela conta Google ou cria um novo com as configurações
 * padrão. Nome, e-mail e foto da conta são atualizados a cada login (sem foto no token, a anterior sai).
 */
export async function findOrCreateUser(db: Db, identity: GoogleIdentity): Promise<User> {
  const user = await collections(db).users.findOneAndUpdate(
    { googleId: identity.googleId },
    {
      $set: { email: identity.email, name: identity.name, ...(identity.picture ? { picture: identity.picture } : {}) },
      ...(identity.picture ? {} : { $unset: { picture: "" as const } }),
      $setOnInsert: {
        _id: randomUUID(),
        googleId: identity.googleId,
        // Só usuários novos passam pelo primeiro acesso; nos antigos o campo não existe (= concluído).
        settings: { ...defaultUserSettings(), onboardingDone: false },
        createdAt: new Date().toISOString(),
      },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (!user) throw new Error("Falha ao criar o usuário");
  return ensureHandle(db, user);
}

/** Primeiro nome de usuário livre a partir do nome da conta: "VictorAlves", "VictorAlves2", ... */
async function freeHandle(db: Db, name: string): Promise<string> {
  const base = deriveHandle(name);
  for (let n = 1; n < 1000; n++) {
    const suffix = n === 1 ? "" : String(n);
    const candidate = base.slice(0, HANDLE_MAX - suffix.length) + suffix;
    if (!(await collections(db).users.findOne({ handle: candidate }, { projection: { _id: 1 } }))) return candidate;
  }
  throw new Error("Sem nome de usuário livre");
}

/** Quem ainda não tem nome de usuário recebe um (sugerido pelo nome da conta). */
export async function ensureHandle(db: Db, user: User): Promise<User> {
  if (user.handle) return user;
  const handle = await freeHandle(db, user.name);
  const updated = await collections(db).users.findOneAndUpdate({ _id: user._id, handle: { $exists: false } }, { $set: { handle } }, { returnDocument: "after" });
  return updated ?? (await getUser(db, user._id)) ?? user;
}

/** O nome de usuário é válido e está livre (o próprio nome atual do usuário conta como livre)? */
export async function handleAvailable(db: Db, userId: string, handle: string): Promise<{ valid: boolean; available: boolean }> {
  if (!isValidHandle(handle)) return { valid: false, available: false };
  const owner = await collections(db).users.findOne({ handle }, { projection: { _id: 1 } });
  return { valid: true, available: !owner || owner._id === userId };
}

/** Troca o nome de usuário. Único pelo texto exato; o antigo fica livre na hora. */
export async function setHandle(db: Db, userId: string, handle: string): Promise<User> {
  if (!isValidHandle(handle)) throw new HttpError(400, "Use de 3 a 20 letras, números ou _ (sem espaços).");
  try {
    const user = await collections(db).users.findOneAndUpdate({ _id: userId }, { $set: { handle } }, { returnDocument: "after" });
    if (!user) throw new HttpError(404, "Usuário não encontrado");
    return user;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if ((e as { code?: number }).code === 11000) throw new HttpError(409, "Esse nome de usuário já está em uso.");
    throw e;
  }
}

export async function getUser(db: Db, userId: string): Promise<User | null> {
  const user = await collections(db).users.findOne({ _id: userId });
  return user ? ensureHandle(db, user) : null;
}
