import { requireUser } from "@/lib/auth";
import { explodeEntry } from "@/lib/diary";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/diary/:id/explode
 * Troca a receita lançada por um lançamento por ingrediente (mesma refeição e dia).
 * → { created, removed, skipped }. Para desfazer: exclua os criados e restaure o removido.
 */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json(await explodeEntry(await getDb(), userId, id));
});
