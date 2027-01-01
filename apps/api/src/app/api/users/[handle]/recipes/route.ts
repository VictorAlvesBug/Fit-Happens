import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { listPublicRecipes } from "@/lib/publicRecipes";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ handle: string }> };

/** GET /api/users/:handle/recipes?offset=0: receitas publicadas da pessoa (50 por página). 404 se o perfil estiver desligado. */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { handle: h } = await params;
  const offset = Number(new URL(req.url).searchParams.get("offset") ?? 0);
  return Response.json(await listPublicRecipes(await getDb(), userId, h, Number.isInteger(offset) && offset > 0 ? offset : 0));
});
