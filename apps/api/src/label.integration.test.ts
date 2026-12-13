/**
 * Integração da leitura da tabela nutricional (POST /api/foods/label) com MongoDB.
 * Usa o leitor falso (sem rede). Roda só com MONGODB_URI_TEST, como integration.test.ts.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, test } from "node:test";

const uri = process.env.MONGODB_URI_TEST;

describe("leitura da tabela com MongoDB", { skip: uri ? false : "defina MONGODB_URI_TEST para rodar" }, () => {
  let route: typeof import("./app/api/foods/label/route.ts");
  let db: typeof import("./lib/mongodb.ts");
  let reader: typeof import("./lib/labelReader.ts");
  let auth: typeof import("./lib/auth.ts");
  let TINY_JPEG: string;

  before(async () => {
    process.env.MONGODB_URI = uri;
    process.env.MONGODB_DB = `fit_happens_test_${randomUUID().slice(0, 8)}`;
    process.env.JWT_SECRET ??= "segredo-de-teste-com-mais-de-32-caracteres";
    process.env.LABEL_READER = "fake";
    db = await import("./lib/mongodb.ts");
    reader = await import("./lib/labelReader.ts");
    auth = await import("./lib/auth.ts");
    route = await import("./app/api/foods/label/route.ts");
    ({ TINY_JPEG } = await import("./lib/labelReader.fixture.ts"));
    await db.ensureIndexes(await db.getDb());
  });

  after(async () => {
    if (!db) return;
    await (await db.getDb()).dropDatabase();
    await db.closeDb();
  });

  const post = (body: unknown, token?: string) =>
    new Request("http://test/api/foods/label", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  const usage = async (userId: string) =>
    (await db.collections(await db.getDb()).labelReads.findOne({ _id: `${userId}:${new Date().toISOString().slice(0, 10)}` }))?.count ?? 0;

  test("exige login e valida o corpo", async () => {
    assert.equal((await route.POST(post({ image: TINY_JPEG }))).status, 401);
    const token = await auth.signSession("u-valida");
    assert.equal((await route.POST(post({}, token))).status, 400);
    assert.equal((await route.POST(post({ image: "abc" }, token))).status, 400);
    assert.equal(await usage("u-valida"), 0, "foto inválida não conta no limite");
  });

  test("devolve os valores lidos (leitor falso) e conta a leitura", async () => {
    const token = await auth.signSession("u-le");
    const res = await route.POST(post({ image: TINY_JPEG }, token));
    assert.equal(res.status, 200, await res.clone().text());
    const { label } = (await res.json()) as { label: import("./lib/labelReader.ts").LabelReading };
    assert.equal(label.name, "Granola tradicional");
    assert.equal(label.servingAmount, 40);
    assert.equal(label.servingUnit, "g");
    assert.equal(label.servingName, "½ xícara");
    assert.equal(label.values.kcal, 176);
    assert.equal(label.values.carbsTotal, 27);
    assert.equal(label.values.ironMg, null);
    assert.deepEqual(label.uncertain, ["addedSugars", "fiber"]);
    assert.equal(await usage("u-le"), 1);
  });

  test("foto que não é tabela: 422 com mensagem em português (e conta a leitura)", async () => {
    const token = await auth.signSession("u-ilegivel");
    reader.setLabelReaderForTests(async () => ({ ...reader.FAKE_LABEL, readable: false }));
    try {
      const res = await route.POST(post({ image: TINY_JPEG }, token));
      assert.equal(res.status, 422);
      assert.match(((await res.json()) as { error: string }).error, /Não consegui ler/);
      assert.equal(await usage("u-ilegivel"), 1);
    } finally {
      reader.setLabelReaderForTests(undefined);
    }
  });

  test("falha do serviço não conta no limite", async () => {
    const token = await auth.signSession("u-falha");
    reader.setLabelReaderForTests(async () => ({ inesperado: true }));
    try {
      assert.equal((await route.POST(post({ image: TINY_JPEG }, token))).status, 502);
      assert.equal(await usage("u-falha"), 0);
    } finally {
      reader.setLabelReaderForTests(undefined);
    }
  });

  test("limite de leituras por dia", async () => {
    const token = await auth.signSession("u-limite");
    const _id = `u-limite:${new Date().toISOString().slice(0, 10)}`;
    await db.collections(await db.getDb()).labelReads.insertOne({ _id, count: reader.DAILY_LABEL_LIMIT - 1, createdAt: new Date() });
    assert.equal((await route.POST(post({ image: TINY_JPEG }, token))).status, 200);
    const res = await route.POST(post({ image: TINY_JPEG }, token));
    assert.equal(res.status, 429);
    assert.match(((await res.json()) as { error: string }).error, /30 tabelas hoje/);
    assert.equal(await usage("u-limite"), reader.DAILY_LABEL_LIMIT, "a tentativa recusada não fica contada");
    // Outro usuário não é afetado.
    assert.equal((await route.POST(post({ image: TINY_JPEG }, await auth.signSession("u-outro")))).status, 200);
  });
});
