import { requireAdmin } from "@/lib/admin";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { decideReport } from "@/lib/reports";
import { reportDecision } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/admin/reports/:id { decision: "restore" | "remove" }: devolve a receita ao ar ou a tira do perfil. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const db = await getDb();
  const { id } = await params;
  const { decision } = await readJson(req, reportDecision);
  await requireAdmin(req, db, `admin.reports.${decision}`, id);
  await decideReport(db, id, decision);
  return Response.json({ ok: true });
});
