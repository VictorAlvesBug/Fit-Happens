import { z } from "zod";
import { applyRevenueCatEvent, webhookAuthorized } from "@/lib/billing";
import { handle, HttpError, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const payload = z.object({
  event: z
    .object({
      id: z.string().optional(),
      type: z.string(),
      app_user_id: z.string().optional(),
      original_app_user_id: z.string().optional(),
      product_id: z.string().optional(),
      period_type: z.string().optional(),
      event_timestamp_ms: z.number().optional(),
      expiration_at_ms: z.number().nullish(),
      grace_period_expiration_at_ms: z.number().nullish(),
    })
    .passthrough(),
});

/**
 * POST /api/billing/revenuecat: webhook da RevenueCat (compras, renovações, cancelamentos...).
 * Autenticado pelo cabeçalho Authorization, que deve ser igual a REVENUECAT_WEBHOOK_AUTH.
 * Sempre responde 200 a eventos válidos (mesmo ignorados), para a RevenueCat não repetir o envio.
 */
export const POST = handle(async (req: Request) => {
  if (!webhookAuthorized(req.headers.get("authorization"))) throw new HttpError(401, "Não autorizado");
  const { event } = await readJson(req, payload);
  const result = await applyRevenueCatEvent(await getDb(), event);
  console.log("revenuecat", event.type, event.id ?? "", result);
  return Response.json({ ok: true, result });
});
