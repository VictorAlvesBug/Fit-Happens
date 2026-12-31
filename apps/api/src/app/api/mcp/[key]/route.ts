import { handle } from "@/lib/http";
import { methodNotAllowed, serveMcp } from "@/lib/mcpHttp";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ key: string }> };

/** Mesmo servidor, com a chave no endereço, para assistentes que não aceitam cabeçalho de autorização. */
export const POST = handle(async (req: Request, { params }: Ctx) => serveMcp(req, (await params).key));
export const GET = async () => methodNotAllowed();
export const DELETE = async () => methodNotAllowed();
