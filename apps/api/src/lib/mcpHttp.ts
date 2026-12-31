import { authenticateAssistantKey, bearerKey } from "./assistantKeys.ts";
import { HttpError } from "./http.ts";
import { getDb } from "./mongodb.ts";
import { handleMcpBody } from "./mcp.ts";

const MAX_BODY = 64 * 1024;

const unauthorized = () =>
  Response.json({ error: "Chave inválida, vencida ou revogada" }, { status: 401, headers: { "www-authenticate": 'Bearer realm="fit-happens"' } });

/** POST /api/mcp (chave no cabeçalho) ou /api/mcp/<chave> (para quem não consegue enviar cabeçalho). */
export async function serveMcp(req: Request, pathKey?: string): Promise<Response> {
  const db = await getDb();
  let auth;
  try {
    auth = await authenticateAssistantKey(db, pathKey ?? bearerKey(req));
  } catch (e) {
    if (e instanceof HttpError) return unauthorized();
    throw e;
  }
  const text = await req.text();
  if (text.length > MAX_BODY) return Response.json({ error: "Requisição grande demais" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }, { status: 400 });
  }
  const result = await handleMcpBody(db, auth, body);
  return result === null ? new Response(null, { status: 202 }) : Response.json(result);
}

/** O servidor não oferece fluxo (GET/DELETE): só POST, sem estado. */
export const methodNotAllowed = () => new Response(null, { status: 405, headers: { allow: "POST" } });
