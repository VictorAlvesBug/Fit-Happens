import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { getContributors } from "@/lib/progress";
import { contributorsQuery } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * GET /api/progress/contributors?from=2026-12-07&to=2026-12-13&nutrient=sodiumMg
 * Os alimentos (e ingredientes de receitas lançadas) que mais contribuíram com o nutriente no período.
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const query = contributorsQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  return Response.json(await getContributors(await getDb(), userId, query));
});
