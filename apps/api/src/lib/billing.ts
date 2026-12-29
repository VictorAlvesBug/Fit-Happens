import { timingSafeEqual } from "node:crypto";
import type { Db } from "mongodb";
import { planOf, type Subscription, type SubscriptionPeriod, type User } from "@fit-happens/shared";
import { collections } from "./mongodb.ts";

/** Cobrança ligada? Desligada (padrão), toda conta tem acesso aos recursos pagos, como antes da assinatura. */
export const billingEnabled = (): boolean => process.env.BILLING_ENABLED === "1";

/** O usuário com o plano de agora (`plan`) calculado, para as respostas da API. */
export function withPlan(user: User, now: Date = new Date()): User {
  return { ...user, plan: planOf(user.subscription, billingEnabled(), now) };
}

/** O usuário tem acesso aos recursos pagos agora? */
export const hasPaidPlan = (user: Pick<User, "subscription">, now: Date = new Date()): boolean =>
  planOf(user.subscription, billingEnabled(), now).paid;

/** O segredo do webhook confere com o cabeçalho Authorization (comparação em tempo constante)? */
export function webhookAuthorized(header: string | null): boolean {
  const secret = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Campos do evento da RevenueCat que usamos (o resto é ignorado). */
export interface RevenueCatEvent {
  id?: string;
  type: string;
  app_user_id?: string;
  original_app_user_id?: string;
  product_id?: string;
  period_type?: string;
  event_timestamp_ms?: number;
  expiration_at_ms?: number | null;
  grace_period_expiration_at_ms?: number | null;
}

/** Eventos que a RevenueCat envia só para nós testarmos a ligação. */
const IGNORED = new Set(["TEST"]);

/** Plano mensal ou anual, pelo id do produto (ex.: "...:annual"). Sem palavra reconhecida, não informa. */
export function periodOf(productId: string | undefined): SubscriptionPeriod | undefined {
  const id = (productId ?? "").toLowerCase();
  if (/annual|year|anual/.test(id)) return "annual";
  if (/month|mensal/.test(id)) return "monthly";
  return undefined;
}

/**
 * Nova assinatura a partir de um evento, ou null se o evento não muda nada (teste, tipo desconhecido,
 * sem data de fim quando precisa). Cancelar mantém o acesso até o fim do período; expirar encerra.
 */
export function subscriptionFromEvent(event: RevenueCatEvent, previous?: Subscription): Subscription | null {
  if (IGNORED.has(event.type)) return null;
  const eventAt = event.event_timestamp_ms ?? Date.now();
  const iso = (ms: number | null | undefined) => (typeof ms === "number" ? new Date(ms).toISOString() : undefined);
  const period = periodOf(event.product_id) ?? previous?.period;
  const base = { ...(period ? { period } : {}), eventAt };
  const expiration = iso(event.expiration_at_ms) ?? previous?.expiresAt;

  switch (event.type) {
    case "INITIAL_PURCHASE":
    case "RENEWAL":
    case "PRODUCT_CHANGE":
    case "UNCANCELLATION": {
      if (!expiration) return null;
      return { ...base, status: event.period_type === "TRIAL" ? "trial" : "active", expiresAt: expiration };
    }
    case "CANCELLATION":
      return { ...base, status: "cancelled", ...(expiration ? { expiresAt: expiration } : {}) };
    case "BILLING_ISSUE": {
      // Durante a carência a Play ainda tenta cobrar e o acesso continua até o fim dela.
      const grace = iso(event.grace_period_expiration_at_ms);
      const until = [grace, expiration].filter((x): x is string => !!x).sort().at(-1);
      return { ...base, status: "billing_issue", ...(until ? { expiresAt: until } : {}) };
    }
    case "EXPIRATION":
    case "SUBSCRIPTION_PAUSED":
      return { ...base, status: "expired", ...(expiration ? { expiresAt: expiration } : {}) };
    default:
      return null;
  }
}

/**
 * Aplica um evento ao usuário (o id da conta é o `app_user_id` que o app informou à RevenueCat).
 * Evento mais antigo que o último aplicado é ignorado. Devolve o que aconteceu, para o log.
 */
export async function applyRevenueCatEvent(db: Db, event: RevenueCatEvent): Promise<"applied" | "ignored" | "unknown-user" | "stale"> {
  const userId = event.app_user_id;
  // Ids anônimos ($RCAnonymousID:...) não são contas nossas.
  if (!userId || userId.startsWith("$RCAnonymousID")) return "unknown-user";
  const users = collections(db).users;
  const user = await users.findOne({ _id: userId }, { projection: { subscription: 1 } });
  if (!user) return "unknown-user";
  const next = subscriptionFromEvent(event, user.subscription);
  if (!next) return "ignored";
  const res = await users.updateOne(
    { _id: userId, $or: [{ subscription: { $exists: false } }, { "subscription.eventAt": { $lte: next.eventAt } }] },
    { $set: { subscription: next } },
  );
  return res.modifiedCount ? "applied" : "stale";
}
