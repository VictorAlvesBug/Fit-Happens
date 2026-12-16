import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { refreshEntryFood } from "@/lib/foodStatus";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/diary/:id/refresh-food: troca os valores do lançamento pelos do alimento atual. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json({ entry: await refreshEntryFood(await getDb(), userId, id) });
});
