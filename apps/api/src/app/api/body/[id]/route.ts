import { requireUser } from "@/lib/auth";
import { deleteBodyLog, getBodyLog, updateBodyLog } from "@/lib/body";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { bodyLogInput } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/body/:id */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json({ log: await getBodyLog(await getDb(), userId, id) });
});

/** PUT /api/body/:id: substitui o registro (mesmo corpo do POST). Fotos que saíram da lista são apagadas. */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const input = await readJson(req, bodyLogInput);
  return Response.json({ log: await updateBodyLog(await getDb(), userId, id, input) });
});

/** DELETE /api/body/:id: dá para desfazer por alguns minutos (POST /api/body/restore). */
export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  await deleteBodyLog(await getDb(), userId, id);
  return new Response(null, { status: 204 });
});
