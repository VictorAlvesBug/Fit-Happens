import { withPlan } from "@/lib/billing";
import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { handlePatch } from "@/lib/schemas";
import { handleAvailable, setHandle } from "@/lib/users";

export const dynamic = "force-dynamic";

/** PATCH /api/me/handle { handle }: troca "Seu nome de usuário" (3 a 20 letras, números ou _, único). Devolve o usuário atualizado. */
export const PATCH = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { handle: next } = await readJson(req, handlePatch);
  return Response.json({ user: withPlan(await setHandle(await getDb(), userId, next)) });
});

/** GET /api/me/handle?value=nome: { valid, available }, para avisar na tela enquanto a pessoa digita. */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const value = new URL(req.url).searchParams.get("value") ?? "";
  return Response.json(await handleAvailable(await getDb(), userId, value));
});
