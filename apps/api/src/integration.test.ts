/**
 * Testes de integração: rotas + MongoDB de verdade.
 * Rodam só com MONGODB_URI_TEST definido (o CI sobe um MongoDB em container).
 * Usam um banco descartável, apagado ao final.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { fakeGoogle } from "./test-utils.ts";

const uri = process.env.MONGODB_URI_TEST;

describe("integração com MongoDB", { skip: uri ? false : "defina MONGODB_URI_TEST para rodar" }, () => {
  let googleToken: Awaited<ReturnType<typeof fakeGoogle>>;
  let routes: {
    login: typeof import("./app/api/auth/google/route.ts");
    me: typeof import("./app/api/me/route.ts");
    settings: typeof import("./app/api/me/settings/route.ts");
    barcode: typeof import("./app/api/foods/barcode/[code]/route.ts");
  };
  let db: typeof import("./lib/mongodb.ts");

  before(async () => {
    process.env.MONGODB_URI = uri;
    process.env.MONGODB_DB = `fit_happens_test_${randomUUID().slice(0, 8)}`;
    googleToken = await fakeGoogle();
    db = await import("./lib/mongodb.ts");
    routes = {
      login: await import("./app/api/auth/google/route.ts"),
      me: await import("./app/api/me/route.ts"),
      settings: await import("./app/api/me/settings/route.ts"),
      barcode: await import("./app/api/foods/barcode/[code]/route.ts"),
    };
    await db.ensureIndexes(await db.getDb());
  });

  after(async () => {
    if (!db) return;
    await (await db.getDb()).dropDatabase();
    await db.closeDb();
  });

  const json = (body: unknown, token?: string, method = "POST") =>
    new Request("http://test/api", {
      method,
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  const get = (token?: string) =>
    new Request("http://test/api", { headers: token ? { authorization: `Bearer ${token}` } : {} });

  async function login(sub = "google-abc", email = "victor@example.com") {
    const res = await routes.login.POST(json({ idToken: await googleToken({ sub, email, name: "Victor" }) }));
    assert.equal(res.status, 200, await res.clone().text());
    return (await res.json()) as { token: string; user: { _id: string; email: string; settings: { mealSlots: unknown[]; theme: string } } };
  }

  test("login cria o usuário com configurações padrão e reaproveita no segundo login", async () => {
    const first = await login();
    assert.equal(first.user.email, "victor@example.com");
    assert.equal(first.user.settings.mealSlots.length, 4);
    assert.equal(first.user.settings.theme, "dark");

    const second = await login();
    assert.equal(second.user._id, first.user._id);
    const users = await db.collections(await db.getDb()).users.countDocuments({ googleId: "google-abc" });
    assert.equal(users, 1);
  });

  test("login recusa token inválido e corpo malformado", async () => {
    assert.equal((await routes.login.POST(json({ idToken: "xxx" }))).status, 401);
    assert.equal((await routes.login.POST(json({}))).status, 400);
    const raw = new Request("http://test/api", { method: "POST", body: "não é json" });
    assert.equal((await routes.login.POST(raw)).status, 400);
  });

  test("GET /api/me exige sessão e devolve o usuário", async () => {
    const { token, user } = await login();
    assert.equal((await routes.me.GET(get())).status, 401);
    const res = await routes.me.GET(get(token));
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { user: { _id: string } }).user._id, user._id);
  });

  test("PATCH /api/me/settings altera só o que foi enviado e valida", async () => {
    const { token } = await login();
    const res = await routes.settings.PATCH(
      json({ theme: "light", goals: { daily: { kcal: 2104, carbs: 280, fat: 56, protein: 120 }, byWeekday: { "6": { kcal: 2500, carbs: 320, fat: 70, protein: 130 } } } }, token, "PATCH"),
    );
    assert.equal(res.status, 200, await res.clone().text());
    const { user } = (await res.json()) as { user: { settings: { theme: string; carbDisplay: string; goals: { daily: { kcal: number } } } } };
    assert.equal(user.settings.theme, "light");
    assert.equal(user.settings.carbDisplay, "total"); // não mudou
    assert.equal(user.settings.goals.daily.kcal, 2104);

    assert.equal((await routes.settings.PATCH(json({ theme: "roxo" }, token, "PATCH"))).status, 400);
    assert.equal((await routes.settings.PATCH(json({ hacker: true }, token, "PATCH"))).status, 400);
    assert.equal((await routes.settings.PATCH(json({}, token, "PATCH"))).status, 400);
    const dup = [
      { id: "a", name: "A", order: 0 },
      { id: "a", name: "B", order: 1 },
    ];
    assert.equal((await routes.settings.PATCH(json({ mealSlots: dup }, token, "PATCH"))).status, 400);
    assert.equal((await routes.settings.PATCH(json({ theme: "light" }, undefined, "PATCH"))).status, 401);
  });

  test("importação da TACO é idempotente", async () => {
    const { importTaco } = await import("./lib/importers/taco.ts");
    const taco = JSON.parse(readFileSync(new URL("../../../data/taco.json", import.meta.url), "utf8"));
    const d = await db.getDb();
    const first = await importTaco(d, taco);
    assert.equal(first.inserted, 592);
    const second = await importTaco(d, taco);
    assert.equal(second.inserted, 0);
    const foods = db.collections(d).foods;
    assert.equal(await foods.countDocuments({ source: "taco" }), 592);
    const arroz = await foods.findOne({ _id: "taco:3" });
    assert.equal(arroz?.per100g.kcal, 128);
    assert.ok(arroz?.createdAt);
    // Busca por texto (índice em português) encontra o arroz.
    const found = await foods.find({ $text: { $search: "arroz cozido" } }).limit(50).toArray();
    assert.ok(found.some((f) => f._id === "taco:3"));
  });

  test("importação dos alimentos pessoais fica privada para o dono", async () => {
    const { importPersonalFoods } = await import("./lib/importers/personal.ts");
    const file = JSON.parse(readFileSync(new URL("../../../data/alimentos-pessoais.json", import.meta.url), "utf8"));
    const { user } = await login();
    const d = await db.getDb();
    assert.equal((await importPersonalFoods(d, file, user._id)).inserted, 17);
    assert.equal((await importPersonalFoods(d, file, user._id)).inserted, 0);
    assert.equal(await db.collections(d).foods.countDocuments({ ownerId: user._id, visibility: "private" }), 17);
  });

  test("código de barras: exige login, valida, acha no cache e respeita alimentos privados", async () => {
    const { token, user } = await login();
    const other = await login("google-outra", "outra@example.com");
    const foods = db.collections(await db.getDb()).foods;
    const now = new Date().toISOString();
    const base = { visibility: "private" as const, source: "user" as const, servings: [], per100g: { kcal: 1, carbsTotal: 0, fiber: 0, fat: 0, protein: 0 }, verified: false, createdAt: now, updatedAt: now };
    await foods.insertOne({ ...base, _id: "u1", ownerId: user._id, name: "Meu produto", barcode: "7891000100103" });
    // Mesmo código cadastrado por outra pessoa: o índice permite (só é único entre os do sistema).
    await foods.insertOne({ ...base, _id: "u2", ownerId: other.user._id, name: "Produto da outra", barcode: "7891000100103" });

    const params = (code: string) => ({ params: Promise.resolve({ code }) });
    assert.equal((await routes.barcode.GET(get(), params("7891000100103"))).status, 401);
    assert.equal((await routes.barcode.GET(get(token), params("abc"))).status, 400);
    const res = await routes.barcode.GET(get(token), params("7891000100103"));
    assert.equal(res.status, 200);
    const body = (await res.json()) as { food: { _id: string }; from: string };
    assert.deepEqual([body.food._id, body.from], ["u1", "cache"]);

    // Dois produtos do sistema com o mesmo código são recusados.
    await foods.insertOne({ ...base, _id: "off:1", ownerId: null, visibility: "system", name: "A", barcode: "12345678" });
    await assert.rejects(foods.insertOne({ ...base, _id: "off:2", ownerId: null, visibility: "system", name: "B", barcode: "12345678" }), /duplicate key/);
  });
});
