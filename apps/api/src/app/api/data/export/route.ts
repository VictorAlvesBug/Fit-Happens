import { requireUser } from "@/lib/auth";
import { exportAll } from "@/lib/dataExport";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/data/export → { files: [{ kind, filename, rows, csv }] }: alimentos próprios, receitas e lançamentos. */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  return Response.json({ files: await exportAll(await getDb(), userId) });
});
