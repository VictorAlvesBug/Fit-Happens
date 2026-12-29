import { withPlan } from "@/lib/billing";
import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { settingsPatch } from "@/lib/schemas";
import { updateSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/me/settings: altera só os campos enviados das configurações
 * (tema, idioma, modo de carboidrato, refeições, metas, perfil, primeiro acesso).
 * Devolve o usuário atualizado. Remover refeição com lançamentos: use PUT /api/me/meals.
 */
export const PATCH = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { goalsFrom, ...patch } = await readJson(req, settingsPatch);
  const user = await updateSettings(await getDb(), userId, patch, goalsFrom);
  return Response.json({ user: withPlan(user) });
});
