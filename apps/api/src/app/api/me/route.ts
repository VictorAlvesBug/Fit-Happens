import { requireUser } from "@/lib/auth";
import { handle, HttpError } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { getUser } from "@/lib/users";

export const dynamic = "force-dynamic";

/** GET /api/me: usuário logado, com as configurações. */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const user = await getUser(await getDb(), userId);
  if (!user) throw new HttpError(401, "Usuário não encontrado");
  return Response.json({ user });
});
