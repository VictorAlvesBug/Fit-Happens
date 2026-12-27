import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { markNoticesRead } from "@/lib/inbox";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** POST /api/notices/read: marca todos os avisos como lidos (abrir a aba Avisos). */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  await markNoticesRead(await getDb(), userId);
  return Response.json({ ok: true });
});
