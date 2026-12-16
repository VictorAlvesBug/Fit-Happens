import { requireUser } from "@/lib/auth";
import { createBodyLog, listBodyLogs } from "@/lib/body";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { bodyLogInput } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** GET /api/body: registros corporais do usuário, do mais recente para o mais antigo. */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  return Response.json({ logs: await listBodyLogs(await getDb(), userId) });
});

/** POST /api/body { date, weightKg, exam?, bodyFatPct?, …, photos?: [{ id, pose }], note? }: novo registro (um por dia). */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, bodyLogInput);
  return Response.json({ log: await createBodyLog(await getDb(), userId, input) }, { status: 201 });
});
