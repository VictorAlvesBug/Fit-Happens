import { DELETE_CONFIRMATION, deleteAccount } from "@/lib/account";
import { withPlan } from "@/lib/billing";
import { requireUser } from "@/lib/auth";
import { handle, HttpError, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { accountDelete } from "@/lib/schemas";
import { getUser } from "@/lib/users";

export const dynamic = "force-dynamic";

/** GET /api/me: usuário logado, com as configurações. */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const user = await getUser(await getDb(), userId);
  if (!user) throw new HttpError(401, "Usuário não encontrado");
  return Response.json({ user: withPlan(user) });
});

/**
 * DELETE /api/me { confirm: "EXCLUIR" }: exclui a conta e todos os dados do
 * usuário (lançamentos, notas, alimentos, receitas, registros e fotos). Sem volta.
 */
export const DELETE = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { confirm } = await readJson(req, accountDelete);
  if (confirm.trim().toUpperCase() !== DELETE_CONFIRMATION) throw new HttpError(400, `Digite ${DELETE_CONFIRMATION} para confirmar`);
  return Response.json(await deleteAccount(await getDb(), userId));
});
