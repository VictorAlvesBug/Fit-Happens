import { requireUser } from "@/lib/auth";
import { getVisibleFood } from "@/lib/foods";
import { handle, HttpError, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { deleteFood, updateFood } from "@/lib/myFoods";
import { foodPatch } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/foods/:id: qualquer alimento visível (do sistema, meu ou público). `mine` diz se posso editar. */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const food = await getVisibleFood(await getDb(), userId, id);
  if (!food) throw new HttpError(404, "Alimento não encontrado");
  return Response.json({ food, mine: food.ownerId === userId });
});

/** PATCH /api/foods/:id (só o dono; null remove campos opcionais). Alimentos do sistema: 403. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const patch = await readJson(req, foodPatch);
  return Response.json({ food: await updateFood(await getDb(), userId, id, patch) });
});

/** DELETE /api/foods/:id (só o dono). 409 se for ingrediente de alguma receita. Desfazer: POST .../restore. */
export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  await deleteFood(await getDb(), userId, id);
  return new Response(null, { status: 204 });
});
