import type { AdminFeedbackFilter } from "@fit-happens/shared";
import { listAdminFeedback, requireAdmin } from "@/lib/admin";
import { handle, HttpError } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const FILTERS: AdminFeedbackFilter[] = ["all", "new", "bug", "suggestion", "handled", "opinion"];

/** GET /api/admin/feedback?filter=all|new|bug|suggestion|handled|opinion: caixa de feedback, do mais novo ao mais antigo. */
export const GET = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "feedback.list");
  const filter = (new URL(req.url).searchParams.get("filter") ?? "all") as AdminFeedbackFilter;
  if (!FILTERS.includes(filter)) throw new HttpError(400, "Filtro inválido");
  return Response.json({ feedback: await listAdminFeedback(db, filter) });
});
