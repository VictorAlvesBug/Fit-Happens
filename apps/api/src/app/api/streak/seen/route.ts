import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { achievementsSeen } from "@/lib/schemas";
import { markAchievementsSeen } from "@/lib/streak";

export const dynamic = "force-dynamic";

/** POST /api/streak/seen { keys } → marca conquistas como vistas (o aviso já foi mostrado). */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { keys } = await readJson(req, achievementsSeen);
  await markAchievementsSeen(await getDb(), userId, keys);
  return Response.json({ ok: true });
});
