import { withPlan } from "@/lib/billing";
import { signSession, verifyGoogleIdToken } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { googleLogin } from "@/lib/schemas";
import { findOrCreateUser } from "@/lib/users";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/google  { idToken }
 * Valida o ID token do Google, cria o usuário no primeiro acesso e devolve
 * { token, user }. O token vai no cabeçalho Authorization: Bearer nas próximas chamadas.
 */
export const POST = handle(async (req: Request) => {
  const { idToken } = await readJson(req, googleLogin);
  const identity = await verifyGoogleIdToken(idToken);
  const user = await findOrCreateUser(await getDb(), identity);
  const token = await signSession(user._id);
  return Response.json({ token, user: withPlan(user) });
});
