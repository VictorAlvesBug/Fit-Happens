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
    search: typeof import("./app/api/foods/search/route.ts");
    diary: typeof import("./app/api/diary/route.ts");
    entry: typeof import("./app/api/diary/[id]/route.ts");
    copy: typeof import("./app/api/diary/copy/route.ts");
    batch: typeof import("./app/api/diary/batch/route.ts");
    restore: typeof import("./app/api/diary/restore/route.ts");
    copyMeals: typeof import("./app/api/diary/copy-meals/route.ts");
    note: typeof import("./app/api/diary/note/route.ts");
    progress: typeof import("./app/api/progress/route.ts");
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
      search: await import("./app/api/foods/search/route.ts"),
      diary: await import("./app/api/diary/route.ts"),
      entry: await import("./app/api/diary/[id]/route.ts"),
      copy: await import("./app/api/diary/copy/route.ts"),
      batch: await import("./app/api/diary/batch/route.ts"),
      restore: await import("./app/api/diary/restore/route.ts"),
      copyMeals: await import("./app/api/diary/copy-meals/route.ts"),
      note: await import("./app/api/diary/note/route.ts"),
      progress: await import("./app/api/progress/route.ts"),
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
  const get = (token?: string, url = "http://test/api") =>
    new Request(url, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const del = (token?: string) =>
    new Request("http://test/api", { method: "DELETE", headers: token ? { authorization: `Bearer ${token}` } : {} });
  const idParams = (id: string) => ({ params: Promise.resolve({ id }) });

  async function login(sub = "google-abc", email = "victor@example.com") {
    const res = await routes.login.POST(json({ idToken: await googleToken({ sub, email, name: "Victor" }) }));
    assert.equal(res.status, 200, await res.clone().text());
    return (await res.json()) as { token: string; user: { _id: string; email: string; settings: { mealSlots: unknown[]; theme: string } } };
  }

  test("login cria o usuário com configurações padrão e reaproveita no segundo login", async () => {
    const first = await login();
    assert.equal(first.user.email, "victor@example.com");
    assert.equal(first.user.settings.mealSlots.length, 4);
    assert.equal(first.user.settings.theme, "system");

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
    // Micronutrientes por 100 g; açúcar não existe na TACO.
    assert.equal(arroz?.per100g.sodiumMg, 1.2);
    assert.equal(arroz?.per100g.saturatedFat, 0.2);
    assert.equal(arroz?.per100g.sugars, null);
  });

  test("importação da TACO atualiza alimentos antigos que só tinham macros", async () => {
    const { importTaco } = await import("./lib/importers/taco.ts");
    const taco = JSON.parse(readFileSync(new URL("../../../data/taco.json", import.meta.url), "utf8"));
    const d = await db.getDb();
    const foods = db.collections(d).foods;
    await foods.updateOne({ _id: "taco:3" }, { $set: { per100g: { kcal: 128, carbsTotal: 28.06, fiber: 1.56, fat: 0.23, protein: 2.52 } } });
    const res = await importTaco(d, taco);
    assert.equal(res.inserted, 0);
    const arroz = await foods.findOne({ _id: "taco:3" });
    assert.equal(arroz?.per100g.potassiumMg, 14.67);
    assert.equal(arroz?.per100g.ironMg, 0.08);
    assert.equal(await foods.countDocuments({ source: "taco" }), 592);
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
  // ----- Etapa 2: busca e diário (dependem da TACO importada acima) -----

  type Entry = { _id: string; date: string; mealSlotId: string; grams: number; refId: string; serving?: unknown; snapshot: { name: string; per100g: { kcal: number } } };

  async function search(token: string, q: string) {
    const res = await routes.search.GET(get(token, `http://test/api/foods/search?q=${encodeURIComponent(q)}`));
    assert.equal(res.status, 200, await res.clone().text());
    return (await res.json()) as { foods: { _id: string; name: string; ownerId: string | null }[]; recent: boolean };
  }

  test("busca: acentos, prefixos, vários termos, ordem e privacidade", async () => {
    const { token, user } = await login();
    const other = await login("google-outra", "outra@example.com");

    const arroz = await search(token, "arroz coz");
    assert.ok(arroz.foods.length > 0);
    assert.ok(arroz.foods.every((f) => /arroz/i.test(f.name) && /coz/i.test(f.name)));
    assert.ok(arroz.foods[0]!.name.startsWith("Arroz"), arroz.foods[0]!.name);

    const acucar = await search(token, "acucar")
    assert.ok(acucar.foods.some((f) => f.name.startsWith("Açúcar")));

    // Alimento privado de outra pessoa não aparece; o meu aparece primeiro.
    const foods = db.collections(await db.getDb()).foods;
    const now = new Date().toISOString();
    const base = { visibility: "private" as const, source: "user" as const, servings: [{ name: "porção", grams: 50 }], per100g: { kcal: 300, carbsTotal: 10, fiber: 1, fat: 20, protein: 15 }, verified: false, createdAt: now, updatedAt: now };
    await foods.insertOne({ ...base, _id: "meu-arroz", ownerId: user._id, name: "Arroz da vó cozido" });
    await foods.insertOne({ ...base, _id: "arroz-alheio", ownerId: other.user._id, name: "Arroz secreto cozido" });
    const mine = await search(token, "arroz coz");
    assert.ok(mine.foods.some((f) => f._id === "meu-arroz"));
    assert.ok(!mine.foods.some((f) => f._id === "arroz-alheio"));
    // Os meus alimentos vêm antes dos do sistema.
    const firstSystem = mine.foods.findIndex((f) => f.ownerId === null);
    const lastMine = mine.foods.map((f) => f.ownerId).lastIndexOf(user._id);
    assert.ok(lastMine < firstSystem, JSON.stringify(mine.foods.map((f) => f.name)));

    assert.equal((await routes.search.GET(get(undefined, "http://test/api/foods/search?q=arroz"))).status, 401);
  });

  test("diário: lançar, listar, editar, mover, copiar, excluir e recentes", async () => {
    const { token } = await login();
    const post = (body: unknown) => routes.diary.POST(json(body, token));

    // Recentes começa vazio.
    assert.deepEqual((await search(token, "")).foods, []);

    const res = await post({ date: "2026-12-10", mealSlotId: "almoco", refId: "taco:3", grams: 150, serving: { name: "g", quantity: 150 } });
    assert.equal(res.status, 201, await res.clone().text());
    const { entry } = (await res.json()) as { entry: Entry };
    assert.equal(entry.snapshot.name, "Arroz, tipo 1, cozido");
    assert.equal(entry.snapshot.per100g.kcal, 128);

    await post({ date: "2026-12-10", mealSlotId: "almoco", refId: "taco:561", grams: 120 });
    await post({ date: "2026-12-11", mealSlotId: "cafe", refId: "taco:3", grams: 50 });

    const list = async (date: string) => {
      const r = await routes.diary.GET(get(token, `http://test/api/diary?date=${date}`));
      assert.equal(r.status, 200);
      return ((await r.json()) as { entries: Entry[] }).entries;
    };
    const day = await list("2026-12-10");
    assert.deepEqual(day.map((e) => e.refId), ["taco:3", "taco:561"]);

    // Validações.
    assert.equal((await post({ date: "2026-02-30", mealSlotId: "almoco", refId: "taco:3", grams: 10 })).status, 400);
    assert.equal((await post({ date: "2026-12-10", mealSlotId: "nao-existe", refId: "taco:3", grams: 10 })).status, 400);
    assert.equal((await post({ date: "2026-12-10", mealSlotId: "almoco", refId: "taco:3", grams: 0 })).status, 400);
    assert.equal((await post({ date: "2026-12-10", mealSlotId: "almoco", refId: "arroz-alheio", grams: 10 })).status, 404);
    assert.equal((await routes.diary.GET(get(token, "http://test/api/diary?date=ontem"))).status, 400);

    // Editar quantidade (remove a porção) e mover para o jantar de outro dia.
    const patch = (id: string, body: unknown, t = token) => routes.entry.PATCH(json(body, t, "PATCH"), idParams(id));
    let r = await patch(entry._id, { grams: 100, serving: null });
    assert.equal(r.status, 200, await r.clone().text());
    let updated = ((await r.json()) as { entry: Entry }).entry;
    assert.equal(updated.grams, 100);
    assert.equal(updated.serving, undefined);
    r = await patch(entry._id, { date: "2026-12-12", mealSlotId: "jantar" });
    updated = ((await r.json()) as { entry: Entry }).entry;
    assert.deepEqual([updated.date, updated.mealSlotId, updated.grams], ["2026-12-12", "jantar", 100]);
    assert.equal((await patch(entry._id, {})).status, 400);
    assert.equal((await patch(entry._id, { mealSlotId: "nao-existe" })).status, 400);

    // Outra pessoa não edita, não apaga e não copia.
    const other = await login("google-outra", "outra@example.com");
    assert.equal((await patch(entry._id, { grams: 1 }, other.token)).status, 404);
    assert.equal((await routes.entry.DELETE(del(other.token), idParams(entry._id))).status, 404);
    assert.equal((await routes.copy.POST(json({ ids: [entry._id], date: "2026-12-12", mealSlotId: "cafe" }, other.token))).status, 404);

    // Copiar mantém o snapshot e cria novos ids.
    r = await routes.copy.POST(json({ ids: [entry._id], date: "2026-12-13", mealSlotId: "cafe" }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const [copy] = ((await r.json()) as { entries: Entry[] }).entries;
    assert.notEqual(copy!._id, entry._id);
    assert.deepEqual([copy!.date, copy!.mealSlotId, copy!.grams, copy!.snapshot.name], ["2026-12-13", "cafe", 100, "Arroz, tipo 1, cozido"]);

    // Excluir.
    assert.equal((await routes.entry.DELETE(del(token), idParams(copy!._id))).status, 204);
    assert.equal((await routes.entry.DELETE(del(token), idParams(copy!._id))).status, 404);
    assert.deepEqual(await list("2026-12-13"), []);

    // Recentes: arroz e feijão, sem repetir.
    const recent = await search(token, "");
    assert.equal(recent.recent, true);
    assert.deepEqual(recent.foods.map((f) => f._id).sort(), ["taco:3", "taco:561"]);
  });

  test("diário: mover e excluir vários, desfazer, copiar refeições e nota do dia", async () => {
    const { token } = await login("google-lote", "lote@example.com");
    const other = await login("google-lote-2", "lote2@example.com");
    const add = async (date: string, mealSlotId: string, refId: string, grams: number) => {
      const r = await routes.diary.POST(json({ date, mealSlotId, refId, grams }, token));
      assert.equal(r.status, 201, await r.clone().text());
      return ((await r.json()) as { entry: Entry }).entry;
    };
    const day = async (date: string, t = token) => {
      const r = await routes.diary.GET(get(t, `http://test/api/diary?date=${date}`));
      assert.equal(r.status, 200);
      return (await r.json()) as { entries: Entry[]; note: string };
    };
    const batch = (body: unknown, t = token) => routes.batch.POST(json(body, t));

    const a = await add("2026-12-10", "cafe", "taco:3", 100);
    const b = await add("2026-12-10", "cafe", "taco:561", 80);
    const c = await add("2026-12-10", "almoco", "taco:3", 200);

    // Mover vários.
    let r = await batch({ action: "move", ids: [a._id, b._id], date: "2026-12-11", mealSlotId: "jantar" });
    assert.equal(r.status, 200, await r.clone().text());
    assert.deepEqual(((await r.json()) as { entries: Entry[] }).entries.map((e) => [e.date, e.mealSlotId]), [
      ["2026-12-11", "jantar"],
      ["2026-12-11", "jantar"],
    ]);
    assert.deepEqual((await day("2026-12-10")).entries.map((e) => e._id), [c._id]);
    assert.equal((await batch({ action: "move", ids: [a._id], date: "2026-12-11", mealSlotId: "nao-existe" })).status, 400);
    assert.equal((await batch({ action: "move", ids: [a._id], date: "2026-12-11", mealSlotId: "cafe" }, other.token)).status, 404);
    assert.equal((await batch({ action: "voar", ids: [a._id] })).status, 400);

    // Excluir vários e desfazer.
    assert.equal((await batch({ action: "delete", ids: [a._id] }, other.token)).status, 404);
    r = await batch({ action: "delete", ids: [a._id, b._id] });
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal(((await r.json()) as { entries: Entry[] }).entries.length, 2);
    assert.deepEqual((await day("2026-12-11")).entries, []);
    assert.equal((await routes.restore.POST(json({ ids: [a._id, b._id] }, other.token))).status, 404);
    r = await routes.restore.POST(json({ ids: [a._id, b._id] }, token));
    assert.equal(r.status, 200, await r.clone().text());
    assert.deepEqual((await day("2026-12-11")).entries.map((e) => e._id).sort(), [a._id, b._id].sort());
    assert.equal((await routes.restore.POST(json({ ids: [a._id] }, token))).status, 404);

    // Excluir um só (DELETE) também pode ser desfeito.
    assert.equal((await routes.entry.DELETE(del(token), idParams(c._id))).status, 204);
    assert.equal((await routes.restore.POST(json({ ids: [c._id] }, token))).status, 200);
    assert.deepEqual((await day("2026-12-10")).entries.map((e) => e._id), [c._id]);

    // Copiar refeições: só as escolhidas, mantendo cada item na sua refeição.
    await add("2026-12-11", "cafe", "taco:3", 30);
    r = await routes.copyMeals.POST(json({ from: "2026-12-11", to: "2026-12-12", mealSlotIds: ["jantar"] }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const copied = (await day("2026-12-12")).entries;
    assert.deepEqual(copied.map((e) => e.mealSlotId), ["jantar", "jantar"]);
    assert.ok(copied.every((e) => ![a._id, b._id].includes(e._id)));
    assert.deepEqual((await day("2026-12-12", other.token)).entries, []);
    r = await routes.copyMeals.POST(json({ from: "2026-12-01", to: "2026-12-12", mealSlotIds: ["cafe"] }, token));
    assert.deepEqual(((await r.json()) as { entries: Entry[] }).entries, []);
    assert.equal((await routes.copyMeals.POST(json({ from: "x", to: "2026-12-12", mealSlotIds: ["cafe"] }, token))).status, 400);

    // Nota do dia: grava, é privada, e texto vazio apaga.
    const note = (body: unknown, t = token) => routes.note.PUT(json(body, t, "PUT"));
    assert.equal((await day("2026-12-10")).note, "");
    r = await note({ date: "2026-12-10", text: "  Churrasco, macros aproximados.  " });
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal((await day("2026-12-10")).note, "Churrasco, macros aproximados.");
    assert.equal((await day("2026-12-10", other.token)).note, "");
    await note({ date: "2026-12-10", text: "Editada" });
    assert.equal((await day("2026-12-10")).note, "Editada");
    await note({ date: "2026-12-10", text: "   " });
    assert.equal((await day("2026-12-10")).note, "");
    assert.equal((await note({ date: "2026-12-10", text: "x".repeat(4001) })).status, 400);
    assert.equal((await routes.note.PUT(json({ date: "2026-12-10", text: "x" }, undefined, "PUT"))).status, 401);
  });

  test("progresso: totais por dia, metas, parciais, semanas e validação", async () => {
    const { token, user } = await login("google-progresso", "progresso@example.com");
    const add = async (date: string, refId: string, grams: number) => {
      const r = await routes.diary.POST(json({ date, mealSlotId: "almoco", refId, grams }, token));
      assert.equal(r.status, 201, await r.clone().text());
    };
    await add("2026-12-07", "taco:3", 200); // segunda: 256 kcal
    await add("2026-12-09", "taco:3", 100);
    // Lançamento antigo, sem micronutrientes no snapshot.
    const c = db.collections(await db.getDb());
    await c.diaryEntries.insertOne({
      _id: randomUUID(),
      ownerId: user._id,
      date: "2026-12-09",
      mealSlotId: "almoco",
      type: "food",
      refId: "taco:3",
      grams: 100,
      snapshot: { name: "Antigo", per100g: { kcal: 100, carbsTotal: 10, fiber: null, fat: 5, protein: 5 } },
      createdAt: new Date().toISOString(),
    });
    await routes.settings.PATCH(
      json({ goals: { daily: { kcal: 1800, carbs: 200, fat: 60, protein: 120 }, byWeekday: { "3": { kcal: 2200, carbs: 250, fat: 70, protein: 130 } } } }, token, "PATCH"),
    );

    const progress = async (qs: string, t: string | undefined = token) => routes.progress.GET(get(t, `http://test/api/progress?${qs}`));
    let r = await progress("from=2026-12-07&to=2026-12-13");
    assert.equal(r.status, 200, await r.clone().text());
    type Row = { start: string; daysLogged: number; avg: Record<string, number | null>; partial: string[]; goals: { kcal: number } };
    let body = (await r.json()) as { rows: Row[]; summary: Row; firstDate: string };
    assert.equal(body.rows.length, 7);
    assert.equal(body.firstDate, "2026-12-07");
    const [seg, , qua, , , , dom] = body.rows;
    assert.equal(seg!.avg.kcal, 256);
    assert.ok(Math.abs(seg!.avg.sodiumMg! - 2.4) < 0.01);
    assert.deepEqual(seg!.partial, ["sugars", "transFat"]);
    assert.equal(seg!.goals.kcal, 1800);
    assert.equal(qua!.goals.kcal, 2200); // quarta-feira
    assert.equal(qua!.avg.kcal, 228);
    assert.ok(qua!.partial.includes("sodiumMg"));
    assert.equal(dom!.daysLogged, 0);
    assert.equal(body.summary.daysLogged, 2);
    assert.equal(body.summary.avg.kcal, 242);

    // Semanas, e sem "from" = desde o primeiro lançamento.
    r = await progress("to=2026-12-20&group=week");
    body = (await r.json()) as typeof body;
    assert.deepEqual(body.rows.map((x) => [x.start, x.daysLogged]), [["2026-12-07", 2], ["2026-12-14", 0]]);

    // Só os lançamentos do próprio usuário.
    const other = await login("google-progresso-2", "outro-progresso@example.com");
    body = (await (await progress("from=2026-12-07&to=2026-12-13", other.token)).json()) as typeof body;
    assert.equal(body.summary.daysLogged, 0);

    assert.equal((await progress("from=2026-12-13&to=2026-12-07")).status, 400);
    assert.equal((await progress("from=2020-01-01&to=2026-12-07")).status, 400); // longo demais por dia
    assert.equal((await progress("to=2026-13-01")).status, 400);
    assert.equal((await progress("to=2026-12-01&group=ano")).status, 400);
    assert.equal((await routes.progress.GET(get(undefined, "http://test/api/progress?to=2026-12-01"))).status, 401);
  });
});
