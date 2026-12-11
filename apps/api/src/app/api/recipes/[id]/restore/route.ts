import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { restoreRecipe } from "@/lib/recipes";

export const dynamic = "force-dynamic";

/** POST /api/recipes/:id/restore: desfaz a exclusão (até 7 dias). */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json({ recipe: await restoreRecipe(await getDb(), userId, id) });
});
