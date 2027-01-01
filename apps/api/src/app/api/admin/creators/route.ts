import { requireAdmin } from "@/lib/admin";
import { approveCreator, listCreators } from "@/lib/creators";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { creatorApprove } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** GET /api/admin/creators: criadores aprovados (nome e @usuário, nunca e-mail). Só administração. */
export const GET = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "admin.creators.list");
  return Response.json({ creators: await listCreators(db) });
});

/** POST /api/admin/creators { handle }: aprova um criador pelo @usuário. */
export const POST = handle(async (req: Request) => {
  const db = await getDb();
  const { handle: h } = await readJson(req, creatorApprove);
  await requireAdmin(req, db, "admin.creators.approve", h);
  return Response.json({ creator: await approveCreator(db, h) });
});
