import { deleteNotice, requireAdmin, updateNotice } from "@/lib/admin";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { adminNoticeBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/admin/notices/:id { title, text, publish? }: edita (e publica um rascunho). */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const db = await getDb();
  const { id } = await params;
  await requireAdmin(req, db, "notices.update", id);
  await updateNotice(db, id, await readJson(req, adminNoticeBody));
  return Response.json({ ok: true });
});

/** DELETE /api/admin/notices/:id: apaga o aviso (some para todos). */
export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const db = await getDb();
  const { id } = await params;
  await requireAdmin(req, db, "notices.delete", id);
  await deleteNotice(db, id);
  return Response.json({ ok: true });
});
