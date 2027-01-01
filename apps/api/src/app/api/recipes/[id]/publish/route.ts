import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { publishRecipe, unpublishRecipe } from "@/lib/recipes";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/recipes/:id/publish: publica no perfil (só criador aprovado, com perfil público ligado). */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json({ recipe: await publishRecipe(await getDb(), userId, id) });
});

/** DELETE /api/recipes/:id/publish: tira a receita do perfil. */
export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json({ recipe: await unpublishRecipe(await getDb(), userId, id) });
});
