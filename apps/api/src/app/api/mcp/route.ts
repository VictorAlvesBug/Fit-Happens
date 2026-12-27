import { handle } from "@/lib/http";
import { methodNotAllowed, serveMcp } from "@/lib/mcpHttp";

export const dynamic = "force-dynamic";

/** Servidor MCP (só leitura). Chave: Authorization: Bearer fh_live_… */
export const POST = handle(async (req: Request) => serveMcp(req));
export const GET = async () => methodNotAllowed();
export const DELETE = async () => methodNotAllowed();
