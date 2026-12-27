import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { listNotices } from "@/lib/inbox";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** GET /api/notices: avisos publicados da equipe, do mais novo ao mais antigo ({ notices }). */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  return Response.json({ notices: await listNotices(await getDb(), userId) });
});
