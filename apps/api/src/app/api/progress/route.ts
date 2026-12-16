import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { getProgress } from "@/lib/progress";
import { progressQuery } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * GET /api/progress?from=2026-12-07&to=2026-12-13&group=day|week|month
 * Totais por dia (ou médias por semana/mês) com a meta de cada linha e o
 * resumo do período. Sem "from": desde o primeiro lançamento.
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const query = progressQuery.parse(params);
  return Response.json(await getProgress(await getDb(), userId, query));
});
