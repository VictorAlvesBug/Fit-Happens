import { adminSummary, requireAdmin } from "@/lib/admin";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** GET /api/admin: 200 com os totais do menu da administração; 403 para qualquer outra conta. */
export const GET = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "admin.menu");
  return Response.json(await adminSummary(db));
});
