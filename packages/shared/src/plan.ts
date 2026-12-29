/**
 * Plano da conta (grátis ou pago). A fonte da verdade é a assinatura que a RevenueCat
 * informa à API por webhook; o app só pergunta `plan.paid` que a API devolve junto do usuário.
 */

export type SubscriptionStatus = "trial" | "active" | "cancelled" | "billing_issue" | "expired";
export type SubscriptionPeriod = "monthly" | "annual";

/** Assinatura guardada no usuário (atualizada pelo webhook). */
export interface Subscription {
  status: SubscriptionStatus;
  period?: SubscriptionPeriod;
  /** Fim do período já pago (ISO). `trial`, `active`, `cancelled` e `billing_issue` só valem até aqui. */
  expiresAt?: string;
  /** Hora do último evento aplicado (ms), para ignorar eventos que chegam fora de ordem. */
  eventAt: number;
}

/** O que a API devolve ao app sobre o plano da conta. */
export interface PlanInfo {
  /** Tem acesso aos recursos pagos agora. */
  paid: boolean;
  /** `free` = sem assinatura (ou expirada). */
  status: "free" | SubscriptionStatus;
  period?: SubscriptionPeriod;
  expiresAt?: string;
  /** `false` enquanto a cobrança está desligada no servidor: toda conta conta como paga. */
  billing: boolean;
}

/**
 * Plano de uma conta. Com a cobrança desligada, todo mundo tem acesso (como era antes da assinatura existir).
 * Ligada, o acesso vale enquanto a assinatura não for `expired` e `expiresAt` estiver no futuro
 * (cancelada mantém o acesso até o fim do período; cobrança recusada, até o fim da carência).
 */
export function planOf(subscription: Subscription | undefined, billingEnabled: boolean, now: Date = new Date()): PlanInfo {
  if (!billingEnabled) return { paid: true, status: subscription?.status ?? "free", billing: false, ...rest(subscription) };
  if (!subscription || subscription.status === "expired") return { paid: false, status: "free", billing: true };
  const live = !!subscription.expiresAt && new Date(subscription.expiresAt).getTime() > now.getTime();
  if (!live) return { paid: false, status: "free", billing: true };
  return { paid: true, status: subscription.status, billing: true, ...rest(subscription) };
}

function rest(s: Subscription | undefined): Pick<PlanInfo, "period" | "expiresAt"> {
  return { ...(s?.period ? { period: s.period } : {}), ...(s?.expiresAt ? { expiresAt: s.expiresAt } : {}) };
}
