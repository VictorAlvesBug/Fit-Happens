import { adminStats, requireAdmin } from "@/lib/admin";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** GET /api/admin/stats: números agregados e lista básica de contas (nome de usuário, e-mail mascarado, datas). Sem dados de saúde. */
export const GET = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "stats");
  return Response.json(await adminStats(db));
});
