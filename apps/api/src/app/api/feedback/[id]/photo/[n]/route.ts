import { requireUser } from "@/lib/auth";
import { readMyFeedbackPhoto } from "@/lib/feedback";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; n: string }> };

/** GET /api/feedback/:id/photo/:n: a foto n (1 a 3) de uma mensagem SUA, lida pela API (o armazenamento é privado). */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id, n } = await params;
  const photo = await readMyFeedbackPhoto(await getDb(), userId, id, Number(n));
  return new Response(photo.body as BodyInit, {
    headers: { "content-type": photo.contentType, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" },
  });
});
