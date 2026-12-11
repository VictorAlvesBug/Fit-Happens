import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { deleteRecipe, getRecipe, updateRecipe } from "@/lib/recipes";
import { recipePatch } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/recipes/:id: receita calculada (nutrientes por 100 g da receita pronta). */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json({ recipe: await getRecipe(await getDb(), userId, id) });
});

/** PATCH /api/recipes/:id (só o dono; null remove description/cookedWeightG). 400 se criar ciclo. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const patch = await readJson(req, recipePatch);
  return Response.json({ recipe: await updateRecipe(await getDb(), userId, id, patch) });
});

/** DELETE /api/recipes/:id. 409 se for ingrediente de outra receita. Desfazer: POST .../restore. */
export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  await deleteRecipe(await getDb(), userId, id);
  return new Response(null, { status: 204 });
});
