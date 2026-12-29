import { requireUser } from "@/lib/auth";
import { createAssistantKey, listAssistantKeys, newAssistantKey } from "@/lib/assistantKeys";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** GET /api/assistant-keys: as chaves de acesso para assistente da própria pessoa (nunca traz a chave). */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  return Response.json({ keys: await listAssistantKeys(await getDb(), userId) });
});

/** POST /api/assistant-keys { name, validity?, includeBody?, allowWrite? }: gera uma chave. A chave só vem nesta resposta. */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, newAssistantKey);
  return Response.json(await createAssistantKey(await getDb(), userId, input), { status: 201, headers: { "cache-control": "no-store" } });
});
