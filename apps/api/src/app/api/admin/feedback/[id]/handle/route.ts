import { handleFeedback, requireAdmin } from "@/lib/admin";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/admin/feedback/:id/handle: marca como tratado. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const db = await getDb();
  const { id } = await params;
  await requireAdmin(req, db, "feedback.handle", id);
  await handleFeedback(db, id);
  return Response.json({ ok: true });
});
