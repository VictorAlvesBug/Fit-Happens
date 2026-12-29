import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { hasPaidPlan, periodOf, subscriptionFromEvent, webhookAuthorized, withPlan } from "./billing.ts";

const T0 = Date.parse("2027-01-02T00:00:00Z");
const END = Date.parse("2027-01-09T00:00:00Z");

describe("subscriptionFromEvent", () => {
  test("início de teste vira trial; compra normal vira active", () => {
    const trial = subscriptionFromEvent({ type: "INITIAL_PURCHASE", period_type: "TRIAL", product_id: "pago:annual", event_timestamp_ms: T0, expiration_at_ms: END });
    assert.deepEqual(trial, { status: "trial", period: "annual", expiresAt: "2027-01-09T00:00:00.000Z", eventAt: T0 });
    const paid = subscriptionFromEvent({ type: "RENEWAL", period_type: "NORMAL", product_id: "pago:monthly", event_timestamp_ms: T0, expiration_at_ms: END });
    assert.equal(paid?.status, "active");
    assert.equal(paid?.period, "monthly");
  });
  test("cancelar mantém o fim do período; expirar encerra", () => {
    const prev = { status: "active" as const, period: "annual" as const, expiresAt: "2027-06-01T00:00:00.000Z", eventAt: 1 };
    const cancelled = subscriptionFromEvent({ type: "CANCELLATION", event_timestamp_ms: T0 }, prev);
    assert.deepEqual(cancelled, { status: "cancelled", period: "annual", expiresAt: "2027-06-01T00:00:00.000Z", eventAt: T0 });
    assert.equal(subscriptionFromEvent({ type: "EXPIRATION", event_timestamp_ms: T0, expiration_at_ms: END }, prev)?.status, "expired");
  });
  test("cobrança recusada vale até o fim da carência", () => {
    const sub = subscriptionFromEvent({ type: "BILLING_ISSUE", event_timestamp_ms: T0, expiration_at_ms: T0 - 1000, grace_period_expiration_at_ms: END });
    assert.equal(sub?.status, "billing_issue");
    assert.equal(sub?.expiresAt, "2027-01-09T00:00:00.000Z");
  });
  test("teste da RevenueCat e tipos desconhecidos não mudam nada", () => {
    assert.equal(subscriptionFromEvent({ type: "TEST" }), null);
    assert.equal(subscriptionFromEvent({ type: "ALGO_NOVO" }), null);
    assert.equal(subscriptionFromEvent({ type: "INITIAL_PURCHASE" }), null, "sem data de fim não há como liberar o acesso");
  });
});

test("periodOf reconhece mensal e anual pelo id do produto", () => {
  assert.equal(periodOf("fit_happens_pago:annual"), "annual");
  assert.equal(periodOf("fit_happens_pago:monthly"), "monthly");
  assert.equal(periodOf("outro"), undefined);
});

describe("plano e webhook", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  const user = { _id: "u", googleId: "g", email: "e", name: "n", settings: {}, createdAt: "" } as unknown as Parameters<typeof withPlan>[0];

  test("cobrança desligada (padrão): todo mundo tem acesso", () => {
    delete process.env.BILLING_ENABLED;
    assert.equal(hasPaidPlan(user), true);
    assert.equal(withPlan(user).plan?.billing, false);
  });
  test("cobrança ligada: sem assinatura é grátis; teste em andamento é pago", () => {
    process.env.BILLING_ENABLED = "1";
    assert.equal(hasPaidPlan(user), false);
    const sub = { status: "trial" as const, expiresAt: new Date(Date.now() + 86_400_000).toISOString(), eventAt: 1 };
    assert.equal(hasPaidPlan({ subscription: sub }), true);
    assert.equal(withPlan({ ...user, subscription: sub }).plan?.status, "trial");
  });
  test("o webhook só aceita o segredo certo (e recusa se o segredo não estiver configurado)", () => {
    delete process.env.REVENUECAT_WEBHOOK_AUTH;
    assert.equal(webhookAuthorized("qualquer"), false);
    process.env.REVENUECAT_WEBHOOK_AUTH = "segredo-de-teste";
    assert.equal(webhookAuthorized("segredo-de-teste"), true);
    assert.equal(webhookAuthorized("outro-segredo-teste"), false);
    assert.equal(webhookAuthorized(null), false);
  });
});
