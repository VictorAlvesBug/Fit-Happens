import { requireAdmin } from "@/lib/admin";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { setTesterStatus, updateTesterStatus } from "@/lib/testers";

export const dynamic = "force-dynamic";

/** PATCH /api/admin/testers/:id { status }: marca como cadastrado no Play Console (ou volta para aguardando). */
export const PATCH = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const db = await getDb();
  await requireAdmin(req, db, "testers.status", id);
  const { status } = await readJson(req, setTesterStatus);
  await updateTesterStatus(db, id, status);
  return Response.json({ ok: true });
});
