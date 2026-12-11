import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { defaultUserSettings, type User } from "@fit-happens/shared";
import type { GoogleIdentity } from "./auth.ts";
import { collections } from "./mongodb.ts";

/**
 * Encontra o usuário pela conta Google ou cria um novo com as configurações
 * padrão. Nome e e-mail são atualizados a cada login.
 */
export async function findOrCreateUser(db: Db, identity: GoogleIdentity): Promise<User> {
  const user = await collections(db).users.findOneAndUpdate(
    { googleId: identity.googleId },
    {
      $set: { email: identity.email, name: identity.name },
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
  return user;
}

export async function getUser(db: Db, userId: string): Promise<User | null> {
  return collections(db).users.findOne({ _id: userId });
}
