import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { inboxSummary } from "@/lib/inbox";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** GET /api/inbox: quantos avisos e respostas ainda não foram vistos ({ notices, replies }). */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  return Response.json(await inboxSummary(await getDb(), userId));
});
