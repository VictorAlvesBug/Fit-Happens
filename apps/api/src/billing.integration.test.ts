/**
 * Integração da cobrança (webhook da RevenueCat e trava da leitura de tabela) com MongoDB.
 * Roda só com MONGODB_URI_TEST, como integration.test.ts.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

const uri = process.env.MONGODB_URI_TEST;

describe("cobrança com MongoDB", { skip: uri ? false : "defina MONGODB_URI_TEST para rodar" }, () => {
  let hook: typeof import("./app/api/billing/revenuecat/route.ts");
  let label: typeof import("./app/api/foods/label/route.ts");
  let me: typeof import("./app/api/me/route.ts");
  let db: typeof import("./lib/mongodb.ts");
  let auth: typeof import("./lib/auth.ts");
  let TINY_JPEG: string;
  const userId = "u-assinante";

  before(async () => {
    process.env.MONGODB_URI = uri;
    process.env.MONGODB_DB = `fit_happens_test_${randomUUID().slice(0, 8)}`;
    process.env.JWT_SECRET ??= "segredo-de-teste-com-mais-de-32-caracteres";
    process.env.LABEL_READER = "fake";
    process.env.REVENUECAT_WEBHOOK_AUTH = "segredo-do-webhook-de-teste";
    delete process.env.BILLING_ENABLED;
    db = await import("./lib/mongodb.ts");
    auth = await import("./lib/auth.ts");
    hook = await import("./app/api/billing/revenuecat/route.ts");
    label = await import("./app/api/foods/label/route.ts");
    me = await import("./app/api/me/route.ts");
    ({ TINY_JPEG } = await import("./lib/labelReader.fixture.ts"));
    const database = await db.getDb();
    await db.ensureIndexes(database);
    const { defaultUserSettings } = await import("@fit-happens/shared");
    await db.collections(database).users.insertOne({
      _id: userId,
      googleId: "g-assinante",
      email: "assinante@example.com",
      name: "Assinante",
      handle: "assinante",
      settings: defaultUserSettings(),
      createdAt: new Date().toISOString(),
    });
  });

  after(async () => {
    delete process.env.BILLING_ENABLED;
    if (!db) return;
    await (await db.getDb()).dropDatabase();
    await db.closeDb();
  });

  const event = (over: Record<string, unknown>) => ({
    event: { id: randomUUID(), type: "INITIAL_PURCHASE", app_user_id: userId, product_id: "pago:annual", period_type: "TRIAL", ...over },
  });
  const send = (body: unknown, authorization = "segredo-do-webhook-de-teste") =>
    hook.POST(
      new Request("http://test/api/billing/revenuecat", {
        method: "POST",
        headers: { "content-type": "application/json", authorization },
        body: JSON.stringify(body),
      }),
    );
  const readLabel = async () =>
    label.POST(
      new Request("http://test/api/foods/label", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await auth.signSession(userId)}` },
        body: JSON.stringify({ image: TINY_JPEG }),
      }),
    );
  const plan = async () => {
    const res = await me.GET(new Request("http://test/api/me", { headers: { authorization: `Bearer ${await auth.signSession(userId)}` } }));
    return ((await res.json()) as { user: { plan: { paid: boolean; status: string; billing: boolean } } }).user.plan;
  };

  test("o webhook recusa segredo errado", async () => {
    assert.equal((await send(event({}), "errado")).status, 401);
  });

  test("com a cobrança desligada, todo mundo lê a tabela e o plano diz billing=false", async () => {
    assert.equal((await readLabel()).status, 200);
    const p = await plan();
    assert.equal(p.paid, true);
    assert.equal(p.billing, false);
  });

  test("ligada: sem assinatura a leitura é recusada (402); com teste em andamento passa", async () => {
    process.env.BILLING_ENABLED = "1";
    assert.equal((await readLabel()).status, 402);
    assert.equal((await plan()).paid, false);

    const now = Date.now();
    const res = await send(event({ event_timestamp_ms: now, expiration_at_ms: now + 7 * 86_400_000 }));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, result: "applied" });
    assert.equal((await plan()).status, "trial");
    assert.equal((await readLabel()).status, 200);
  });

  test("evento mais antigo que o último é ignorado; expiração encerra o acesso", async () => {
    const now = Date.now();
    const old = await send(event({ type: "CANCELLATION", event_timestamp_ms: now - 60_000 }));
    assert.equal(((await old.json()) as { result: string }).result, "stale");
    assert.equal((await plan()).status, "trial");

    await send(event({ type: "EXPIRATION", event_timestamp_ms: now + 1000, expiration_at_ms: now + 1000 }));
    assert.equal((await plan()).paid, false);
    assert.equal((await readLabel()).status, 402);
  });

  test("usuário desconhecido ou anônimo recebe 200 sem efeito", async () => {
    const res = await send(event({ app_user_id: "$RCAnonymousID:abc" }));
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { result: string }).result, "unknown-user");
  });
});
