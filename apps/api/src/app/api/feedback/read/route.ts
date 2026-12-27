import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { markRepliesRead } from "@/lib/inbox";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** POST /api/feedback/read: marca as respostas da equipe como lidas (abrir a aba Mensagens). */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  await markRepliesRead(await getDb(), userId);
  return Response.json({ ok: true });
});
