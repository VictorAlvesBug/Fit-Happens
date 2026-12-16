import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { refreshEntries } from "@/lib/recipes";
import { refreshMany } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** POST /api/diary/refresh-many { ids }: atualiza vários lançamentos de receita com a receita atual. */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { ids } = await readJson(req, refreshMany);
  return Response.json({ updated: await refreshEntries(await getDb(), userId, ids) });
});
