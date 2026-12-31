import { NextResponse, type NextRequest } from "next/server";
import { corsHeaders } from "./lib/cors";

/** CORS das rotas /api/* para a versão web do app. Origens liberadas: variável WEB_ORIGINS. */
export function middleware(req: NextRequest) {
  const headers = corsHeaders(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers });
  const res = NextResponse.next();
  for (const [k, v] of Object.entries(headers)) res.headers.set(k, v);
  return res;
}

export const config = { matcher: "/api/:path*" };
