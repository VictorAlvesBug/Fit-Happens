import type { Db } from "mongodb";
import { normalizeProfileUrl, type PublicProfile, type User, type UserProfile } from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";

export interface ProfileInput {
  public: boolean;
  displayName: string;
  bio?: string;
  links: { kind: UserProfile["links"][number]["kind"]; url: string }[];
}

/** Grava o perfil do usuário. Endereços inválidos (não https, sem domínio) dão 400 com o número do link. */
export async function saveProfile(db: Db, userId: string, input: ProfileInput): Promise<User> {
  const links = input.links.map((l, i) => {
    const url = normalizeProfileUrl(l.url);
    if (!url) throw new HttpError(400, `Link ${i + 1}: informe um endereço https válido.`);
    return { kind: l.kind, url };
  });
  const profile: UserProfile = { public: input.public, displayName: input.displayName, ...(input.bio ? { bio: input.bio } : {}), links };
  const user = await collections(db).users.findOneAndUpdate({ _id: userId }, { $set: { profile } }, { returnDocument: "after" });
  if (!user) throw new HttpError(404, "Usuário não encontrado");
  return user;
}

/**
 * Perfil visto por outra pessoa logada. Só campos públicos (nunca e-mail, diário, corpo ou metas).
 * Perfil desligado = 404 para os outros; o próprio dono sempre vê (para "Ver como outras pessoas veem").
 */
export async function getPublicProfile(db: Db, viewerId: string, handle: string): Promise<{ profile: PublicProfile; preview: boolean }> {
  const user = await collections(db).users.findOne({ handle });
  const isMe = user?._id === viewerId;
  if (!user || (!user.profile?.public && !isMe)) throw new HttpError(404, "Este perfil não está disponível.");
  return {
    preview: isMe && !user.profile?.public,
    profile: {
      handle: user.handle!,
      name: user.profile?.displayName || user.name,
      ...(user.picture ? { picture: user.picture } : {}),
      ...(user.profile?.bio ? { bio: user.profile.bio } : {}),
      links: user.profile?.links ?? [],
      memberSince: user.createdAt.slice(0, 10),
    },
  };
}
