import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { getPublicProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ handle: string }> };

/** GET /api/users/:handle: perfil público de outra pessoa (só logado). 404 se o perfil estiver desligado. */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { handle: h } = await params;
  return Response.json(await getPublicProfile(await getDb(), userId, h));
});
