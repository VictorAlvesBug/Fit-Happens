import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { saveProfile } from "@/lib/profile";
import { profilePatch } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** PATCH /api/me/profile { public, displayName, bio?, links }: grava o perfil público. Devolve o usuário atualizado. */
export const PATCH = handle(async (req: Request) => {
  const userId = await requireUser(req);
  return Response.json({ user: await saveProfile(await getDb(), userId, await readJson(req, profilePatch)) });
});
