import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { planOf, type Subscription } from "./plan.ts";

const now = new Date("2027-01-10T12:00:00Z");
const sub = (over: Partial<Subscription>): Subscription => ({ status: "active", expiresAt: "2027-02-10T00:00:00Z", eventAt: 1, ...over });

describe("planOf", () => {
  test("cobrança desligada: toda conta é paga", () => {
    assert.deepEqual(planOf(undefined, false, now), { paid: true, status: "free", billing: false });
    assert.equal(planOf(sub({ status: "expired" }), false, now).paid, true);
  });
  test("sem assinatura ou expirada: grátis", () => {
    assert.deepEqual(planOf(undefined, true, now), { paid: false, status: "free", billing: true });
    assert.equal(planOf(sub({ status: "expired" }), true, now).paid, false);
  });
  test("teste, ativa, cancelada e cobrança recusada valem até o fim do período", () => {
    for (const status of ["trial", "active", "cancelled", "billing_issue"] as const) {
      const plan = planOf(sub({ status, period: "annual" }), true, now);
      assert.equal(plan.paid, true, status);
      assert.equal(plan.status, status);
      assert.equal(plan.period, "annual");
    }
  });
  test("período vencido ou sem data: grátis", () => {
    assert.equal(planOf(sub({ expiresAt: "2027-01-10T11:59:59Z" }), true, now).paid, false);
    assert.equal(planOf(sub({ expiresAt: undefined }), true, now).paid, false);
  });
});
