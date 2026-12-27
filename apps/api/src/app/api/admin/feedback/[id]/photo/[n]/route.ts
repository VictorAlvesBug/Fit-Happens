import { readFeedbackPhoto, requireAdmin } from "@/lib/admin";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; n: string }> };

/** GET /api/admin/feedback/:id/photo/:n: a foto n (1 a 3) do feedback, lida pela API (o armazenamento é privado). */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const db = await getDb();
  const { id, n } = await params;
  await requireAdmin(req, db, "feedback.photo", id);
  const photo = await readFeedbackPhoto(db, id, Number(n));
  return new Response(photo.body as BodyInit, {
    headers: { "content-type": photo.contentType, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" },
  });
});
