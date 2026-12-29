import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { streakQuery } from "@/lib/schemas";
import { getStreak } from "@/lib/streak";

export const dynamic = "force-dynamic";

/**
 * GET /api/streak?today=2026-12-28 → sequência de dias registrados, recorde, dias do mês e conquistas.
 * Um dia conta com pelo menos um lançamento; dia futuro não conta.
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { today } = streakQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  return Response.json(await getStreak(await getDb(), userId, today));
});
