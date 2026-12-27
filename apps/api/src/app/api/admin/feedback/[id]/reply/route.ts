import { replyFeedback, requireAdmin } from "@/lib/admin";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { adminReplyBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/admin/feedback/:id/reply { text }: resposta em particular (só a conta que enviou vê); marca como tratado. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const db = await getDb();
  const { id } = await params;
  await requireAdmin(req, db, "feedback.reply", id);
  const { text } = await readJson(req, adminReplyBody);
  await replyFeedback(db, id, text);
  return Response.json({ ok: true }, { status: 201 });
});
