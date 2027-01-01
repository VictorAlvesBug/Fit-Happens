import { requireAdmin } from "@/lib/admin";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { listReportedRecipes } from "@/lib/reports";

export const dynamic = "force-dynamic";

/** GET /api/admin/reports: receitas denunciadas (fora do ar primeiro). Só administração; sem e-mail de ninguém. */
export const GET = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "admin.reports.list");
  return Response.json({ recipes: await listReportedRecipes(db) });
});
