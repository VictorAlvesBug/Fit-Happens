import { requireAdmin } from "@/lib/admin";
import { revokeCreator } from "@/lib/creators";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ handle: string }> };

/** DELETE /api/admin/creators/:handle: retira a aprovação. Só administração. */
export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const db = await getDb();
  const { handle: h } = await params;
  await requireAdmin(req, db, "admin.creators.revoke", h);
  await revokeCreator(db, h);
  return Response.json({ ok: true });
});
