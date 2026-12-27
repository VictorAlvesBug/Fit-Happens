import { createNotice, listAdminNotices, requireAdmin } from "@/lib/admin";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { adminNoticeBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** GET /api/admin/notices: todos os avisos (rascunhos e publicados) com quantas pessoas leram. */
export const GET = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "notices.list");
  return Response.json({ notices: await listAdminNotices(db) });
});

/** POST /api/admin/notices { title, text, publish? }: cria um rascunho (ou já publica). */
export const POST = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "notices.create");
  const body = await readJson(req, adminNoticeBody);
  return Response.json(await createNotice(db, body), { status: 201 });
});
