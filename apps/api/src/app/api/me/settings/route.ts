import { requireUser } from "@/lib/auth";
import { handle, HttpError, readJson } from "@/lib/http";
import { collections, getDb } from "@/lib/mongodb";
import { settingsPatch } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/me/settings: altera só os campos enviados das configurações
 * (tema, idioma, modo de carboidrato, refeições, metas). Devolve o usuário atualizado.
 */
export const PATCH = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const patch = await readJson(req, settingsPatch);
  const $set = Object.fromEntries(Object.entries(patch).map(([key, value]) => [`settings.${key}`, value]));
  if (Object.keys($set).length === 0) throw new HttpError(400, "Nada para alterar");

  const user = await collections(await getDb()).users.findOneAndUpdate(
    { _id: userId },
    { $set },
    { returnDocument: "after" },
  );
  if (!user) throw new HttpError(401, "Usuário não encontrado");
  return Response.json({ user });
});
