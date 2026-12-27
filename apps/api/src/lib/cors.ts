/**
 * CORS para a versão web do app (outro domínio da Vercel, ex.: https://fit-happens.vercel.app).
 * Só origens da lista WEB_ORIGINS (separadas por vírgula) recebem permissão; nunca `*`.
 * Em desenvolvimento, localhost nas portas do Expo web (8081) e do Metro (19006) também vale.
 */
const DEV_ORIGINS = ["http://localhost:8081", "http://localhost:19006"];

export function allowedOrigins(env: string | undefined = process.env.WEB_ORIGINS, dev = process.env.NODE_ENV !== "production"): string[] {
  const configured = (env ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
  return dev ? [...configured, ...DEV_ORIGINS] : configured;
}

/** Cabeçalhos CORS para a origem do pedido, ou {} se ela não está liberada. */
export function corsHeaders(origin: string | null, allowed: string[] = allowedOrigins()): Record<string, string> {
  if (!origin || !allowed.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, X-Changed-At, X-Base",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
