import { requireUser } from "@/lib/auth";
import { restoreEntries } from "@/lib/diary";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { restoreEntries as restoreSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** POST /api/diary/restore { ids }: desfaz uma exclusão (até 7 dias depois). */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { ids } = await readJson(req, restoreSchema);
  return Response.json({ entries: await restoreEntries(await getDb(), userId, ids) });
});
