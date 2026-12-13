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
    meals: typeof import("./app/api/me/meals/route.ts");
    barcode: typeof import("./app/api/foods/barcode/[code]/route.ts");
    search: typeof import("./app/api/foods/search/route.ts");
    diary: typeof import("./app/api/diary/route.ts");
    entry: typeof import("./app/api/diary/[id]/route.ts");
    copy: typeof import("./app/api/diary/copy/route.ts");
    batch: typeof import("./app/api/diary/batch/route.ts");
    restore: typeof import("./app/api/diary/restore/route.ts");
    copyMeals: typeof import("./app/api/diary/copy-meals/route.ts");
    note: typeof import("./app/api/diary/note/route.ts");
    foods: typeof import("./app/api/foods/route.ts");
    food: typeof import("./app/api/foods/[id]/route.ts");
    foodRestore: typeof import("./app/api/foods/[id]/restore/route.ts");
    recipes: typeof import("./app/api/recipes/route.ts");
    recipe: typeof import("./app/api/recipes/[id]/route.ts");
    recipeRestore: typeof import("./app/api/recipes/[id]/restore/route.ts");
    fromDiary: typeof import("./app/api/recipes/from-diary/route.ts");
    progress: typeof import("./app/api/progress/route.ts");
    fromEntry: typeof import("./app/api/recipes/from-entry/route.ts");
    refreshRecipe: typeof import("./app/api/diary/[id]/refresh-recipe/route.ts");
    body: typeof import("./app/api/body/route.ts");
    bodyLog: typeof import("./app/api/body/[id]/route.ts");
    bodyRestore: typeof import("./app/api/body/restore/route.ts");
    bodyPhotos: typeof import("./app/api/body/photos/route.ts");
    bodyPhoto: typeof import("./app/api/body/photos/[id]/route.ts");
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
      meals: await import("./app/api/me/meals/route.ts"),
      barcode: await import("./app/api/foods/barcode/[code]/route.ts"),
      search: await import("./app/api/foods/search/route.ts"),
      diary: await import("./app/api/diary/route.ts"),
      entry: await import("./app/api/diary/[id]/route.ts"),
      copy: await import("./app/api/diary/copy/route.ts"),
      batch: await import("./app/api/diary/batch/route.ts"),
      restore: await import("./app/api/diary/restore/route.ts"),
      copyMeals: await import("./app/api/diary/copy-meals/route.ts"),
      note: await import("./app/api/diary/note/route.ts"),
      foods: await import("./app/api/foods/route.ts"),
      food: await import("./app/api/foods/[id]/route.ts"),
      foodRestore: await import("./app/api/foods/[id]/restore/route.ts"),
      recipes: await import("./app/api/recipes/route.ts"),
      recipe: await import("./app/api/recipes/[id]/route.ts"),
      recipeRestore: await import("./app/api/recipes/[id]/restore/route.ts"),
      fromDiary: await import("./app/api/recipes/from-diary/route.ts"),
      progress: await import("./app/api/progress/route.ts"),
      fromEntry: await import("./app/api/recipes/from-entry/route.ts"),
      refreshRecipe: await import("./app/api/diary/[id]/refresh-recipe/route.ts"),
      body: await import("./app/api/body/route.ts"),
      bodyLog: await import("./app/api/body/[id]/route.ts"),
      bodyRestore: await import("./app/api/body/restore/route.ts"),
      bodyPhotos: await import("./app/api/body/photos/route.ts"),
      bodyPhoto: await import("./app/api/body/photos/[id]/route.ts"),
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
    return (await res.json()) as { token: string; user: { _id: string; email: string; settings: { mealSlots: unknown[]; theme: string; onboardingDone?: boolean } } };
  }

  test("login cria o usuário com configurações padrão e reaproveita no segundo login", async () => {
    const first = await login();
    assert.equal(first.user.email, "victor@example.com");
    assert.equal(first.user.settings.mealSlots.length, 4);
    assert.equal(first.user.settings.theme, "system");
    assert.equal(first.user.settings.onboardingDone, false); // usuário novo passa pelo primeiro acesso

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

  test("mudar a meta guarda a anterior com o período em que valeu", async () => {
    const { token } = await login();
    type Hist = { settings: { goalsSince?: string; goalHistory?: { from: string; to: string; goals: { daily: { kcal: number } } }[] } };
    const patch = async (body: object) => {
      const res = await routes.settings.PATCH(json(body, token, "PATCH"));
      assert.equal(res.status, 200, await res.clone().text());
      return ((await res.json()) as { user: Hist }).user.settings;
    };
    const g = (kcal: number) => ({ daily: { kcal, carbs: 200, fat: 60, protein: 120 } });
    await patch({ onboardingDone: true });
    const antes = (await patch({ goals: g(1900), goalsFrom: "2099-01-05" })).goalHistory?.length ?? 0;

    const a = await patch({ goals: g(2100), goalsFrom: "2099-01-10" });
    assert.equal(a.goalHistory?.length, antes + 1);
    const last = a.goalHistory!.at(-1)!;
    assert.equal(last.goals.daily.kcal, 1900); // a meta que acabou de sair
    assert.equal(last.from, "2099-01-05");
    assert.equal(last.to, "2099-01-09"); // até a véspera da nova
    assert.equal(a.goalsSince, "2099-01-10");

    // Mesma meta de novo: nada muda. Outra mudança no mesmo dia: só substitui, sem bloco vazio.
    assert.equal((await patch({ goals: g(2100), goalsFrom: "2099-01-12" })).goalHistory?.length, antes + 1);
    const c = await patch({ goals: g(2300), goalsFrom: "2099-01-10" });
    assert.equal(c.goalHistory?.length, antes + 1);
    assert.equal(c.goalsSince, "2099-01-10");

    // Mudar outra coisa (tema) não mexe no histórico.
    assert.equal((await patch({ theme: "dark" })).goalHistory?.length, antes + 1);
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
    assert.deepEqual([body.food._id, body.from], ["u1", "mine"]);

    // O meu alimento vence o do sistema com o mesmo código; sem o meu, vem o do sistema.
    await foods.insertOne({ ...base, _id: "off:7891000100103", ownerId: null, visibility: "system", name: "Do sistema", barcode: "7891000100103" });
    const mine = (await (await routes.barcode.GET(get(token), params("7891000100103"))).json()) as { food: { _id: string }; from: string };
    assert.deepEqual([mine.food._id, mine.from], ["u1", "mine"]);
    const theirs = (await (await routes.barcode.GET(get(other.token), params("7891000100103"))).json()) as { food: { _id: string }; from: string };
    assert.deepEqual([theirs.food._id, theirs.from], ["u2", "mine"]);
    await foods.deleteOne({ _id: "u1" });
    const system = (await (await routes.barcode.GET(get(token), params("7891000100103"))).json()) as { food: { _id: string }; from: string };
    assert.deepEqual([system.food._id, system.from], ["off:7891000100103", "cache"]);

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

  // ----- Entrega 3: adição rápida, "Meus Alimentos", contagem e última quantidade -----

  type QuickEntry = Entry & { type: string; quick?: { carbs: number; fat: number; protein: number; alcohol: number }; snapshot: { name: string; per100g: { kcal: number; carbsTotal: number; fat: number; protein: number } } };

  test("adição rápida: calcula as calorias, valida, edita macros e não aceita quantidade", async () => {
    const { token } = await login("google-rapida", "rapida@example.com");
    const other = await login("google-rapida-2", "rapida2@example.com");
    const post = (body: unknown) => routes.diary.POST(json(body, token));

    let r = await post({ date: "2026-12-10", mealSlotId: "lanche", type: "quick", carbs: 10, fat: 5, protein: 20, alcohol: 2 });
    assert.equal(r.status, 201, await r.clone().text());
    const { entry } = (await r.json()) as { entry: QuickEntry };
    assert.equal(entry.type, "quick");
    assert.equal(entry.snapshot.name, "Adição rápida");
    assert.equal(entry.grams, 100);
    // 4×10 + 9×5 + 4×20 + 7×2
    assert.equal(entry.snapshot.per100g.kcal, 179);
    assert.deepEqual(entry.quick, { carbs: 10, fat: 5, protein: 20, alcohol: 2 });

    r = await post({ date: "2026-12-10", mealSlotId: "lanche", type: "quick", name: "  Bolo da festa ", carbs: 45, fat: 12, protein: 5 });
    assert.equal(r.status, 201, await r.clone().text());
    const named = ((await r.json()) as { entry: QuickEntry }).entry;
    assert.equal(named.snapshot.name, "Bolo da festa");
    assert.equal(named.snapshot.per100g.kcal, 308);
    assert.equal(named.quick?.alcohol, 0);

    // Validações: sem macros, negativos, calorias enviadas, refeição inexistente.
    assert.equal((await post({ date: "2026-12-10", mealSlotId: "lanche", type: "quick", carbs: 0, fat: 0, protein: 0 })).status, 400);
    assert.equal((await post({ date: "2026-12-10", mealSlotId: "lanche", type: "quick", carbs: -1, fat: 0, protein: 5 })).status, 400);
    assert.equal((await post({ date: "2026-12-10", mealSlotId: "lanche", type: "quick", carbs: 1, fat: 0, protein: 5, kcal: 999 })).status, 400);
    assert.equal((await post({ date: "2026-12-10", mealSlotId: "nao-existe", type: "quick", carbs: 1, fat: 0, protein: 5 })).status, 400);
    assert.equal((await post({ date: "2026-12-10", mealSlotId: "lanche", type: "quick", refId: "taco:3", grams: 100 })).status, 400);

    // Aparece no diário do dia e não entra nos recentes da busca.
    const day = await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-10"));
    const entries = ((await day.json()) as { entries: QuickEntry[] }).entries;
    assert.deepEqual(entries.map((e) => e._id), [entry._id, named._id]);
    assert.deepEqual((await search(token, "")).foods, []);

    // Editar macros recalcula as calorias; nome vazio volta ao padrão.
    const patch = (id: string, body: unknown, t = token) => routes.entry.PATCH(json(body, t, "PATCH"), idParams(id));
    r = await patch(entry._id, { protein: 25, name: "Lanche da tarde" });
    assert.equal(r.status, 200, await r.clone().text());
    let updated = ((await r.json()) as { entry: QuickEntry }).entry;
    assert.equal(updated.snapshot.per100g.kcal, 199);
    assert.equal(updated.snapshot.per100g.protein, 25);
    assert.equal(updated.snapshot.name, "Lanche da tarde");
    assert.deepEqual(updated.quick, { carbs: 10, fat: 5, protein: 25, alcohol: 2 });
    r = await patch(entry._id, { name: "", alcohol: 0, mealSlotId: "jantar" });
    updated = ((await r.json()) as { entry: QuickEntry }).entry;
    assert.deepEqual([updated.snapshot.name, updated.snapshot.per100g.kcal, updated.mealSlotId], ["Adição rápida", 185, "jantar"]);

    // Quantidade não vale para a adição rápida, e macros não valem para alimento.
    assert.equal((await patch(entry._id, { grams: 50 })).status, 400);
    assert.equal((await patch(entry._id, { carbs: 0, fat: 0, protein: 0 })).status, 400);
    assert.equal((await patch(entry._id, { protein: 1 }, other.token)).status, 404);
    r = await post({ date: "2026-12-10", mealSlotId: "lanche", refId: "taco:3", grams: 100 });
    const food = ((await r.json()) as { entry: QuickEntry }).entry;
    assert.equal((await patch(food._id, { carbs: 10 })).status, 400);

    // Copiar mantém os macros.
    r = await routes.copy.POST(json({ ids: [named._id], date: "2026-12-11", mealSlotId: "cafe" }, token));
    const [copy] = ((await r.json()) as { entries: QuickEntry[] }).entries;
    assert.deepEqual([copy!.type, copy!.snapshot.per100g.kcal, copy!.quick?.carbs], ["quick", 308, 45]);
  });

  test("busca com filtros: dono, origem e período de criação (sozinhos ou com o nome)", async () => {
    const { token, user } = await login("google-filtros", "filtros@example.com");
    const other = await login("google-filtros-2", "filtros2@example.com");
    const foods = db.collections(await db.getDb()).foods;
    const mk = (id: string, ownerId: string | null, source: "user" | "taco" | "off", createdAt: string, visibility: "private" | "public" = "private") => ({
      _id: id,
      ownerId,
      visibility,
      verified: visibility === "public",
      source,
      name: `Filtro ${id}`,
      servings: [],
      per100g: { kcal: 100, carbsTotal: 10, fiber: 0, fat: 1, protein: 5 },
      createdAt,
      updatedAt: createdAt,
    });
    await foods.insertMany([
      mk("fx-meu-velho", user._id, "user", "2026-01-10T12:00:00.000Z"),
      mk("fx-meu-novo", user._id, "user", "2026-12-10T12:00:00.000Z"),
      mk("fx-off", null, "off", "2026-06-01T12:00:00.000Z"),
      mk("fx-taco", null, "taco", "2026-03-01T12:00:00.000Z"),
      mk("fx-alheio", other.user._id, "user", "2026-05-01T12:00:00.000Z", "public"),
      mk("fx-alheio-privado", other.user._id, "user", "2026-05-02T12:00:00.000Z"),
    ]);
    const ids = async (qs: string) => {
      const res = await routes.search.GET(get(token, `http://test/api/foods/search?${qs}`));
      assert.equal(res.status, 200, await res.clone().text());
      return ((await res.json()) as { foods: { _id: string }[] }).foods.map((f) => f._id).sort();
    };
    assert.deepEqual(await ids("owner=mine&q=filtro"), ["fx-meu-novo", "fx-meu-velho"]);
    assert.deepEqual(await ids("owner=system&q=filtro"), ["fx-off", "fx-taco"]);
    assert.deepEqual(await ids("owner=community&q=filtro"), ["fx-alheio"]); // o privado de outro usuário nunca aparece
    assert.deepEqual(await ids("source=off&q=filtro"), ["fx-off"]);
    assert.deepEqual(await ids("source=user&q=filtro"), ["fx-alheio", "fx-meu-novo", "fx-meu-velho"]);
    // Período: de 01/05 a 30/06 (inclusive), com e sem o nome.
    const range = "createdFrom=2026-05-01T00:00:00.000Z&createdTo=2026-06-30T23:59:59.999Z";
    assert.deepEqual(await ids(`${range}&q=filtro`), ["fx-alheio", "fx-off"]);
    assert.deepEqual(await ids(`${range}&owner=system`), ["fx-off"]);
    assert.deepEqual(await ids("createdFrom=2026-12-01T00:00:00.000Z&q=filtro"), ["fx-meu-novo"]);
    // Só filtros, sem nome: lista (os mais novos primeiro); nome que não bate esvazia.
    assert.deepEqual(await ids("owner=mine&source=user&createdTo=2026-02-01T00:00:00.000Z"), ["fx-meu-velho"]);
    assert.deepEqual(await ids("owner=mine&q=naoexiste"), []);
    // Filtros também valem em Meus Alimentos.
    assert.deepEqual(await ids("mine=1&createdFrom=2026-12-01T00:00:00.000Z"), ["fx-meu-novo"]);
    // Valores inválidos.
    for (const bad of ["owner=todos", "source=xyz", "createdFrom=ontem", "createdTo=2026-12-01"]) {
      assert.equal((await routes.search.GET(get(token, `http://test/api/foods/search?q=a&${bad}`))).status, 400, bad);
    }
    // Receitas: o mesmo período.
    const rec = await routes.recipes.GET(get(token, "http://test/api/recipes?createdFrom=2999-01-01T00:00:00.000Z"));
    assert.equal(rec.status, 200);
    assert.deepEqual(((await rec.json()) as { recipes: unknown[] }).recipes, []);
    assert.equal((await routes.recipes.GET(get(token, "http://test/api/recipes?createdTo=hoje"))).status, 400);
  });

  test("busca: Meus Alimentos, total de resultados e última quantidade nos recentes", async () => {
    const { token, user } = await login("google-meus", "meus@example.com");
    const other = await login("google-meus-2", "meus2@example.com");
    const mine = async (q: string, t = token) => {
      const res = await routes.search.GET(get(t, `http://test/api/foods/search?mine=1&q=${encodeURIComponent(q)}`));
      assert.equal(res.status, 200, await res.clone().text());
      return ((await res.json()) as { foods: { _id: string; name: string }[] }).foods;
    };
    assert.deepEqual(await mine(""), []);

    const foods = db.collections(await db.getDb()).foods;
    const now = new Date().toISOString();
    const base = { visibility: "private" as const, source: "user" as const, servings: [{ name: "scoop", grams: 30 }], per100g: { kcal: 400, carbsTotal: 10, fiber: 0, fat: 7, protein: 73 }, verified: false, createdAt: now, updatedAt: now };
    await foods.insertOne({ ...base, _id: "whey-meu", ownerId: user._id, name: "Whey protein baunilha" });
    await foods.insertOne({ ...base, _id: "aveia-minha", ownerId: user._id, name: "Aveia da casa" });
    await foods.insertOne({ ...base, _id: "whey-alheio", ownerId: other.user._id, name: "Whey protein chocolate" });

    assert.deepEqual((await mine("")).map((f) => f._id), ["aveia-minha", "whey-meu"]);
    assert.deepEqual((await mine("whey")).map((f) => f._id), ["whey-meu"]);
    assert.deepEqual((await mine("arroz")).map((f) => f._id), []);
    assert.deepEqual((await mine("", other.token)).map((f) => f._id), ["whey-alheio"]);

    // Total: quantos acharia (para "Com menos palavras").
    const res = await routes.search.GET(get(token, "http://test/api/foods/search?q=arroz&limit=1"));
    const body = (await res.json()) as { foods: unknown[]; total: number };
    assert.equal(body.foods.length, 1);
    assert.ok(body.total > 1, String(body.total));
    const none = (await (await routes.search.GET(get(token, "http://test/api/foods/search?q=arroz%20xyzw"))).json()) as { foods: unknown[]; total: number };
    assert.deepEqual([none.foods.length, none.total], [0, 0]);

    // Recentes trazem a última quantidade usada de cada alimento.
    await routes.diary.POST(json({ date: "2026-12-10", mealSlotId: "cafe", refId: "whey-meu", grams: 30, serving: { name: "scoop", quantity: 1 } }, token));
    await routes.diary.POST(json({ date: "2026-12-11", mealSlotId: "cafe", refId: "whey-meu", grams: 60, serving: { name: "scoop", quantity: 2 } }, token));
    await routes.diary.POST(json({ date: "2026-12-11", mealSlotId: "cafe", refId: "taco:3", grams: 150 }, token));
    const recent = (await (await routes.search.GET(get(token, "http://test/api/foods/search"))).json()) as {
      foods: { _id: string }[];
      lastUsed: Record<string, { grams: number; serving?: { name: string; quantity: number } }>;
    };
    assert.deepEqual(recent.foods.map((f) => f._id), ["taco:3", "whey-meu"]);
    assert.deepEqual(recent.lastUsed["whey-meu"], { grams: 60, serving: { name: "scoop", quantity: 2 } });
    assert.deepEqual(recent.lastUsed["taco:3"], { grams: 150 });
  });

  // ----- Entrega 4: meus alimentos e receitas -----

  type FoodDoc = { _id: string; name: string; ownerId: string | null; brand?: string; servings: { name: string; grams: number }[]; defaultServing?: string; referenceGrams?: number; per100g: { kcal: number; protein: number; saturatedFat?: number | null }; quality?: { category?: string; protein?: string }; copiedFrom?: string };
  type RecipeDoc = {
    _id: string;
    name: string;
    servings: number;
    servingGrams: number;
    totalRawG: number;
    totalWeightG: number;
    per100g: { kcal: number; protein: number };
    ingredients: { type: string; refId: string; grams: number; name: string; missing?: boolean }[];
    quality: { protein: string | null; proteinNote?: string };
    fromDiary?: boolean;
    description?: string;
  };
  const close = (a: number, b: number, eps = 0.05) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

  test("alimentos próprios: criar, listar, ver, editar, excluir, desfazer e permissões", async () => {
    const { token, user } = await login("google-itens", "itens@example.com");
    const other = await login("google-itens-2", "itens2@example.com");
    const pasta = {
      name: "Pasta de amendoim integral",
      brand: "",
      referenceGrams: 30,
      per100g: { kcal: 626.7, carbsTotal: 20, fiber: 8, fat: 53.3, protein: 26.7, saturatedFat: 10, sodiumMg: 650 },
      servings: [{ name: "Colher de sopa", grams: 15 }],
      defaultServing: "Colher de sopa",
      quality: { category: "nozes" },
    };
    let r = await routes.foods.POST(json(pasta, token));
    assert.equal(r.status, 201, await r.clone().text());
    const { food } = (await r.json()) as { food: FoodDoc };
    assert.equal(food.ownerId, user._id);
    assert.equal(food.brand, undefined); // marca vazia não é gravada
    assert.equal(food.referenceGrams, 30);

    // Validações.
    assert.equal((await routes.foods.POST(json({ ...pasta, name: "" }, token))).status, 400);
    assert.equal((await routes.foods.POST(json({ ...pasta, per100g: { kcal: 1 } }, token))).status, 400);
    assert.equal((await routes.foods.POST(json({ ...pasta, defaultServing: "Pote" }, token))).status, 400);
    assert.equal((await routes.foods.POST(json({ ...pasta, barcode: "12" }, token))).status, 400);
    assert.equal((await routes.foods.POST(json({ ...pasta, servings: [{ name: "a", grams: 1 }, { name: "A", grams: 2 }], defaultServing: null }, token))).status, 400);
    assert.equal((await routes.foods.POST(json(pasta))).status, 401);

    // Listar: só os meus, com busca sem acento.
    const list = async (t: string, q = "") => {
      const res = await routes.foods.GET(get(t, `http://test/api/foods?q=${encodeURIComponent(q)}`));
      assert.equal(res.status, 200);
      return ((await res.json()) as { foods: FoodDoc[] }).foods;
    };
    assert.deepEqual((await list(token)).map((f) => f._id), [food._id]);
    assert.deepEqual((await list(token, "amendo")).map((f) => f._id), [food._id]);
    assert.deepEqual(await list(token, "arroz"), []);
    assert.deepEqual(await list(other.token), []);

    // Ver: o meu (mine), o da TACO (só leitura) e o de outra pessoa (404).
    r = await routes.food.GET(get(token), idParams(food._id));
    assert.equal(((await r.json()) as { mine: boolean }).mine, true);
    r = await routes.food.GET(get(token), idParams("taco:3"));
    const taco = (await r.json()) as { food: FoodDoc; mine: boolean };
    assert.equal(taco.mine, false);
    assert.equal(taco.food.quality?.category, "cereais"); // categoria vinda da TACO
    assert.equal((await routes.food.GET(get(other.token), idParams(food._id))).status, 404);

    // Editar: só o dono; null remove; porção padrão removida da lista deixa de ser padrão.
    const patch = (id: string, body: unknown, t = token) => routes.food.PATCH(json(body, t, "PATCH"), idParams(id));
    r = await patch(food._id, { name: "Pasta de amendoim", referenceGrams: null, servings: [{ name: "Pote", grams: 500 }] });
    assert.equal(r.status, 200, await r.clone().text());
    const edited = ((await r.json()) as { food: FoodDoc }).food;
    assert.deepEqual([edited.name, edited.referenceGrams, edited.defaultServing], ["Pasta de amendoim", undefined, undefined]);
    assert.equal((await patch(food._id, {})).status, 400);
    assert.equal((await patch(food._id, { defaultServing: "Colher" })).status, 400);
    assert.equal((await patch(food._id, { name: "x" }, other.token)).status, 404);
    assert.equal((await patch("taco:3", { name: "Meu arroz" })).status, 403);
    assert.equal((await routes.food.DELETE(del(token), idParams("taco:3"))).status, 403);

    // Criar cópia de um alimento da TACO.
    r = await routes.foods.POST(json({ name: "Arroz da casa", per100g: taco.food.per100g, servings: [], copiedFrom: "taco:3", quality: taco.food.quality }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const copy = ((await r.json()) as { food: FoodDoc }).food;
    assert.equal(copy.copiedFrom, "taco:3");
    assert.equal((await routes.foods.POST(json({ ...pasta, copiedFrom: "nao-existe" }, token))).status, 404);

    // Excluir e desfazer.
    assert.equal((await routes.food.DELETE(del(other.token), idParams(copy._id))).status, 404);
    assert.equal((await routes.food.DELETE(del(token), idParams(copy._id))).status, 204);
    assert.equal((await routes.food.GET(get(token), idParams(copy._id))).status, 404);
    assert.equal((await routes.foodRestore.POST(json({}, other.token), idParams(copy._id))).status, 404);
    assert.equal((await routes.foodRestore.POST(json({}, token), idParams(copy._id))).status, 200);
    assert.equal((await routes.food.GET(get(token), idParams(copy._id))).status, 200);
    assert.equal((await routes.foodRestore.POST(json({}, token), idParams(copy._id))).status, 404);
  });

  test("receitas: cálculo por 100 g da receita pronta, aninhadas, ciclo, cópia e exclusão", async () => {
    const { token } = await login("google-receitas", "receitas@example.com");
    const other = await login("google-receitas-2", "receitas2@example.com");
    const post = (body: unknown, t = token) => routes.recipes.POST(json(body, t));
    const create = async (body: unknown) => {
      const r = await post(body);
      assert.equal(r.status, 201, await r.clone().text());
      return ((await r.json()) as { recipe: RecipeDoc }).recipe;
    };

    // Arroz cozido (taco:3, 128 kcal) 200 g + feijão (taco:561) 100 g, pronta pesa 400 g, rende 2.
    const feijao = (await (await routes.food.GET(get(token), idParams("taco:561"))).json()) as { food: FoodDoc };
    const base = await create({
      name: "Arroz com feijão",
      description: "  Refogar e cozinhar.  ",
      servings: 2,
      cookedWeightG: 400,
      ingredients: [
        { type: "food", refId: "taco:3", grams: 200 },
        { type: "food", refId: "taco:561", grams: 100 },
      ],
    });
    assert.equal(base.totalRawG, 300);
    assert.equal(base.totalWeightG, 400);
    assert.equal(base.servingGrams, 200);
    assert.equal(base.description, "Refogar e cozinhar.");
    close(base.per100g.kcal, (128 * 2 + feijao.food.per100g.kcal) / 4);
    assert.deepEqual(base.ingredients.map((i) => i.name), ["Arroz, tipo 1, cozido", feijao.food.name]);

    // Receita aninhada: 1 porção (200 g) da anterior + 100 g de arroz, sem peso pronto.
    const prato = await create({
      name: "Prato completo",
      servings: 1,
      ingredients: [
        { type: "recipe", refId: base._id, grams: 200, serving: { name: "porção", quantity: 1 } },
        { type: "food", refId: "taco:3", grams: 100 },
      ],
    });
    assert.equal(prato.totalWeightG, 300);
    close(prato.per100g.kcal, (base.per100g.kcal * 2 + 128) / 3);
    assert.equal(prato.ingredients[0]!.name, "Arroz com feijão");

    // Ciclo: a base não pode passar a conter o prato (que já a contém), nem a si mesma.
    const patch = (id: string, body: unknown, t = token) => routes.recipe.PATCH(json(body, t, "PATCH"), idParams(id));
    let r = await patch(base._id, { ingredients: [{ type: "recipe", refId: prato._id, grams: 100 }] });
    assert.equal(r.status, 400, await r.clone().text());
    assert.match(((await r.json()) as { error: string }).error, /ela mesma/);
    assert.equal((await patch(base._id, { ingredients: [{ type: "recipe", refId: base._id, grams: 100 }] })).status, 400);

    // Validações e privacidade.
    assert.equal((await post({ name: "Vazia", servings: 1, ingredients: [] })).status, 400);
    assert.equal((await post({ name: "X", servings: 0, ingredients: [{ type: "food", refId: "taco:3", grams: 1 }] })).status, 400);
    assert.equal((await post({ name: "X", servings: 1, ingredients: [{ type: "food", refId: "nao-existe", grams: 1 }] })).status, 404);
    assert.equal((await post({ name: "X", servings: 1, ingredients: [{ type: "recipe", refId: base._id, grams: 1 }] }, other.token)).status, 404);
    assert.equal((await routes.recipe.GET(get(other.token), idParams(base._id))).status, 404);
    assert.equal((await patch(base._id, { name: "Minha" }, other.token)).status, 404);

    // Editar: peso pronto null volta para a soma; muda o cálculo.
    r = await patch(base._id, { cookedWeightG: null, description: "" });
    assert.equal(r.status, 200, await r.clone().text());
    const edited = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    assert.equal(edited.totalWeightG, 300);
    assert.equal(edited.servingGrams, 150);
    assert.equal(edited.description, undefined);

    // Contrato da busca: GET /api/recipes?q= devolve { recipes: [{ _id, name, servings, servingGrams, per100g }] }.
    r = await routes.recipes.GET(get(token, `http://test/api/recipes?q=${encodeURIComponent("arroz feij")}`));
    assert.equal(r.status, 200);
    const found = ((await r.json()) as { recipes: RecipeDoc[] }).recipes;
    assert.deepEqual(found.map((x) => x._id), [base._id]);
    assert.ok(found[0]!.per100g.kcal > 0 && found[0]!.servingGrams === 150 && found[0]!.servings === 2);
    r = await routes.recipes.GET(get(other.token, "http://test/api/recipes"));
    assert.deepEqual(((await r.json()) as { recipes: unknown[] }).recipes, []);

    // Qualidade: cereal + leguminosa se completam.
    assert.equal(edited.quality.protein, "complete");
    assert.match(edited.quality.proteinNote ?? "", /completam/);

    // Copiar.
    const copy = await create({ name: "Arroz com feijão (cópia)", servings: 2, ingredients: edited.ingredients.map(({ type, refId, grams }) => ({ type, refId, grams })), copiedFrom: base._id });
    assert.equal(copy.totalRawG, 300);

    // Excluir: a base é ingrediente do prato (409); o prato pode; desfazer volta.
    assert.equal((await routes.recipe.DELETE(del(token), idParams(base._id))).status, 409);
    assert.equal((await routes.recipe.DELETE(del(token), idParams(prato._id))).status, 204);
    assert.equal((await routes.recipe.GET(get(token), idParams(prato._id))).status, 404);
    assert.equal((await routes.recipeRestore.POST(json({}, token), idParams(prato._id))).status, 200);
    assert.equal((await routes.recipe.GET(get(token), idParams(prato._id))).status, 200);

    // Alimento meu usado numa receita não pode ser excluído.
    const mine = ((await (await routes.foods.POST(json({ name: "Tempero", per100g: { kcal: 10, carbsTotal: 1, fiber: null, fat: 0, protein: 0 }, servings: [] }, token))).json()) as { food: FoodDoc }).food;
    await create({ name: "Com tempero", servings: 1, ingredients: [{ type: "food", refId: mine._id, grams: 5 }] });
    assert.equal((await routes.food.DELETE(del(token), idParams(mine._id))).status, 409);
  });

  test("receitas no diário: lançar, ajustar só neste lançamento e agrupar como receita", async () => {
    const { token } = await login("google-rec-diario", "recdiario@example.com");
    const r0 = await routes.recipes.POST(
      json({ name: "Marmita", servings: 2, cookedWeightG: 500, ingredients: [{ type: "food", refId: "taco:3", grams: 300 }, { type: "food", refId: "taco:561", grams: 100 }] }, token),
    );
    const recipe = ((await r0.json()) as { recipe: RecipeDoc }).recipe;

    type REntry = Entry & { type: string; snapshot: { name: string; per100g: { kcal: number }; recipe?: { totalWeightG: number; servingGrams: number; customized?: boolean; ingredients: { refId: string; grams: number }[] } } };
    // Lança 1 porção (250 g).
    let r = await routes.diary.POST(json({ date: "2026-12-20", mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams: 250, serving: { name: "porção", quantity: 1 } }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const entry = ((await r.json()) as { entry: REntry }).entry;
    assert.equal(entry.type, "recipe");
    assert.equal(entry.snapshot.name, "Marmita");
    close(entry.snapshot.per100g.kcal, recipe.per100g.kcal);
    assert.equal(entry.snapshot.recipe!.totalWeightG, 500);
    assert.equal((await routes.diary.POST(json({ date: "2026-12-20", mealSlotId: "almoco", type: "recipe", refId: "nao-existe", grams: 10 }, token))).status, 404);
    assert.equal((await routes.diary.POST(json({ date: "2026-12-20", mealSlotId: "almoco", refId: "taco:3", grams: 10, ingredients: [{ type: "food", refId: "taco:3", grams: 10 }] }, token))).status, 400);

    // Só neste lançamento: no prato foram 150 g de arroz (sem feijão) + 20 g de azeite (taco:?) extra.
    const azeite = (await search(token, "azeite")).foods[0]!;
    r = await routes.entry.PATCH(
      json({ ingredients: [{ type: "food", refId: "taco:3", grams: 150 }, { type: "food", refId: azeite._id, grams: 10 }] }, token, "PATCH"),
      idParams(entry._id),
    );
    assert.equal(r.status, 200, await r.clone().text());
    const custom = ((await r.json()) as { entry: REntry }).entry;
    assert.equal(custom.snapshot.recipe!.customized, true);
    // O lançamento vira o prato: 160 g crus × (500 g pronta ÷ 400 g crus) = 200 g, 1 porção.
    assert.deepEqual(custom.snapshot.recipe!.ingredients.map((i) => [i.refId, i.grams]), [["taco:3", 150], [azeite._id, 10]]);
    assert.equal(custom.grams, 200);
    assert.deepEqual((custom as REntry & { serving?: unknown }).serving, { name: "porção", quantity: 1 });
    assert.equal(custom.snapshot.recipe!.totalWeightG, 200);
    assert.equal(custom.snapshot.recipe!.servingGrams, 200);
    const azeiteKcal = (await (await routes.food.GET(get(token), idParams(azeite._id))).json()) as { food: FoodDoc };
    close(custom.snapshot.per100g.kcal, (128 * 1.5 + azeiteKcal.food.per100g.kcal * 0.1) / 2);
    // Mudar a quantidade depois mantém a composição ajustada (os ingredientes escalam juntos no app).
    r = await routes.entry.PATCH(json({ grams: 100, serving: null }, token, "PATCH"), idParams(entry._id));
    const half = ((await r.json()) as { entry: REntry }).entry;
    assert.equal(half.grams, 100);
    close(half.snapshot.per100g.kcal, custom.snapshot.per100g.kcal);
    // Lançar já com a composição ajustada: o peso também vem do prato.
    r = await routes.diary.POST(
      json({ date: "2026-12-20", mealSlotId: "lanche", type: "recipe", refId: recipe._id, grams: 250, ingredients: [{ type: "food", refId: "taco:3", grams: 80 }] }, token),
    );
    assert.equal(r.status, 201, await r.clone().text());
    const launched = ((await r.json()) as { entry: REntry }).entry;
    assert.equal(launched.grams, 100); // 80 g × 1,25
    await routes.entry.DELETE(del(token), idParams(launched._id));
    assert.equal((await routes.entry.PATCH(json({ ingredients: [{ type: "food", refId: "taco:3", grams: 0 }] }, token, "PATCH"), idParams(entry._id))).status, 400);
    // A receita original não muda.
    const again = ((await (await routes.recipe.GET(get(token), idParams(recipe._id))).json()) as { recipe: RecipeDoc }).recipe;
    assert.equal(again.ingredients.length, 2);
    // Alimento não lançado como receita não tem ingredientes.
    const foodEntry = ((await (await routes.diary.POST(json({ date: "2026-12-20", mealSlotId: "jantar", refId: "taco:3", grams: 150 }, token))).json()) as { entry: Entry }).entry;
    assert.equal((await routes.entry.PATCH(json({ ingredients: [{ type: "food", refId: "taco:3", grams: 1 }] }, token, "PATCH"), idParams(foodEntry._id))).status, 400);

    // Agrupar como receita: arroz 150 g + feijão 120 g no jantar, trocando pela receita.
    const feijaoEntry = ((await (await routes.diary.POST(json({ date: "2026-12-20", mealSlotId: "jantar", refId: "taco:561", grams: 120 }, token))).json()) as { entry: Entry }).entry;
    const day = async () => ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-20"))).json()) as { entries: REntry[] }).entries;
    const kcalBefore = (await day()).filter((e) => e.mealSlotId === "jantar").reduce((t, e) => t + (e.snapshot.per100g.kcal * e.grams) / 100, 0);
    r = await routes.fromDiary.POST(json({ ids: [foodEntry._id, feijaoEntry._id], name: "Prato feito", servings: 1 }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const grouped = (await r.json()) as { recipe: RecipeDoc; entry: REntry; removed: string[] };
    assert.equal(grouped.recipe.fromDiary, true);
    assert.equal(grouped.recipe.totalWeightG, 270);
    assert.deepEqual(grouped.removed.sort(), [foodEntry._id, feijaoEntry._id].sort());
    const jantar = (await day()).filter((e) => e.mealSlotId === "jantar");
    assert.deepEqual(jantar.map((e) => [e.type, e.snapshot.name, e.grams]), [["recipe", "Prato feito", 270]]);
    const kcalAfter = jantar.reduce((t, e) => t + (e.snapshot.per100g.kcal * e.grams) / 100, 0);
    close(kcalAfter, kcalBefore, 0.5); // os valores não mudam
    // Sem trocar: os itens ficam.
    r = await routes.fromDiary.POST(json({ ids: [entry._id], name: "Só a receita", servings: 1, replace: false }, token));
    assert.equal(r.status, 201, await r.clone().text());
    assert.equal(((await r.json()) as { entry: unknown }).entry, null);
    assert.ok((await day()).some((e) => e._id === entry._id));
    assert.equal((await routes.fromDiary.POST(json({ ids: ["nao-existe"], name: "X", servings: 1 }, token))).status, 404);
  });

  test("primeiro acesso: perfil, meta e marca de concluído", async () => {
    const { token } = await login("google-onb", "onb@example.com");
    const profile = { goal: "lose", sex: "male", age: 30, heightCm: 180, weightKg: 80, activity: "moderate" };
    const daily = { kcal: 2210, carbs: 239, fat: 61, protein: 176 };
    let r = await routes.settings.PATCH(json({ profile, goals: { daily }, onboardingDone: true }, token, "PATCH"));
    assert.equal(r.status, 200, await r.clone().text());
    const { user } = (await r.json()) as { user: { settings: { profile: unknown; onboardingDone: boolean; goals: { daily: unknown } } } };
    assert.deepEqual(user.settings.profile, profile);
    assert.equal(user.settings.onboardingDone, true);
    assert.deepEqual(user.settings.goals.daily, daily);
    // O login seguinte não volta a pedir o primeiro acesso.
    assert.equal((await login("google-onb", "onb@example.com")).user.settings.onboardingDone, true);

    const bad = (p: unknown) => routes.settings.PATCH(json({ profile: p }, token, "PATCH"));
    assert.equal((await bad({ ...profile, goal: "voar" })).status, 400);
    assert.equal((await bad({ ...profile, age: 5 })).status, 400);
    assert.equal((await bad({ ...profile, extra: 1 })).status, 400);
    assert.equal((await routes.settings.PATCH(json({ onboardingDone: "sim" }, token, "PATCH"))).status, 400);
  });

  test("refeições: metas todas ou nenhuma, renomear, remover movendo os lançamentos", async () => {
    type Slot = { id: string; name: string; order: number; goals?: Record<string, number> };
    const { token } = await login("google-ref", "ref@example.com");
    const other = await login("google-ref-2", "ref2@example.com");
    const g = { kcal: 500, carbs: 60, fat: 15, protein: 30 };
    const slots: Slot[] = [
      { id: "cafe", name: "Café da manhã", order: 0, goals: g },
      { id: "almoco", name: "Almoço", order: 1, goals: g },
      { id: "lanche", name: "Lanche", order: 2, goals: g },
      { id: "jantar", name: "Jantar", order: 3, goals: g },
    ];
    const patch = (body: unknown) => routes.settings.PATCH(json(body, token, "PATCH"));
    assert.equal((await patch({ mealSlots: slots })).status, 200);
    // Só uma refeição com meta: recusado.
    const mixed = slots.map((s, i) => (i === 0 ? s : { id: s.id, name: s.name, order: s.order }));
    assert.equal((await patch({ mealSlots: mixed })).status, 400);
    assert.equal((await patch({ mealSlots: [] })).status, 400);

    // Lançamentos no lanche (dois dias) e um na lixeira do "Desfazer".
    const add = async (date: string) => {
      const r = await routes.diary.POST(json({ date, mealSlotId: "lanche", refId: "taco:3", grams: 100 }, token));
      assert.equal(r.status, 201, await r.clone().text());
      return ((await r.json()) as { entry: { _id: string } }).entry;
    };
    await add("2026-11-01");
    await add("2026-11-02");
    const trashed = await add("2026-11-03");
    assert.equal((await routes.entry.DELETE(del(token), idParams(trashed._id))).status, 204);

    let r = await routes.meals.GET(get(token));
    assert.equal(r.status, 200);
    assert.equal(((await r.json()) as { counts: Record<string, number> }).counts.lanche, 2);
    r = await routes.meals.GET(get(other.token));
    assert.deepEqual(((await r.json()) as { counts: Record<string, number> }).counts, {});

    // Renomear e reordenar.
    const renamed = slots.map((s) => (s.id === "lanche" ? { ...s, name: "Merenda", order: 0 } : s.id === "cafe" ? { ...s, order: 2 } : s));
    r = await patch({ mealSlots: renamed });
    assert.equal(r.status, 200, await r.clone().text());

    // Remover o lanche: o PATCH comum recusa; PUT /meals exige destino válido e move tudo.
    const without = renamed.filter((s) => s.id !== "lanche");
    assert.equal((await patch({ mealSlots: without })).status, 409);
    const put = (body: unknown, t = token) => routes.meals.PUT(json(body, t, "PUT"));
    assert.equal((await put({ mealSlots: without })).status, 409);
    assert.equal((await put({ mealSlots: without, moveEntries: { lanche: "lanche" } })).status, 400);
    r = await put({ mealSlots: without, moveEntries: { lanche: "jantar" } });
    assert.equal(r.status, 200, await r.clone().text());
    const res = (await r.json()) as { user: { settings: { mealSlots: Slot[] } }; moved: number };
    assert.equal(res.moved, 2);
    assert.deepEqual(res.user.settings.mealSlots.map((s) => s.id), ["cafe", "almoco", "jantar"]);
    for (const date of ["2026-11-01", "2026-11-02"]) {
      const d = (await (await routes.diary.GET(get(token, `http://test/api/diary?date=${date}`))).json()) as { entries: { mealSlotId: string }[] };
      assert.deepEqual(d.entries.map((e) => e.mealSlotId), ["jantar"]);
    }
    // O "Desfazer" devolve o lançamento já na refeição nova.
    r = await routes.restore.POST(json({ ids: [trashed._id] }, token));
    assert.equal(((await r.json()) as { entries: { mealSlotId: string }[] }).entries[0]!.mealSlotId, "jantar");

    // Refeição sem lançamentos sai sem destino.
    r = await put({ mealSlots: without.filter((s) => s.id !== "almoco") });
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal((await routes.meals.PUT(json({ mealSlots: without }, undefined, "PUT"))).status, 401);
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

  test("receita lançada: nome acompanha, valores deixam desatualizado, atualizar e salvar versão lançada", async () => {
    const { token } = await login("google-rec-status", "recstatus@example.com");
    type SEntry = Entry & {
      type: string;
      refId: string;
      recipeStatus?: string;
      snapshot: { name: string; per100g: { kcal: number }; recipe?: { description?: string; totalWeightG: number; ingredients: { refId: string; grams: number; name: string }[] } };
    };
    const ings = [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: 100 }];
    let r = await routes.recipes.POST(json({ name: "Feijoada", description: "Original", servings: 2, ingredients: ings }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    r = await routes.diary.POST(json({ date: "2026-12-21", mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams: 150 }, token));
    const entry = ((await r.json()) as { entry: SEntry }).entry;
    const day = async () => ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-21"))).json()) as { entries: SEntry[] }).entries;
    const patchRecipe = async (body: unknown) => {
      const res = await routes.recipe.PATCH(json(body, token, "PATCH"), idParams(recipe._id));
      assert.equal(res.status, 200, await res.clone().text());
    };

    assert.equal((await day())[0]!.recipeStatus, undefined);
    // Só nome e descritivo: acompanham e não deixam desatualizado.
    await patchRecipe({ name: "Feijoada leve", description: "Nova" });
    let [e] = await day();
    assert.equal(e!.snapshot.name, "Feijoada leve");
    assert.equal(e!.snapshot.recipe!.description, "Nova");
    assert.equal(e!.recipeStatus, undefined);
    // Valores mudaram: desatualizado, e os valores do lançamento não mudam.
    await patchRecipe({ ingredients: [{ type: "food", refId: "taco:3", grams: 300 }, { type: "food", refId: "taco:561", grams: 100 }] });
    [e] = await day();
    assert.equal(e!.recipeStatus, "outdated");
    close(e!.snapshot.per100g.kcal, entry.snapshot.per100g.kcal);
    // Editar a quantidade mantém o aviso.
    r = await routes.entry.PATCH(json({ grams: 200 }, token, "PATCH"), idParams(entry._id));
    assert.equal(((await r.json()) as { entry: SEntry }).entry.recipeStatus, "outdated");

    // Atualizar o lançamento: composição da receita atual, mesmos gramas.
    r = await routes.refreshRecipe.POST(json({}, token), idParams(entry._id));
    assert.equal(r.status, 200, await r.clone().text());
    [e] = await day();
    assert.equal(e!.recipeStatus, undefined);
    assert.equal(e!.grams, 200);
    assert.deepEqual(e!.snapshot.recipe!.ingredients.map((i) => i.grams), [300, 100]);

    // Receita usada como ingrediente mudou: a receita de fora também fica desatualizada.
    r = await routes.recipes.POST(json({ name: "Prato", servings: 1, ingredients: [{ type: "recipe", refId: recipe._id, grams: 200 }] }, token));
    const outer = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    await routes.diary.POST(json({ date: "2026-12-21", mealSlotId: "jantar", type: "recipe", refId: outer._id, grams: 200 }, token));
    await patchRecipe({ servings: 3 }); // não muda os valores por 100 g, mas muda o rendimento
    await patchRecipe({ cookedWeightG: 350 });
    const statuses = (await day()).map((x) => [x.refId === outer._id ? "prato" : "feijoada", x.recipeStatus]);
    assert.deepEqual(statuses, [["feijoada", "outdated"], ["prato", "outdated"]]);

    // Salvar versão lançada: receita nova com a composição do lançamento, lançamento ligado a ela.
    r = await routes.fromEntry.POST(json({ entryId: entry._id, name: "Feijoada (21/12)" }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const saved = (await r.json()) as { recipe: RecipeDoc & { description?: string }; entry: SEntry };
    assert.equal(saved.recipe.name, "Feijoada (21/12)");
    assert.equal(saved.recipe.description, "Nova");
    assert.equal(saved.recipe.servings, 2);
    assert.deepEqual(saved.recipe.ingredients.map((i) => i.grams), [300, 100]);
    assert.equal(saved.entry.refId, saved.recipe._id);
    close(saved.recipe.per100g.kcal, e!.snapshot.per100g.kcal);
    [e] = await day();
    assert.equal(e!.recipeStatus, undefined);

    // Alimento meu como ingrediente: texto acompanha (na composição e no alimento lançado), valores deixam desatualizado.
    r = await routes.foods.POST(json({ name: "Caldo caseiro", brand: "", referenceGrams: 100, per100g: { kcal: 20, carbsTotal: 2, fiber: 0, fat: 1, protein: 1 }, servings: [], defaultServing: null }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const caldo = ((await r.json()) as { food: FoodDoc }).food;
    r = await routes.recipes.POST(json({ name: "Sopa", servings: 1, ingredients: [{ type: "food", refId: caldo._id, grams: 300 }, { type: "recipe", refId: outer._id, grams: 100 }] }, token));
    const sopa = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    r = await routes.diary.POST(json({ date: "2026-12-22", mealSlotId: "jantar", type: "recipe", refId: sopa._id, grams: 200 }, token));
    const sopaEntry = ((await r.json()) as { entry: SEntry }).entry;
    await routes.diary.POST(json({ date: "2026-12-22", mealSlotId: "lanche", refId: caldo._id, grams: 100 }, token));
    const day22 = async () => ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-22"))).json()) as { entries: SEntry[] }).entries;
    const foodPatch = async (body: unknown) => {
      const res = await routes.food.PATCH(json(body, token, "PATCH"), idParams(caldo._id));
      assert.equal(res.status, 200, await res.clone().text());
    };
    await foodPatch({ name: "Caldo de legumes", brand: "Casa" });
    await patchRecipe({ name: "Feijoada da casa" }); // receita aninhada dentro do Prato, que está dentro da Sopa
    let d22 = await day22();
    let sopaNow = d22.find((x) => x._id === sopaEntry._id)!;
    assert.deepEqual(sopaNow.snapshot.recipe!.ingredients.map((i) => i.name), ["Caldo de legumes (Casa)", "Prato"]);
    assert.equal(sopaNow.recipeStatus, undefined);
    assert.equal(d22.find((x) => x.type === "food")!.snapshot.name, "Caldo de legumes (Casa)");
    r = await routes.recipe.PATCH(json({ name: "Prato do dia" }, token, "PATCH"), idParams(outer._id));
    assert.equal(r.status, 200);
    assert.deepEqual((await day22()).find((x) => x._id === sopaEntry._id)!.snapshot.recipe!.ingredients.map((i) => i.name), ["Caldo de legumes (Casa)", "Prato do dia"]);
    await foodPatch({ per100g: { kcal: 40, carbsTotal: 4, fiber: 0, fat: 2, protein: 2 } });
    d22 = await day22();
    sopaNow = d22.find((x) => x._id === sopaEntry._id)!;
    assert.equal(sopaNow.recipeStatus, "outdated");
    await routes.entry.DELETE(del(token), idParams(sopaEntry._id));
    assert.equal((await routes.recipe.DELETE(del(token), idParams(sopa._id))).status, 204);

    // Original excluída: "deleted" (o prato que usa a receita impede a exclusão, então exclui ele antes).
    const pratoEntry = (await day()).find((x) => x.refId === outer._id)!;
    assert.equal((await routes.recipe.DELETE(del(token), idParams(outer._id))).status, 204);
    assert.equal((await day()).find((x) => x._id === pratoEntry._id)!.recipeStatus, "deleted");
    assert.equal((await routes.fromEntry.POST(json({ entryId: "nao-existe", name: "X" }, token))).status, 404);
    assert.equal((await routes.refreshRecipe.POST(json({}, token), idParams(pratoEntry._id))).status, 404);
  });

  // ----- Entrega 7: registros corporais e fotos -----

  test("corpo: registrar, listar, editar, validar, excluir e desfazer", async () => {
    type Log = { _id: string; date: string; weightKg: number; exam: string; bodyFatPct?: number; visceralFat?: number; note?: string; photos: { id: string; pose: string }[] };
    const { token } = await login("google-corpo", "corpo@example.com");
    const other = await login("google-corpo-2", "corpo2@example.com");
    const list = async (t = token) => {
      const r = await routes.body.GET(get(t));
      assert.equal(r.status, 200);
      return ((await r.json()) as { logs: Log[] }).logs;
    };

    // Só o peso (o mais comum).
    let r = await routes.body.POST(json({ date: "2026-12-01", weightKg: 83.1 }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const simple = ((await r.json()) as { log: Log }).log;
    assert.equal(simple.exam, "weight");
    assert.deepEqual(simple.photos, []);

    // Bioimpedância com BF e gordura visceral (índice 1 a 59).
    r = await routes.body.POST(
      json({ date: "2026-12-10", weightKg: 82.4, exam: "bioimpedance", bodyFatPct: 18.2, visceralFat: 7, waterPct: 55.4, note: "  Em jejum  " }, token),
    );
    assert.equal(r.status, 201, await r.clone().text());
    const bio = ((await r.json()) as { log: Log }).log;
    assert.equal(bio.note, "Em jejum");
    assert.deepEqual((await list()).map((l) => l.date), ["2026-12-10", "2026-12-01"]);
    assert.deepEqual(await list(other.token), []);

    // Validação: um por dia, faixas, campos do exame, sem login.
    assert.equal((await routes.body.POST(json({ date: "2026-12-01", weightKg: 80 }, token))).status, 409);
    assert.equal((await routes.body.POST(json({ date: "2026-12-02", weightKg: 5 }, token))).status, 400);
    assert.equal((await routes.body.POST(json({ date: "2026-12-02", weightKg: 80, exam: "bioimpedance", visceralFat: 60 }, token))).status, 400);
    assert.equal((await routes.body.POST(json({ date: "2026-12-02", weightKg: 80, bodyFatPct: 20 }, token))).status, 400);
    assert.equal((await routes.body.POST(json({ date: "2026-12-02", weightKg: 80, exam: "dexa", visceralFat: 850 }, token))).status, 201);
    assert.equal((await routes.body.POST(json({ date: "2026-12-03", weightKg: 80 }))).status, 401);

    // Editar: troca para "Apenas peso" e os valores do exame saem.
    r = await routes.bodyLog.PUT(json({ date: "2026-12-10", weightKg: 82.2, exam: "weight" }, token, "PUT"), idParams(bio._id));
    assert.equal(r.status, 200, await r.clone().text());
    const edited = ((await r.json()) as { log: Log }).log;
    assert.equal(edited.weightKg, 82.2);
    assert.equal(edited.bodyFatPct, undefined);
    assert.equal(edited.note, undefined);
    assert.equal((await routes.bodyLog.PUT(json({ date: "2026-12-01", weightKg: 82 }, token, "PUT"), idParams(bio._id))).status, 409);
    assert.equal((await routes.bodyLog.PUT(json({ date: "2026-12-10", weightKg: 82 }, other.token, "PUT"), idParams(bio._id))).status, 404);
    assert.equal((await routes.bodyLog.GET(get(other.token), idParams(bio._id))).status, 404);

    // Excluir e desfazer (só o dono).
    assert.equal((await routes.bodyLog.DELETE(del(other.token), idParams(simple._id))).status, 404);
    assert.equal((await routes.bodyLog.DELETE(del(token), idParams(simple._id))).status, 204);
    assert.ok(!(await list()).some((l) => l._id === simple._id));
    assert.equal((await routes.bodyRestore.POST(json({ id: simple._id }, other.token))).status, 404);
    r = await routes.bodyRestore.POST(json({ id: simple._id }, token));
    assert.equal(r.status, 200, await r.clone().text());
    assert.ok((await list()).some((l) => l._id === simple._id));
    assert.equal((await routes.bodyRestore.POST(json({ id: simple._id }, token))).status, 404);
  });

  test("corpo: fotos privadas (envio, leitura só pelo dono, troca e exclusão)", async () => {
    const { token } = await login("google-fotos", "fotos@example.com");
    const other = await login("google-fotos-2", "fotos2@example.com");
    const jpeg = (fill: number, size = 2000) => {
      const b = new Uint8Array(new ArrayBuffer(size)).fill(fill);
      b.set([0xff, 0xd8, 0xff, 0xe0]);
      return b;
    };
    const upload = (bytes: Uint8Array<ArrayBuffer>, t: string | null = token, type = "image/jpeg") => {
      const form = new FormData();
      form.append("file", new Blob([bytes], { type }), "foto.jpg");
      return routes.bodyPhotos.POST(
        new Request("http://test/api", { method: "POST", headers: t ? { authorization: `Bearer ${t}` } : {}, body: form }),
      );
    };
    const sendPhoto = async (bytes: Uint8Array<ArrayBuffer>) => {
      const r = await upload(bytes);
      assert.equal(r.status, 201, await r.clone().text());
      return ((await r.json()) as { photo: { _id: string } }).photo._id;
    };
    const readPhoto = (id: string, t?: string) => routes.bodyPhoto.GET(get(t), idParams(id));

    // Só imagens, até 4 MB, com login.
    assert.equal((await upload(jpeg(1), null)).status, 401);
    assert.equal((await upload(new TextEncoder().encode("não é imagem"), token, "image/jpeg")).status, 415);
    assert.equal((await upload(jpeg(1, 4 * 1024 * 1024 + 10))).status, 413);
    const raw = new Request("http://test/api", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: "x" });
    assert.equal((await routes.bodyPhotos.POST(raw)).status, 400);

    const front = await sendPhoto(jpeg(7));
    const side = await sendPhoto(jpeg(8));
    let r = await readPhoto(front, token);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "image/jpeg");
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()), jpeg(7));
    assert.equal((await readPhoto(front, other.token)).status, 404);
    assert.equal((await readPhoto(front)).status, 401);

    // Foto de outro usuário não entra no registro.
    assert.equal((await routes.body.POST(json({ date: "2026-12-05", weightKg: 80, photos: [{ id: front, pose: "front" }] }, other.token))).status, 400);
    assert.equal((await routes.body.POST(json({ date: "2026-12-05", weightKg: 80, photos: [{ id: front, pose: "front" }, { id: side, pose: "front" }] }, token))).status, 400);

    r = await routes.body.POST(json({ date: "2026-12-05", weightKg: 80, photos: [{ id: front, pose: "front" }, { id: side, pose: "side" }] }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const log = ((await r.json()) as { log: { _id: string } }).log;
    // A mesma foto não vai para outro registro.
    assert.equal((await routes.body.POST(json({ date: "2026-12-06", weightKg: 80, photos: [{ id: front, pose: "front" }] }, token))).status, 400);

    // Editar tirando a foto de lado: ela é apagada.
    r = await routes.bodyLog.PUT(json({ date: "2026-12-05", weightKg: 80, photos: [{ id: front, pose: "front" }] }, token, "PUT"), idParams(log._id));
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal((await readPhoto(side, token)).status, 404);
    assert.equal((await readPhoto(front, token)).status, 200);

    // Excluir: dá para desfazer (a foto continua); passado o prazo, a foto some.
    const body = await import("./lib/body.ts");
    const database = await db.getDb();
    assert.equal((await routes.bodyLog.DELETE(del(token), idParams(log._id))).status, 204);
    assert.equal((await routes.bodyRestore.POST(json({ id: log._id }, token))).status, 200);
    assert.equal((await readPhoto(front, token)).status, 200);
    assert.equal((await routes.bodyLog.DELETE(del(token), idParams(log._id))).status, 204);
    const owner = (await db.collections(database).bodyPhotos.findOne({ _id: front }))!.ownerId;
    await body.purgeExpired(database, owner, Date.now() + body.RESTORE_WINDOW_MS + 1000);
    assert.equal((await readPhoto(front, token)).status, 404);
    assert.equal(await db.collections(database).bodyPhotos.countDocuments({ _id: front }), 0);
    assert.equal((await routes.bodyRestore.POST(json({ id: log._id }, token))).status, 404);

    // Foto enviada e nunca salva some depois de 1 dia.
    const orphan = await sendPhoto(jpeg(9));
    await body.purgeExpired(database, owner, Date.now() + body.ORPHAN_PHOTO_MS + 1000);
    assert.equal((await readPhoto(orphan, token)).status, 404);
  });
});
