import { requireUser } from "@/lib/auth";
import { restoreBodyLog } from "@/lib/body";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { bodyRestore } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** POST /api/body/restore { id }: desfaz a exclusão de um registro corporal. */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { id } = await readJson(req, bodyRestore);
  return Response.json({ log: await restoreBodyLog(await getDb(), userId, id) });
});
