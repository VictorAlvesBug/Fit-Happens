import { openAdminFeedback, requireAdmin } from "@/lib/admin";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/feedback/:id: detalhes. Abrir já marca como visto. */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const db = await getDb();
  const { id } = await params;
  await requireAdmin(req, db, "feedback.open", id);
  return Response.json({ feedback: await openAdminFeedback(db, id) });
});
