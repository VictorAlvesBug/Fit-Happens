import { requireAdmin } from "@/lib/admin";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { listAdminTesters } from "@/lib/testers";

export const dynamic = "force-dynamic";

/** GET /api/admin/testers: todas as contas, com convite e se baixou o app (só administração). */
export const GET = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "testers.list");
  return Response.json(await listAdminTesters(db));
});
