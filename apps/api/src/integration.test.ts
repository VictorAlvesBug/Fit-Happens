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
import { textFingerprint } from "@fit-happens/shared";

const uri = process.env.MONGODB_URI_TEST;

describe("integração com MongoDB", { skip: uri ? false : "defina MONGODB_URI_TEST para rodar" }, () => {
  let googleToken: Awaited<ReturnType<typeof fakeGoogle>>;
  let routes: {
    login: typeof import("./app/api/auth/google/route.ts");
    me: typeof import("./app/api/me/route.ts");
    meHandle: typeof import("./app/api/me/handle/route.ts");
    meProfile: typeof import("./app/api/me/profile/route.ts");
    recipePublish: typeof import("./app/api/recipes/[id]/publish/route.ts");
    publicRecipe: typeof import("./app/api/recipes/public/[id]/route.ts");
    copyPublicRecipe: typeof import("./app/api/recipes/public/[id]/copy/route.ts");
    reportRecipe: typeof import("./app/api/recipes/public/[id]/report/route.ts");
    adminReports: typeof import("./app/api/admin/reports/route.ts");
    adminReportDecision: typeof import("./app/api/admin/reports/[id]/route.ts");
    userRecipes: typeof import("./app/api/users/[handle]/recipes/route.ts");
    adminCreators: typeof import("./app/api/admin/creators/route.ts");
    adminCreator: typeof import("./app/api/admin/creators/[handle]/route.ts");
    userProfile: typeof import("./app/api/users/[handle]/route.ts");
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
    contributors: typeof import("./app/api/progress/contributors/route.ts");
    fromEntry: typeof import("./app/api/recipes/from-entry/route.ts");
    refreshRecipe: typeof import("./app/api/diary/[id]/refresh-recipe/route.ts");
    relink: typeof import("./app/api/diary/[id]/relink/route.ts");
    explode: typeof import("./app/api/diary/[id]/explode/route.ts");
    refreshMany: typeof import("./app/api/diary/refresh-many/route.ts");
    draft: typeof import("./app/api/recipes/draft/route.ts");
    applyEntry: typeof import("./app/api/recipes/[id]/apply-entry/route.ts");
    usage: typeof import("./app/api/usage/route.ts");
    foodDraft: typeof import("./app/api/foods/draft/route.ts");
    foodApply: typeof import("./app/api/foods/[id]/apply-entry/route.ts");
    refreshFood: typeof import("./app/api/diary/[id]/refresh-food/route.ts");
    body: typeof import("./app/api/body/route.ts");
    bodyLog: typeof import("./app/api/body/[id]/route.ts");
    bodyRestore: typeof import("./app/api/body/restore/route.ts");
    bodyPhotos: typeof import("./app/api/body/photos/route.ts");
    bodyPhoto: typeof import("./app/api/body/photos/[id]/route.ts");
    feedback: typeof import("./app/api/feedback/route.ts");
    feedbackRead: typeof import("./app/api/feedback/read/route.ts");
    notices: typeof import("./app/api/notices/route.ts");
    noticesRead: typeof import("./app/api/notices/read/route.ts");
    inbox: typeof import("./app/api/inbox/route.ts");
    adminMenu: typeof import("./app/api/admin/route.ts");
    adminNotices: typeof import("./app/api/admin/notices/route.ts");
    adminNotice: typeof import("./app/api/admin/notices/[id]/route.ts");
    adminFeedback: typeof import("./app/api/admin/feedback/route.ts");
    adminFeedbackOne: typeof import("./app/api/admin/feedback/[id]/route.ts");
    adminHandle: typeof import("./app/api/admin/feedback/[id]/handle/route.ts");
    adminReply: typeof import("./app/api/admin/feedback/[id]/reply/route.ts");
    adminPhoto: typeof import("./app/api/admin/feedback/[id]/photo/[n]/route.ts");
    myPhoto: typeof import("./app/api/feedback/[id]/photo/[n]/route.ts");
    assistantKeys: typeof import("./app/api/assistant-keys/route.ts");
    assistantKey: typeof import("./app/api/assistant-keys/[id]/route.ts");
    mcp: typeof import("./app/api/mcp/route.ts");
    mcpKey: typeof import("./app/api/mcp/[key]/route.ts");
    adminStats: typeof import("./app/api/admin/stats/route.ts");
    dataImport: typeof import("./app/api/data/import/route.ts");
    dataExport: typeof import("./app/api/data/export/route.ts");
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
      meHandle: await import("./app/api/me/handle/route.ts"),
      meProfile: await import("./app/api/me/profile/route.ts"),
      recipePublish: await import("./app/api/recipes/[id]/publish/route.ts"),
      publicRecipe: await import("./app/api/recipes/public/[id]/route.ts"),
      copyPublicRecipe: await import("./app/api/recipes/public/[id]/copy/route.ts"),
      reportRecipe: await import("./app/api/recipes/public/[id]/report/route.ts"),
      adminReports: await import("./app/api/admin/reports/route.ts"),
      adminReportDecision: await import("./app/api/admin/reports/[id]/route.ts"),
      userRecipes: await import("./app/api/users/[handle]/recipes/route.ts"),
      adminCreators: await import("./app/api/admin/creators/route.ts"),
      adminCreator: await import("./app/api/admin/creators/[handle]/route.ts"),
      userProfile: await import("./app/api/users/[handle]/route.ts"),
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
      contributors: await import("./app/api/progress/contributors/route.ts"),
      fromEntry: await import("./app/api/recipes/from-entry/route.ts"),
      refreshRecipe: await import("./app/api/diary/[id]/refresh-recipe/route.ts"),
      relink: await import("./app/api/diary/[id]/relink/route.ts"),
      explode: await import("./app/api/diary/[id]/explode/route.ts"),
      refreshMany: await import("./app/api/diary/refresh-many/route.ts"),
      draft: await import("./app/api/recipes/draft/route.ts"),
      applyEntry: await import("./app/api/recipes/[id]/apply-entry/route.ts"),
      usage: await import("./app/api/usage/route.ts"),
      foodDraft: await import("./app/api/foods/draft/route.ts"),
      foodApply: await import("./app/api/foods/[id]/apply-entry/route.ts"),
      refreshFood: await import("./app/api/diary/[id]/refresh-food/route.ts"),
      body: await import("./app/api/body/route.ts"),
      bodyLog: await import("./app/api/body/[id]/route.ts"),
      bodyRestore: await import("./app/api/body/restore/route.ts"),
      bodyPhotos: await import("./app/api/body/photos/route.ts"),
      bodyPhoto: await import("./app/api/body/photos/[id]/route.ts"),
      feedback: await import("./app/api/feedback/route.ts"),
      feedbackRead: await import("./app/api/feedback/read/route.ts"),
      notices: await import("./app/api/notices/route.ts"),
      noticesRead: await import("./app/api/notices/read/route.ts"),
      inbox: await import("./app/api/inbox/route.ts"),
      adminMenu: await import("./app/api/admin/route.ts"),
      adminNotices: await import("./app/api/admin/notices/route.ts"),
      adminNotice: await import("./app/api/admin/notices/[id]/route.ts"),
      adminFeedback: await import("./app/api/admin/feedback/route.ts"),
      adminFeedbackOne: await import("./app/api/admin/feedback/[id]/route.ts"),
      adminHandle: await import("./app/api/admin/feedback/[id]/handle/route.ts"),
      adminReply: await import("./app/api/admin/feedback/[id]/reply/route.ts"),
      adminPhoto: await import("./app/api/admin/feedback/[id]/photo/[n]/route.ts"),
      myPhoto: await import("./app/api/feedback/[id]/photo/[n]/route.ts"),
      assistantKeys: await import("./app/api/assistant-keys/route.ts"),
      assistantKey: await import("./app/api/assistant-keys/[id]/route.ts"),
      mcp: await import("./app/api/mcp/route.ts"),
      mcpKey: await import("./app/api/mcp/[key]/route.ts"),
      adminStats: await import("./app/api/admin/stats/route.ts"),
      dataImport: await import("./app/api/data/import/route.ts"),
      dataExport: await import("./app/api/data/export/route.ts"),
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

  test("criadores: só a administração aprova e retira; e-mail nunca aparece", async () => {
    process.env.ADMIN_EMAILS = "adm-criadores@example.com";
    const adm = await login("google-creators-adm", "adm-criadores@example.com");
    const user = await login("google-creators-u", "cu@example.com");
    const handleOf = async (t: string) => ((await (await routes.me.GET(get(t))).json()) as { user: { handle: string } }).user.handle;
    const hu = await handleOf(user.token);
    const approve = (token: string, h: string) => routes.adminCreators.POST(json({ handle: h }, token));
    assert.equal((await approve(user.token, hu)).status, 403); // pessoa comum não se aprova
    assert.equal((await routes.adminCreators.GET(get(user.token))).status, 403);
    assert.equal((await approve(adm.token, "NaoExiste_99")).status, 404);
    assert.equal((await approve(adm.token, "ab")).status, 400);
    const ok = await approve(adm.token, hu);
    assert.equal(ok.status, 200);
    const list = (await (await routes.adminCreators.GET(get(adm.token))).json()) as { creators: Record<string, string>[] };
    assert.ok(list.creators.some((c) => c.handle === hu));
    for (const c of list.creators) assert.equal("email" in c, false);
    const since = list.creators.find((c) => c.handle === hu)!.since;
    await approve(adm.token, hu); // aprovar de novo não muda a data
    const again = (await (await routes.adminCreators.GET(get(adm.token))).json()) as { creators: Record<string, string>[] };
    assert.equal(again.creators.find((c) => c.handle === hu)!.since, since);
    const del = (token: string, h: string) => routes.adminCreator.DELETE(json({}, token, "DELETE"), { params: Promise.resolve({ handle: h }) });
    assert.equal((await del(user.token, hu)).status, 403);
    assert.equal((await del(adm.token, hu)).status, 200);
    const after = (await (await routes.adminCreators.GET(get(adm.token))).json()) as { creators: { handle: string }[] };
    assert.equal(after.creators.some((c) => c.handle === hu), false);
    const summary = (await (await routes.adminMenu.GET(get(adm.token))).json()) as { creators: number };
    assert.equal(typeof summary.creators, "number");
    delete process.env.ADMIN_EMAILS;
  });

  test("publicar receita: só criador aprovado, com perfil público ligado, só a própria", async () => {
    process.env.ADMIN_EMAILS = "adm-pub@example.com";
    const adm = await login("google-pub-adm", "adm-pub@example.com");
    const cr = await login("google-pub-cr", "cr@example.com");
    const other = await login("google-pub-ot", "ot@example.com");
    const handleOf = async (t: string) => ((await (await routes.me.GET(get(t))).json()) as { user: { handle: string } }).user.handle;
    const hc = await handleOf(cr.token);
    const foodRes = await routes.foods.POST(json({ name: "Banana publicar", brand: "", referenceGrams: 100, per100g: { kcal: 626.7, carbsTotal: 20, fiber: 8, fat: 53.3, protein: 26.7, saturatedFat: 10, sodiumMg: 650 }, servings: [{ name: "Unidade", grams: 100 }], defaultServing: "Unidade", quality: { category: "nozes" } }, cr.token));
    assert.equal(foodRes.status, 201, await foodRes.clone().text());
    const food = (await foodRes.json()) as { food: { _id: string } };
    const rec = (await (await routes.recipes.POST(json({ name: "Panqueca publicar", servings: 1, ingredients: [{ type: "food", refId: food.food._id, grams: 100 }] }, cr.token))).json()) as { recipe: { _id: string } };
    const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
    const pub = (token: string, id: string) => routes.recipePublish.POST(json({}, token), ctx(id));
    const unpub = (token: string, id: string) => routes.recipePublish.DELETE(json({}, token, "DELETE"), ctx(id));
    assert.equal((await pub(cr.token, rec.recipe._id)).status, 403); // ainda não é criador
    await routes.adminCreators.POST(json({ handle: hc }, adm.token));
    assert.equal((await pub(cr.token, rec.recipe._id)).status, 409); // perfil público desligado
    await routes.meProfile.PATCH(json({ public: true, displayName: "Criadora", links: [] }, cr.token, "PATCH"));
    assert.equal((await pub(other.token, rec.recipe._id)).status, 403); // outra pessoa, não criador
    const ok = (await (await pub(cr.token, rec.recipe._id)).json()) as { recipe: { publishedAt?: string } };
    assert.ok(ok.recipe.publishedAt);
    const again = (await (await pub(cr.token, rec.recipe._id)).json()) as { recipe: { publishedAt?: string } };
    assert.equal(again.recipe.publishedAt, ok.recipe.publishedAt); // não muda a data
    await routes.adminCreators.POST(json({ handle: await handleOf(other.token) }, adm.token));
    assert.equal((await pub(other.token, rec.recipe._id)).status, 409); // criador, mas sem perfil público (checado antes do dono)
    await routes.meProfile.PATCH(json({ public: true, displayName: "Outra", links: [] }, other.token, "PATCH"));
    assert.equal((await pub(other.token, rec.recipe._id)).status, 404); // receita é de outra pessoa
    assert.equal((await unpub(other.token, rec.recipe._id)).status, 404);
    await routes.adminCreator.DELETE(json({}, adm.token, "DELETE"), { params: Promise.resolve({ handle: hc }) });
    const off = (await (await unpub(cr.token, rec.recipe._id)).json()) as { recipe: { publishedAt?: string } };
    assert.equal(off.recipe.publishedAt, undefined); // quem perdeu a aprovação ainda consegue despublicar
    delete process.env.ADMIN_EMAILS;
  });

  test("receitas públicas: só logado, só publicadas, perfil desligado some, sem vazar itens privados", async () => {
    process.env.ADMIN_EMAILS = "adm-rp@example.com";
    const adm = await login("google-rp-adm", "adm-rp@example.com");
    const au = await login("google-rp-au", "rp-au@example.com");
    const vi = await login("google-rp-vi", "rp-vi@example.com");
    const handleOf = async (t: string) => ((await (await routes.me.GET(get(t))).json()) as { user: { handle: string } }).user.handle;
    const ha = await handleOf(au.token);
    const foodRes = await routes.foods.POST(json({ name: "Aveia privada", brand: "", referenceGrams: 100, per100g: { kcal: 380, carbsTotal: 60, fiber: 8, fat: 7, protein: 13, saturatedFat: 1, sodiumMg: 5 }, servings: [{ name: "Colher", grams: 15 }], defaultServing: "Colher", quality: { category: "cereais" } }, au.token));
    assert.equal(foodRes.status, 201, await foodRes.clone().text());
    const food = (await foodRes.json()) as { food: { _id: string } };
    const mk = async (name: string) => ((await (await routes.recipes.POST(json({ name, servings: 2, ingredients: [{ type: "food", refId: food.food._id, grams: 100 }] }, au.token))).json()) as { recipe: { _id: string } }).recipe._id;
    const [pub, priv] = [await mk("Mingau público"), await mk("Mingau rascunho")];
    const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
    const list = (token: string | undefined, h: string) => routes.userRecipes.GET(get(token), { params: Promise.resolve({ handle: h }) });
    const one = (token: string | undefined, id: string) => routes.publicRecipe.GET(get(token), ctx(id));
    await routes.adminCreators.POST(json({ handle: ha }, adm.token));
    await routes.meProfile.PATCH(json({ public: true, displayName: "Autora", links: [] }, au.token, "PATCH"));
    assert.equal((await routes.recipePublish.POST(json({}, au.token), ctx(pub))).status, 200);
    assert.equal((await list(undefined, ha)).status, 401);
    assert.equal((await one(undefined, pub)).status, 401);
    const l = (await (await list(vi.token, ha)).json()) as { recipes: { _id: string; name: string; perServing: { kcal: number } }[]; total: number; hasMore: boolean };
    assert.deepEqual(l.recipes.map((r) => r._id), [pub]); // só a publicada
    assert.equal(l.total, 1);
    assert.equal(l.hasMore, false);
    assert.equal(l.recipes[0]!.perServing.kcal, 190); // 380 kcal em 2 porções
    assert.equal((await one(vi.token, priv)).status, 404); // não publicada
    const got = (await (await one(vi.token, pub)).json()) as { recipe: Record<string, unknown> & { ingredients: Record<string, unknown>[] }; author: { handle: string; name: string }; mine: boolean };
    assert.equal(got.author.handle, ha);
    assert.equal(got.author.name, "Autora");
    assert.equal(got.mine, false);
    assert.equal(got.recipe.ingredients[0]!.name, "Aveia privada"); // nome e valores vêm calculados
    for (const k of ["refId", "origin"]) assert.equal(k in got.recipe.ingredients[0]!, false, k); // sem ids de itens privados
    for (const k of ["ownerId", "copiedFrom"]) assert.equal(k in got.recipe, false, k);
    // Copiar: a receita vira da pessoa, com ingredientes escondidos (não enchem Meus Alimentos) e independente da original.
    const copy = (token: string, id: string) => routes.copyPublicRecipe.POST(json({}, token), ctx(id));
    assert.equal((await copy(au.token, pub)).status, 400); // já é dela
    assert.equal((await copy(vi.token, priv)).status, 404); // não publicada
    const c1 = await copy(vi.token, pub);
    assert.equal(c1.status, 201, await c1.clone().text());
    const copied = ((await c1.json()) as { recipe: { _id: string; name: string; ownerId: string; copiedFrom?: string; ingredients: { refId: string; name: string; grams: number }[] } }).recipe;
    assert.equal(copied.name, "Mingau público");
    assert.equal(copied.copiedFrom, undefined); // sem vínculo com a original
    assert.equal(copied.ingredients[0]!.name, "Aveia privada");
    assert.equal(copied.ingredients[0]!.grams, 100);
    assert.notEqual(copied.ingredients[0]!.refId, food.food._id); // alimento próprio, não o do autor
    const mine = (await (await routes.foods.GET(get(vi.token))).json()) as { foods: { name: string }[] };
    assert.equal(mine.foods.length, 0); // ingrediente escondido: Meus Alimentos continua vazio
    const c2 = (await (await copy(vi.token, pub)).json()) as { recipe: { name: string; ingredients: { refId: string }[] } };
    assert.equal(c2.recipe.name, "Mingau público (cópia)"); // nome livre
    assert.equal(c2.recipe.ingredients[0]!.refId, copied.ingredients[0]!.refId); // reaproveitou o ingrediente da primeira cópia
    assert.equal((await routes.foods.POST(json({ name: "Aveia privada", brand: "", referenceGrams: 100, per100g: { kcal: 1, carbsTotal: 0, fiber: 0, fat: 0, protein: 0, saturatedFat: 0, sodiumMg: 0 }, servings: [{ name: "Colher", grams: 15 }], defaultServing: "Colher", quality: { category: "cereais" } }, vi.token))).status, 201); // o nome escondido não atrapalha
    // A cópia não muda quando o autor despublica ou apaga a original.
    await routes.recipePublish.DELETE(json({}, au.token, "DELETE"), ctx(pub));
    assert.equal((await routes.recipe.GET(get(vi.token), ctx(copied._id))).status, 200);
    await routes.recipePublish.POST(json({}, au.token), ctx(pub));
    await routes.meProfile.PATCH(json({ public: false, displayName: "Autora", links: [] }, au.token, "PATCH"));
    assert.equal((await copy(vi.token, pub)).status, 404); // perfil desligado
    assert.equal((await list(vi.token, ha)).status, 404); // perfil desligado
    assert.equal((await one(vi.token, pub)).status, 404);
    assert.equal((await list(au.token, ha)).status, 200); // o dono sempre vê
    assert.equal((await one(au.token, pub)).status, 200);
    delete process.env.ADMIN_EMAILS;
  });

  test("denúncias: 3 pessoas diferentes tiram a receita do ar e só a administração devolve", async () => {
    process.env.ADMIN_EMAILS = "adm-den@example.com";
    const adm = await login("google-den-adm", "adm-den@example.com");
    const au = await login("google-den-au", "den-au@example.com");
    const v1 = await login("google-den-1", "den-1@example.com");
    const v2 = await login("google-den-2", "den-2@example.com");
    const v3 = await login("google-den-3", "den-3@example.com");
    const handleOf = async (t: string) => ((await (await routes.me.GET(get(t))).json()) as { user: { handle: string } }).user.handle;
    const ha = await handleOf(au.token);
    const foodRes = await routes.foods.POST(json({ name: "Arroz den", brand: "", referenceGrams: 100, per100g: { kcal: 130, carbsTotal: 28, fiber: 0, fat: 0, protein: 2, saturatedFat: 0, sodiumMg: 1 }, servings: [{ name: "Colher", grams: 25 }], defaultServing: "Colher", quality: { category: "cereais" } }, au.token));
    const food = (await foodRes.json()) as { food: { _id: string } };
    const rec = ((await (await routes.recipes.POST(json({ name: "Arroz denunciado", servings: 1, ingredients: [{ type: "food", refId: food.food._id, grams: 100 }] }, au.token))).json()) as { recipe: { _id: string } }).recipe._id;
    const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
    const report = (t: string | undefined, id: string, body: object = { reason: "spam" }) => routes.reportRecipe.POST(json(body, t), ctx(id));
    const visible = async (t: string) => (await routes.publicRecipe.GET(get(t), ctx(rec))).status === 200;
    await routes.adminCreators.POST(json({ handle: ha }, adm.token));
    await routes.meProfile.PATCH(json({ public: true, displayName: "Autor", links: [] }, au.token, "PATCH"));
    assert.equal((await report(v1.token, rec)).status, 404); // ainda não publicada
    await routes.recipePublish.POST(json({}, au.token), ctx(rec));
    assert.equal((await report(undefined, rec)).status, 401);
    assert.equal((await report(au.token, rec)).status, 400); // não denuncia a própria
    assert.equal((await report(v1.token, rec, { reason: "inventado" })).status, 400);
    assert.equal((await report(v1.token, rec, { reason: "ofensivo", note: "texto feio" })).status, 201);
    assert.equal((await report(v1.token, rec)).status, 201); // repetir não conta de novo
    assert.equal(await visible(v3.token), true);
    assert.equal((await report(v2.token, rec)).status, 201);
    assert.equal(await visible(v3.token), true); // 2 pessoas: ainda no ar
    assert.equal((await report(v3.token, rec, { reason: "outro" })).status, 201);
    assert.equal(await visible(v3.token), false); // 3 pessoas: fora do ar
    const list = (await (await routes.userRecipes.GET(get(v1.token), { params: Promise.resolve({ handle: ha }) })).json()) as { recipes: unknown[] };
    assert.equal(list.recipes.length, 0);
    assert.equal((await routes.copyPublicRecipe.POST(json({}, v1.token), ctx(rec))).status, 404);
    // Administração
    assert.equal((await routes.adminReports.GET(get(v1.token))).status, 403);
    const adminList = (await (await routes.adminReports.GET(get(adm.token))).json()) as { recipes: { recipeId: string; reports: number; takenDownAt?: string; reasons: Record<string, number>; notes: string[]; author: { handle: string } }[] };
    const item = adminList.recipes.find((r) => r.recipeId === rec)!;
    assert.equal(item.reports, 3);
    assert.ok(item.takenDownAt);
    assert.equal(item.author.handle, ha);
    assert.equal(item.reasons.ofensivo, 1);
    assert.deepEqual(item.notes, ["texto feio"]);
    assert.equal(JSON.stringify(adminList).includes("@example.com"), false); // sem e-mail de ninguém
    const decide = (t: string, decision: string) => routes.adminReportDecision.POST(json({ decision }, t), ctx(rec));
    assert.equal((await decide(v1.token, "restore")).status, 403);
    assert.equal((await decide(adm.token, "restore")).status, 200);
    assert.equal(await visible(v3.token), true); // devolvida
    const after = (await (await routes.adminReports.GET(get(adm.token))).json()) as { recipes: { recipeId: string }[] };
    assert.equal(after.recipes.some((r) => r.recipeId === rec), false); // denúncias antigas não contam mais
    assert.equal((await report(v1.token, rec)).status, 201); // pode denunciar de novo depois da decisão
    assert.equal(await visible(v3.token), true); // 1 denúncia nova: no ar
    delete process.env.ADMIN_EMAILS;
  });

  test("perfil público: começa desligado, só https, só campos públicos, dono sempre vê", async () => {
    const a = await login("google-prof-a", "pa@example.com");
    const b = await login("google-prof-b", "pb@example.com");
    const handleOf = async (t: string) => ((await (await routes.me.GET(get(t))).json()) as { user: { handle: string } }).user.handle;
    const ha = await handleOf(a.token);
    const view = (token: string | null, h: string) => routes.userProfile.GET(get(token ?? undefined), { params: Promise.resolve({ handle: h }) });
    const save = (token: string, body: unknown) => routes.meProfile.PATCH(json(body, token, "PATCH"));
    assert.equal((await view(null, ha)).status, 401); // só logado
    assert.equal((await view(b.token, ha)).status, 404); // desligado por padrão
    assert.equal((await view(b.token, "NaoExiste")).status, 404);
    assert.equal((await save(a.token, { public: true, displayName: "Ana", links: [{ kind: "site", url: "http://x.com" }] })).status, 400); // http
    assert.equal((await save(a.token, { public: true, displayName: "Ana", links: [{ kind: "site", url: "javascript:alert(1)" }] })).status, 400);
    assert.equal((await save(a.token, { public: true, displayName: "Ana", links: Array(6).fill({ kind: "site", url: "x.com" }) })).status, 400); // mais de 5
    assert.equal((await save(a.token, { public: true, displayName: "Ana", bio: "x".repeat(161), links: [] })).status, 400);
    const ok = await save(a.token, { public: true, displayName: "Ana", bio: "Receitas simples", links: [{ kind: "instagram", url: "instagram.com/ana" }] });
    assert.equal(ok.status, 200);
    const seen = (await (await view(b.token, ha)).json()) as { preview: boolean; profile: Record<string, unknown> };
    assert.equal(seen.preview, false);
    assert.equal(seen.profile.name, "Ana");
    assert.equal(seen.profile.bio, "Receitas simples");
    assert.deepEqual(seen.profile.links, [{ kind: "instagram", url: "https://instagram.com/ana" }]);
    for (const k of ["email", "googleId", "settings", "_id"]) assert.equal(k in seen.profile, false, `não pode vazar ${k}`);
    assert.equal((await save(a.token, { public: false, displayName: "Ana", links: [] })).status, 200);
    assert.equal((await view(b.token, ha)).status, 404); // desligou
    const own = (await (await view(a.token, ha)).json()) as { preview: boolean };
    assert.equal(own.preview, true); // o dono vê a prévia mesmo desligado
  });

  test("nome de usuário: sugerido no login, único pelo texto exato, troca libera o antigo", async () => {
    const a = await login("google-handle-a", "ha@example.com");
    const meA = (await (await routes.me.GET(get(a.token))).json()) as { user: { handle?: string } };
    assert.match(meA.user.handle ?? "", /^Victor\d*$/);
    const b = await login("google-handle-b", "hb@example.com");
    const patch = (token: string, handle: string) => routes.meHandle.PATCH(json({ handle }, token, "PATCH"));
    assert.equal((await patch(a.token, "Victor_Alves")).status, 200);
    assert.equal((await patch(b.token, "Victor_Alves")).status, 409); // já é de outra pessoa
    assert.equal((await patch(b.token, "victor_alves")).status, 200); // texto diferente (minúsculas) é outro nome
    assert.equal((await patch(a.token, "ab")).status, 400); // curto demais
    assert.equal((await patch(a.token, "tem espaço")).status, 400);
    assert.equal((await patch(a.token, "Outro_Nome")).status, 200);
    assert.equal((await patch(b.token, "Victor_Alves")).status, 200); // o antigo ficou livre na hora
    // Verificação enquanto digita: válido/livre, em uso por outra pessoa, o meu próprio e inválido.
    const check = async (token: string | null, value: string) => {
      const res = await routes.meHandle.GET(get(token ?? undefined, `http://test/api?value=${encodeURIComponent(value)}`));
      return { status: res.status, body: (await res.json()) as { valid?: boolean; available?: boolean } };
    };
    assert.equal((await check(null, "Livre_123")).status, 401);
    assert.deepEqual((await check(a.token, "Livre_123")).body, { valid: true, available: true });
    assert.deepEqual((await check(a.token, "Victor_Alves")).body, { valid: true, available: false }); // é do b
    assert.deepEqual((await check(a.token, "Outro_Nome")).body, { valid: true, available: true }); // é o meu
    assert.deepEqual((await check(a.token, "ab")).body, { valid: false, available: false });
  });

  test("alimentos e receitas dividem uma lista de nomes por usuário; cópias ganham (cópia N)", async () => {
    const a = await login("google-names-a", "na@example.com");
    const b = await login("google-names-b", "nb@example.com");
    const food = (name: string, extra: object = {}) => ({
      name,
      brand: "",
      referenceGrams: 100,
      per100g: { kcal: 626.7, carbsTotal: 20, fiber: 8, fat: 53.3, protein: 26.7, saturatedFat: 10, sodiumMg: 650 },
      servings: [{ name: "Colher de sopa", grams: 15 }],
      defaultServing: "Colher de sopa",
      quality: { category: "nozes" },
      ...extra,
    });
    const post = async (token: string, body: object) => routes.foods.POST(json(body, token));
    const first = await post(a.token, food("Granola"));
    assert.equal(first.status, 201);
    assert.equal((await post(a.token, food("Granola"))).status, 409); // mesmo texto, mesmo usuário
    assert.equal((await post(a.token, food("granola"))).status, 201); // texto diferente
    assert.equal((await post(b.token, food("Granola"))).status, 201); // outra pessoa pode repetir
    // Uma receita não pode ter o nome de um alimento do mesmo usuário.
    const foodId = ((await first.json()) as { food: { _id: string } }).food._id;
    const recipeBody = (name: string) => ({ name, servings: 1, ingredients: [{ type: "food", refId: foodId, grams: 50 }] });
    assert.equal((await routes.recipes.POST(json(recipeBody("Granola"), a.token))).status, 409);
    assert.equal((await routes.recipes.POST(json(recipeBody("Granola caseira"), a.token))).status, 201);
    // Cópia: o nome se ajusta sozinho ao primeiro livre.
    const c1 = await post(a.token, food("Granola", { copiedFrom: foodId }));
    assert.equal(((await c1.json()) as { food: { name: string } }).food.name, "Granola (cópia)");
    const c2 = await post(a.token, food("Granola", { copiedFrom: foodId }));
    const c2Food = ((await c2.json()) as { food: { _id: string; name: string } }).food;
    assert.equal(c2Food.name, "Granola (cópia 2)");
    // Copiar a própria cópia (o formulário manda o nome "Granola (cópia)"): continua a fila, sem repetir.
    const c2Id = c2Food._id;
    const c3 = await post(a.token, food("Granola (cópia 2)", { copiedFrom: c2Id }));
    assert.equal(((await c3.json()) as { food: { name: string } }).food.name, "Granola (cópia 3)");
    const c4 = await post(a.token, food("Granola (cópia)", { copiedFrom: c2Id }));
    assert.equal(((await c4.json()) as { food: { name: string } }).food.name, "Granola (cópia 4)");
    // Receitas: a mesma fila, copiando a original e a cópia.
    const rOrig = await routes.recipes.POST(json(recipeBody("Granola caseira 2"), a.token));
    const rId = ((await rOrig.json()) as { recipe: { _id: string } }).recipe._id;
    const rc1 = await routes.recipes.POST(json({ ...recipeBody("Granola caseira 2"), copiedFrom: rId }, a.token));
    const rc1Body = (await rc1.json()) as { recipe: { _id: string; name: string } };
    assert.equal(rc1Body.recipe.name, "Granola caseira 2 (cópia)");
    const rc2 = await routes.recipes.POST(json({ ...recipeBody("Granola caseira 2 (cópia)"), copiedFrom: rc1Body.recipe._id }, a.token));
    assert.equal(((await rc2.json()) as { recipe: { name: string } }).recipe.name, "Granola caseira 2 (cópia 2)");
    // Renomear para um nome usado é recusado; para o próprio nome, não.
    const listed = (await (await routes.foods.GET(get(a.token))).json()) as { foods: { _id: string; name: string }[] };
    const other = listed.foods.find((f) => f.name === "granola")!;
    assert.equal((await routes.food.PATCH(json({ name: "Granola" }, a.token, "PATCH"), idParams(other._id))).status, 409);
    assert.equal((await routes.food.PATCH(json({ name: "granola" }, a.token, "PATCH"), idParams(other._id))).status, 200);

    // Alimento x alimento: nome e marca juntos (duas marcas do mesmo alimento podem coexistir).
    assert.equal((await post(a.token, food("Pasta", { brand: "Marca A" }))).status, 201);
    const pastaB = await post(a.token, food("Pasta", { brand: "Marca B" }));
    assert.equal(pastaB.status, 201);
    assert.equal((await post(a.token, food("Pasta", { brand: "Marca A" }))).status, 409);
    const pastaBId = ((await pastaB.json()) as { food: { _id: string } }).food._id;
    assert.equal((await routes.food.PATCH(json({ brand: "Marca A" }, a.token, "PATCH"), idParams(pastaBId))).status, 409);
    assert.equal((await routes.food.PATCH(json({ brand: "Marca C" }, a.token, "PATCH"), idParams(pastaBId))).status, 200);
    // Receita x alimento: só o nome conta, qualquer que seja a marca.
    assert.equal((await routes.recipes.POST(json(recipeBody("Pasta"), a.token))).status, 409);
    // Cópia de alimento com marca: mantém a marca e acha o primeiro nome livre.
    const pastaA = ((await (await routes.foods.GET(get(a.token))).json()) as { foods: { _id: string; name: string; brand?: string }[] }).foods.find(
      (f) => f.name === "Pasta" && f.brand === "Marca A",
    )!;
    const pc = await post(a.token, food("Pasta", { brand: "Marca A", copiedFrom: pastaA._id }));
    const pcFood = ((await pc.json()) as { food: { name: string; brand: string } }).food;
    assert.equal(pcFood.name, "Pasta (cópia)");
    assert.equal(pcFood.brand, "Marca A");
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

    // Favoritos: lista de ids; guarda e devolve; substituir pela lista nova.
    let fav = await routes.settings.PATCH(json({ favorites: ["taco:3", "abc"] }, token, "PATCH"));
    assert.equal(fav.status, 200, await fav.clone().text());
    assert.deepEqual(((await fav.json()) as { user: { settings: { favorites: string[] } } }).user.settings.favorites, ["taco:3", "abc"]);
    fav = await routes.settings.PATCH(json({ favorites: [] }, token, "PATCH"));
    assert.deepEqual(((await fav.json()) as { user: { settings: { favorites: string[] } } }).user.settings.favorites, []);
    assert.equal((await routes.settings.PATCH(json({ favorites: [""] }, token, "PATCH"))).status, 400);

    // Refeições favoritas: itens soltos com quantidade; guarda, devolve e valida.
    const favMeal = {
      id: "fm1",
      name: "Café reforçado",
      items: [
        { type: "food", refId: "taco:3", name: "Pão", grams: 50, serving: { name: "fatia", quantity: 2 }, kcal: 120 },
        { type: "recipe", refId: "r1", name: "Vitamina", grams: 300, serving: { name: "porção", quantity: 1 }, kcal: 210, ingredients: [{ type: "food", refId: "taco:3", grams: 120.5 }] },
      ],
    };
    let fm = await routes.settings.PATCH(json({ favoriteMeals: [favMeal] }, token, "PATCH"));
    assert.equal(fm.status, 200, await fm.clone().text());
    assert.deepEqual(((await fm.json()) as { user: { settings: { favoriteMeals: unknown[] } } }).user.settings.favoriteMeals, [favMeal]);
    // Refeições aplicáveis e macros por item (campos opcionais, aditivos).
    const favMeal2 = { ...favMeal, mealIds: ["cafe", "lanche"], items: favMeal.items.map((i) => ({ ...i, carbs: 12.5, fat: 1, protein: 3.2 })) };
    fm = await routes.settings.PATCH(json({ favoriteMeals: [favMeal2] }, token, "PATCH"));
    assert.equal(fm.status, 200, await fm.clone().text());
    assert.deepEqual(((await fm.json()) as { user: { settings: { favoriteMeals: unknown[] } } }).user.settings.favoriteMeals, [favMeal2]);
    assert.equal((await routes.settings.PATCH(json({ favoriteMeals: [{ ...favMeal2, mealIds: [""] }] }, token, "PATCH"))).status, 400);
    assert.equal((await routes.settings.PATCH(json({ favoriteMeals: [{ ...favMeal2, items: [{ ...favMeal2.items[0], carbs: -1 }] }] }, token, "PATCH"))).status, 400);
    await routes.settings.PATCH(json({ favoriteMeals: [favMeal] }, token, "PATCH"));
    assert.equal((await routes.settings.PATCH(json({ favoriteMeals: [{ ...favMeal, items: [] }] }, token, "PATCH"))).status, 400);
    assert.equal((await routes.settings.PATCH(json({ favoriteMeals: [favMeal, favMeal] }, token, "PATCH"))).status, 400);
    fm = await routes.settings.PATCH(json({ favoriteMeals: [] }, token, "PATCH"));
    assert.deepEqual(((await fm.json()) as { user: { settings: { favoriteMeals: unknown[] } } }).user.settings.favoriteMeals, []);

    assert.equal((await routes.settings.PATCH(json({ theme: "roxo" }, token, "PATCH"))).status, 400);
    assert.equal((await routes.settings.PATCH(json({ macroView: "portion" }, token, "PATCH"))).status, 200);
    assert.equal((await routes.settings.PATCH(json({ macroView: "metade" }, token, "PATCH"))).status, 400);
    // Refeições e Progresso têm a própria visão, independente do resumo do Diário.
    assert.equal((await routes.settings.PATCH(json({ mealMacroView: "remaining", progressMacroView: "portion" }, token, "PATCH"))).status, 200);
    assert.equal((await routes.settings.PATCH(json({ mealMacroView: "metade" }, token, "PATCH"))).status, 400);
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

  test("recentes da busca seguem a refeição que está sendo preenchida", async () => {
    const { token } = await login("google-recentes-refeicao", "recentes-refeicao@example.com");
    const add = async (mealSlotId: string, refId: string) => {
      const r = await routes.diary.POST(json({ date: "2026-12-10", mealSlotId, refId, grams: 100 }, token));
      assert.equal(r.status, 201, await r.clone().text());
    };
    await add("almoco", "taco:561");
    await add("cafe", "taco:3");
    const recents = async (qs: string) => {
      const res = await routes.search.GET(get(token, `http://test/api/foods/search${qs}`));
      assert.equal(res.status, 200, await res.clone().text());
      return ((await res.json()) as { foods: { _id: string }[] }).foods.map((f) => f._id);
    };
    assert.deepEqual(await recents(""), ["taco:3", "taco:561"]); // gerais: o mais recente primeiro
    assert.deepEqual(await recents("?meal=almoco"), ["taco:561", "taco:3"]); // do almoço primeiro, o resto completa
    assert.deepEqual(await recents("?meal=cafe"), ["taco:3", "taco:561"]);
    assert.deepEqual(await recents("?meal=jantar"), ["taco:3", "taco:561"]); // sem histórico: recentes gerais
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

    // Reordenar: soltar antes de um item, e no fim da refeição.
    const order = async () => (await day("2026-12-11")).entries.filter((e) => e.mealSlotId === "jantar").map((e) => e._id);
    assert.deepEqual(await order(), [a._id, b._id]);
    r = await batch({ action: "move", ids: [c._id], date: "2026-12-11", mealSlotId: "jantar", beforeId: a._id });
    assert.equal(r.status, 200, await r.clone().text());
    assert.deepEqual(await order(), [c._id, a._id, b._id]);
    await batch({ action: "move", ids: [c._id], date: "2026-12-11", mealSlotId: "jantar", beforeId: b._id });
    assert.deepEqual(await order(), [a._id, c._id, b._id]);
    await batch({ action: "move", ids: [a._id], date: "2026-12-11", mealSlotId: "jantar", beforeId: null });
    assert.deepEqual(await order(), [c._id, b._id, a._id]);
    // Volta o c para onde estava (o resto do teste espera isso).
    await batch({ action: "move", ids: [c._id], date: "2026-12-10", mealSlotId: "almoco" });
    assert.deepEqual((await day("2026-12-10")).entries.map((e) => e._id), [c._id]);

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
    // Paginação opcional (limit/cursor): sem limit vem tudo, sem nextCursor; com limit vem a página e o cursor.
    {
      const all = (await (await routes.foods.GET(get(token, "http://test/api/foods"))).json()) as { foods: FoodDoc[]; nextCursor?: unknown };
      assert.equal("nextCursor" in all, false);
      const page = (await (await routes.foods.GET(get(token, "http://test/api/foods?limit=1"))).json()) as { foods: FoodDoc[]; nextCursor: string | null };
      assert.equal(page.foods.length, 1);
      assert.equal(page.nextCursor, all.foods.length > 1 ? "1" : null);
      assert.equal((await routes.foods.GET(get(token, "http://test/api/foods?limit=0"))).status, 400);
    }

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
    // Também acha receitas que têm o termo num ingrediente (o prato leva a receita "Arroz com feijão").
    assert.deepEqual(found.map((x) => x._id), [base._id, prato._id]);
    r = await routes.recipes.GET(get(token, `http://test/api/recipes?q=${encodeURIComponent("completo")}`));
    assert.deepEqual(((await r.json()) as { recipes: RecipeDoc[] }).recipes.map((x) => x._id), [prato._id]);
    // "Receitas que usam este item": ingrediente direto, de alimento ou de receita.
    r = await routes.recipes.GET(get(token, `http://test/api/recipes?uses=${encodeURIComponent(base._id)}`));
    assert.deepEqual(((await r.json()) as { recipes: RecipeDoc[] }).recipes.map((x) => x._id), [prato._id]);
    r = await routes.recipes.GET(get(token, "http://test/api/recipes?uses=taco:561"));
    assert.deepEqual(((await r.json()) as { recipes: RecipeDoc[] }).recipes.map((x) => x._id), [base._id]);
    r = await routes.recipes.GET(get(token, "http://test/api/recipes?uses=taco:3"));
    assert.deepEqual(((await r.json()) as { recipes: RecipeDoc[] }).recipes.map((x) => x._id), [base._id, prato._id]);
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
    assert.deepEqual(seg!.partial, ["sugars", "addedSugars", "transFat"]);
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

  test("explodir receita lançada: um lançamento por ingrediente, proporcional ao prato, e desfazer", async () => {
    const { token } = await login("google-explode", "explode@example.com");
    type XEntry = Entry & { type: string; refId: string; mealSlotId: string; date: string };
    const ings = [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: 100 }];
    let r = await routes.recipes.POST(json({ name: "Prato explodido", servings: 2, cookedWeightG: 240, ingredients: ings }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    r = await routes.diary.POST(json({ date: "2026-12-22", mealSlotId: "jantar", type: "recipe", refId: recipe._id, grams: 120 }, token));
    const entry = ((await r.json()) as { entry: XEntry }).entry;
    const day = async () => ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-22"))).json()) as { entries: XEntry[] }).entries;

    // Metade do peso pronto (120 de 240 g): metade de cada ingrediente cru.
    r = await routes.explode.POST(json({}, token), idParams(entry._id));
    assert.equal(r.status, 200, await r.clone().text());
    const out = (await r.json()) as { created: (XEntry & { grams: number })[]; removed: XEntry };
    assert.deepEqual(out.created.map((e) => [e.refId, e.grams, e.type, e.mealSlotId]), [["taco:3", 100, "food", "jantar"], ["taco:561", 50, "food", "jantar"]]);
    assert.equal(out.removed._id, entry._id);
    assert.deepEqual((await day()).map((e) => e.refId), ["taco:3", "taco:561"]);

    // Desfazer: apaga os criados e restaura a receita.
    await routes.batch.POST(json({ action: "delete", ids: out.created.map((e) => e._id) }, token));
    await routes.restore.POST(json({ ids: [entry._id] }, token));
    assert.deepEqual((await day()).map((e) => e._id), [entry._id]);

    // Alimento solto não explode; adição rápida também não.
    r = await routes.diary.POST(json({ date: "2026-12-22", mealSlotId: "jantar", type: "food", refId: "taco:3", grams: 50 }, token));
    const food = ((await r.json()) as { entry: XEntry }).entry;
    assert.equal((await routes.explode.POST(json({}, token), idParams(food._id))).status, 400);
    assert.equal((await routes.explode.POST(json({}, token), idParams("nao-existe"))).status, 404);
  });

  test("mover traz os mesmos campos calculados da leitura do dia (origem, desatualizado, Personalizado)", async () => {
    const { token } = await login("google-move-computed", "movecomputed@example.com");
    type CEntry = Entry & { recipeStatus?: string; foodStatus?: string; origin?: { source: string } };
    const ings = [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: 100 }];
    let r = await routes.recipes.POST(json({ name: "Prato mover", servings: 2, ingredients: ings }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    r = await routes.diary.POST(json({ date: "2026-12-25", mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams: 150, ingredients: [{ type: "food", refId: "taco:3", grams: 50 }, { type: "food", refId: "taco:561", grams: 100 }] }, token));
    const custom = ((await r.json()) as { entry: CEntry }).entry;
    r = await routes.diary.POST(json({ date: "2026-12-25", mealSlotId: "almoco", type: "food", refId: "taco:3", grams: 50 }, token));
    const food = ((await r.json()) as { entry: CEntry }).entry;
    r = await routes.batch.POST(json({ action: "move", ids: [custom._id, food._id], date: "2026-12-25", mealSlotId: "jantar" }, token));
    assert.equal(r.status, 200, await r.clone().text());
    const moved = ((await r.json()) as { entries: CEntry[] }).entries;
    const read = ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-25"))).json()) as { entries: CEntry[] }).entries;
    for (const m of moved) {
      const d = read.find((x) => x._id === m._id)!;
      assert.equal(m.recipeStatus, d.recipeStatus);
      assert.equal(m.foodStatus, d.foodStatus);
      assert.deepEqual(m.origin, d.origin);
    }
    assert.equal(moved.find((m) => m._id === custom._id)!.recipeStatus, "custom");
    assert.equal(moved.find((m) => m._id === food._id)!.origin?.source, "taco");
  });

  test("receita ajustada ao lançar já nasce Personalizada; alimento com valores novos continua desatualizado", async () => {
    const { token } = await login("google-custom-launch", "customlaunch@example.com");
    type CEntry = Entry & { recipeStatus?: string; recipeChanged?: boolean; foodStatus?: string };
    const ings = [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: 100 }];
    let r = await routes.recipes.POST(json({ name: "Prato ajuste ao lançar", servings: 2, ingredients: ings }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    // Lançado do jeito da receita: sem etiqueta.
    r = await routes.diary.POST(json({ date: "2026-12-24", mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams: 150 }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const plain = ((await r.json()) as { entry: CEntry }).entry;
    // Lançado com ingredientes ajustados: Personalizado desde o início.
    r = await routes.diary.POST(json({ date: "2026-12-24", mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams: 150, ingredients: [{ type: "food", refId: "taco:3", grams: 50 }, { type: "food", refId: "taco:561", grams: 100 }] }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const adjusted = ((await r.json()) as { entry: CEntry }).entry;
    assert.equal(adjusted.recipeStatus, "custom"); // a resposta de lançar já traz a etiqueta (a tela do lançamento usa o mesmo status)
    const dayOf = async () => ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-24"))).json()) as { entries: CEntry[] }).entries;
    let rows = await dayOf();
    assert.equal(rows.find((x) => x._id === plain._id)!.recipeStatus, undefined);
    let a = rows.find((x) => x._id === adjusted._id)!;
    assert.equal(a.recipeStatus, "custom");
    assert.equal(a.recipeChanged, undefined);
    // A receita salva muda: o lançamento simples vira Personalizado (e "mudou"); o ajustado também.
    r = await routes.recipe.PATCH(json({ ingredients: [{ type: "food", refId: "taco:3", grams: 300 }, { type: "food", refId: "taco:561", grams: 100 }] }, token, "PATCH"), idParams(recipe._id));
    assert.equal(r.status, 200, await r.clone().text());
    rows = await dayOf();
    const p = rows.find((x) => x._id === plain._id)!;
    assert.equal(p.recipeStatus, "custom");
    assert.equal(p.recipeChanged, true);
    a = rows.find((x) => x._id === adjusted._id)!;
    assert.equal(a.recipeStatus, "custom");
  });

  test("voltar à composição da receita religa o lançamento (sem personalizado nem desatualizado)", async () => {
    const { token } = await login("google-relink-plate", "relinkplate@example.com");
    type PEntry = Entry & { recipeStatus?: string; grams: number; snapshot: { recipe?: { customized?: boolean; ingredients: { refId: string; grams: number }[] } } };
    const ings = [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: 100 }];
    let r = await routes.recipes.POST(json({ name: "Prato religa", servings: 2, ingredients: ings }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    r = await routes.diary.POST(json({ date: "2026-12-23", mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams: 150 }, token));
    const entry = ((await r.json()) as { entry: PEntry }).entry;
    const patch = async (plate: { type: string; refId: string; grams: number }[]) => {
      const res = await routes.entry.PATCH(json({ ingredients: plate }, token, "PATCH"), idParams(entry._id));
      assert.equal(res.status, 200, await res.clone().text());
      return ((await res.json()) as { entry: PEntry }).entry;
    };
    // Prato diferente: personalizado.
    let e = await patch([{ type: "food", refId: "taco:3", grams: 50 }, { type: "food", refId: "taco:561", grams: 100 }]);
    assert.equal(e.snapshot.recipe!.customized, true);
    assert.equal(e.recipeStatus, "custom"); // ajustado depois do lançamento: Personalizado, sem a receita ter mudado
    // Volta às proporções da receita (qualquer escala): religa.
    e = await patch([{ type: "food", refId: "taco:3", grams: 100 }, { type: "food", refId: "taco:561", grams: 50 }]);
    assert.equal(e.snapshot.recipe!.customized, undefined);
    assert.equal(e.recipeStatus, undefined);
    close(e.grams, 150);
    assert.deepEqual(e.snapshot.recipe!.ingredients.map((i) => i.grams), [200, 100]); // composição da receita, na escala dela
  });

  test("receita ajustada que fica com a mesma composição por 100 g deixa de ser Personalizada", async () => {
    const { token } = await login("google-custom-same", "customsame@example.com");
    type CEntry = Entry & { recipeStatus?: string };
    const ings = [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: 100 }];
    let r = await routes.recipes.POST(json({ name: "Prato mesma composição", servings: 2, ingredients: ings }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    // Ajustado ao lançar, mas na mesma proporção da receita: não há diferença de composição.
    r = await routes.diary.POST(json({ date: "2026-12-25", mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams: 150, ingredients: [{ type: "food", refId: "taco:3", grams: 100 }, { type: "food", refId: "taco:561", grams: 50 }] }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const entry = ((await r.json()) as { entry: CEntry }).entry;
    const rows = ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-25"))).json()) as { entries: CEntry[] }).entries;
    assert.equal(rows.find((x) => x._id === entry._id)!.recipeStatus, undefined);
    // "Onde foi usado": o mesmo lançamento também não vem como Personalizado (nem como ajustado).
    const used = (await (await routes.usage.GET(get(token, `http://test/api/usage?type=recipe&id=${recipe._id}&from=2026-12-31&dir=past&limit=10`))).json()) as { rows: { _id: string; status?: string; customized?: boolean }[] };
    const row = used.rows.find((x) => x._id === entry._id)!;
    assert.equal(row.status, undefined);
    assert.equal(row.customized, undefined);
  });

  test("voltar digitando pesos com uma casa decimal religa o lançamento (pesos pequenos)", async () => {
    const { token } = await login("google-relink-small", "relinksmall@example.com");
    type PEntry = Entry & { recipeStatus?: string; snapshot: { recipe?: { customized?: boolean } } };
    // 3,0 g e 4,4 g: um arredondamento de 0,1 g já passa de 1% do peso.
    const ings = [{ type: "food", refId: "taco:3", grams: 4.4 }, { type: "food", refId: "taco:561", grams: 3 }];
    let r = await routes.recipes.POST(json({ name: "Prato pequeno", servings: 1, ingredients: ings }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    r = await routes.diary.POST(json({ date: "2026-12-26", mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams: 7.4 }, token));
    const entry = ((await r.json()) as { entry: PEntry }).entry;
    const patch = async (plate: { type: string; refId: string; grams: number }[]) => {
      const res = await routes.entry.PATCH(json({ ingredients: plate }, token, "PATCH"), idParams(entry._id));
      assert.equal(res.status, 200, await res.clone().text());
      return ((await res.json()) as { entry: PEntry }).entry;
    };
    let e = await patch([{ type: "food", refId: "taco:3", grams: 4.4 }, { type: "food", refId: "taco:561", grams: 3.3 }]);
    assert.equal(e.recipeStatus, "custom");
    e = await patch([{ type: "food", refId: "taco:3", grams: 4.5 }, { type: "food", refId: "taco:561", grams: 3 }]);
    assert.equal(e.snapshot.recipe!.customized, undefined);
    assert.equal(e.recipeStatus, undefined);
  });

  test("a etiqueta Personalizado compara cada lançamento com a receita de agora (troca de lado quando a receita muda)", async () => {
    const { token } = await login("google-custom-side", "customside@example.com");
    type CEntry = Entry & { recipeStatus?: string };
    const withKiwi = (g: number) => [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: g }];
    let r = await routes.recipes.POST(json({ name: "Prato lado a lado", servings: 1, ingredients: withKiwi(60) }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    const launch = async (extra: object) => {
      const res = await routes.diary.POST(json({ date: "2026-12-27", mealSlotId: "lanche", type: "recipe", refId: recipe._id, grams: 260, ...extra }, token));
      assert.equal(res.status, 201, await res.clone().text());
      return ((await res.json()) as { entry: CEntry }).entry;
    };
    const a = await launch({}); // do jeito da receita (60)
    const b = await launch({ ingredients: withKiwi(80) }); // ajustado para 80 só neste lançamento
    const status = async () => {
      const rows = ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-27"))).json()) as { entries: CEntry[] }).entries;
      return [rows.find((x) => x._id === a._id)!.recipeStatus, rows.find((x) => x._id === b._id)!.recipeStatus];
    };
    const setKiwi = async (g: number) => {
      const res = await routes.recipe.PATCH(json({ ingredients: withKiwi(g) }, token, "PATCH"), idParams(recipe._id));
      assert.equal(res.status, 200, await res.clone().text());
    };
    assert.deepEqual(await status(), [undefined, "custom"]);
    await setKiwi(80); // a receita passa a 80: o de 60 difere, o de 80 não
    assert.deepEqual(await status(), ["custom", undefined]);
    await setKiwi(60); // volta a 60: troca de lado de novo
    assert.deepEqual(await status(), [undefined, "custom"]);
  });

  test("prato ajustado: a receita editada até ficar igual ao lançamento tira o Personalizado e o rótulo de ajustado", async () => {
    const { token } = await login("google-custom-equal", "customequal@example.com");
    type CEntry = Entry & { recipeStatus?: string };
    const ings = (g: number) => [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: g }];
    let r = await routes.recipes.POST(json({ name: "Prato igualar", servings: 1, ingredients: ings(60) }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    r = await routes.diary.POST(json({ date: "2026-12-28", mealSlotId: "lanche", type: "recipe", refId: recipe._id, grams: 260, ingredients: ings(80) }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const entry = ((await r.json()) as { entry: CEntry }).entry;
    const look = async () => {
      const rows = ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-28"))).json()) as { entries: CEntry[] }).entries;
      const used = (await (await routes.usage.GET(get(token, `http://test/api/usage?type=recipe&id=${recipe._id}&from=2026-12-31&dir=past&limit=10`))).json()) as { rows: { _id: string; status?: string; customized?: boolean }[] };
      const u = used.rows.find((x) => x._id === entry._id)!;
      return { status: rows.find((x) => x._id === entry._id)!.recipeStatus, usage: [u.status, u.customized] };
    };
    const setKiwi = async (g: number) => {
      const res = await routes.recipe.PATCH(json({ ingredients: ings(g) }, token, "PATCH"), idParams(recipe._id));
      assert.equal(res.status, 200, await res.clone().text());
    };
    assert.deepEqual(await look(), { status: "custom", usage: ["custom", true] });
    await setKiwi(80); // a receita chega ao que o lançamento tem: some a tarja e o rótulo "ajustada"
    assert.deepEqual(await look(), { status: undefined, usage: [undefined, undefined] });
    await setKiwi(90); // volta a divergir (agora por outro caminho)
    assert.deepEqual(await look(), { status: "custom", usage: ["custom", true] });
  });

  test("alimento editado de volta aos valores do lançamento deixa de ficar desatualizado", async () => {
    const { token } = await login("google-food-equal", "foodequal@example.com");
    type FEntry = Entry & { foodStatus?: string };
    const vals = (kcal: number) => ({ kcal, carbsTotal: 5, fiber: null, fat: 2, protein: 5 });
    let r = await routes.foods.POST(json({ name: "Iogurte igualar", per100g: vals(60), servings: [{ name: "Pote", grams: 170 }], defaultServing: "Pote" }, token));
    const food = ((await r.json()) as { food: FoodDoc }).food;
    r = await routes.diary.POST(json({ date: "2026-12-29", mealSlotId: "cafe", type: "food", refId: food._id, grams: 170 }, token));
    const entry = ((await r.json()) as { entry: FEntry }).entry;
    const status = async () =>
      ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-29"))).json()) as { entries: FEntry[] }).entries.find((x) => x._id === entry._id)!.foodStatus;
    const setKcal = async (kcal: number) => {
      const res = await routes.food.PATCH(json({ per100g: vals(kcal) }, token, "PATCH"), idParams(food._id));
      assert.equal(res.status, 200, await res.clone().text());
    };
    await setKcal(90);
    assert.equal(await status(), "outdated");
    await setKcal(60);
    assert.equal(await status(), undefined);
  });

  test("última porção usada vale também como ingrediente de receita", async () => {
    const { token } = await login("google-last-used", "lastused@example.com");
    type Found = { foods: { _id: string }[]; lastUsed?: Record<string, { grams: number; serving?: { name: string; quantity: number } }> };
    const search = async (q: string) => (await (await routes.search.GET(get(token, `http://test/api/foods/search?q=${encodeURIComponent(q)}`))).json()) as Found;
    assert.equal((await search("arroz tipo 1")).lastUsed?.["taco:3"], undefined); // nunca usado
    // Como ingrediente de uma receita.
    let r = await routes.recipes.POST(json({ name: "Receita última porção", servings: 1, ingredients: [{ type: "food", refId: "taco:3", grams: 123 }] }, token));
    assert.equal(r.status, 201, await r.clone().text());
    assert.equal((await search("arroz tipo 1")).lastUsed?.["taco:3"]?.grams, 123);
    // Lançado depois no Diário: vale o mais recente.
    await new Promise((ok) => setTimeout(ok, 5));
    r = await routes.diary.POST(json({ date: "2026-12-24", mealSlotId: "almoco", type: "food", refId: "taco:3", grams: 77 }, token));
    assert.equal(r.status, 201, await r.clone().text());
    assert.equal((await search("arroz tipo 1")).lastUsed?.["taco:3"]?.grams, 77);
  });

  test("quem mais contribuiu: soma por alimento e abre as receitas lançadas em ingredientes", async () => {
    const { token } = await login("google-contrib", "contrib@example.com");
    type Contrib = { nutrient: string; total: number; items: { name: string; value: number; share: number }[] };
    const get2 = async (qs: string) => routes.contributors.GET(get(token, `http://test/api/progress/contributors?${qs}`));
    const day = "2026-12-25";
    await routes.diary.POST(json({ date: day, mealSlotId: "almoco", type: "food", refId: "taco:3", grams: 200 }, token));
    let r = await get2(`from=${day}&to=${day}&nutrient=protein`);
    assert.equal(r.status, 200, await r.clone().text());
    let out = (await r.json()) as Contrib;
    assert.equal(out.items.length, 1);
    close(out.items[0]!.share, 1);
    close(out.total, out.items[0]!.value);
    // Receita lançada: aparecem os ingredientes (não a receita), cada um pela parte do prato.
    r = await routes.recipes.POST(json({ name: "Prato contribuintes", servings: 1, ingredients: [{ type: "food", refId: "taco:3", grams: 100 }, { type: "food", refId: "taco:561", grams: 100 }] }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    await routes.diary.POST(json({ date: day, mealSlotId: "jantar", type: "recipe", refId: recipe._id, grams: 200 }, token));
    out = (await (await get2(`from=${day}&to=${day}&nutrient=protein`)).json()) as Contrib;
    assert.ok(!out.items.some((i) => i.name === "Prato contribuintes"), "a receita não deve aparecer, só os ingredientes");
    assert.equal(out.items.length, 2);
    assert.ok(out.items[0]!.value >= out.items[1]!.value);
    close(out.items.reduce((t, i) => t + i.share, 0), 1);
    // Validação e login.
    assert.equal((await get2(`from=${day}&to=${day}&nutrient=vitaminaX`)).status, 400);
    assert.equal((await get2(`from=${day}&to=2026-12-01&nutrient=protein`)).status, 400);
    assert.equal((await routes.contributors.GET(get(undefined, `http://test/api/progress/contributors?from=${day}&to=${day}&nutrient=protein`))).status, 401);
  });

  test("atualizar lançamento de 1 porção: continua sendo 1 porção da receita nova (200, 85 e 10 g, não 210, 89 e 11 g)", async () => {
    const { token } = await login("google-rec-porcao", "recporcao@example.com");
    type PEntry2 = Entry & { snapshot: { recipe?: { servingGrams: number; ingredients: { grams: number }[] } } };
    const ings = (kiwi: number) => [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: kiwi }, { type: "food", refId: "taco:3", grams: 10 }];
    let r = await routes.recipes.POST(json({ name: "Receita de uma porção", servings: 1, ingredients: ings(100) }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    // Lançada como 1 porção (310 g).
    r = await routes.diary.POST(json({ date: "2026-12-26", mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams: 310, serving: { name: "porção", quantity: 1 } }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const portion = ((await r.json()) as { entry: PEntry2 }).entry;
    // Também um lançamento por gramas (sem porção): mantém os gramas.
    r = await routes.diary.POST(json({ date: "2026-12-26", mealSlotId: "jantar", type: "recipe", refId: recipe._id, grams: 150 }, token));
    const byGrams = ((await r.json()) as { entry: PEntry2 }).entry;
    r = await routes.recipe.PATCH(json({ ingredients: ings(85) }, token, "PATCH"), idParams(recipe._id));
    assert.equal(r.status, 200, await r.clone().text());
    const day = async () => ((await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-26"))).json()) as { entries: PEntry2[] }).entries;
    r = await routes.refreshMany.POST(json({ ids: [portion._id, byGrams._id] }, token));
    assert.equal(((await r.json()) as { updated: number }).updated, 2);
    const entries = await day();
    const p = entries.find((x) => x._id === portion._id)!;
    const g = entries.find((x) => x._id === byGrams._id)!;
    // 1 porção da receita nova: o prato é a receita (a soma dos ingredientes), não 310 g de uma receita de 295 g.
    close(p.grams, p.snapshot.recipe!.servingGrams);
    close(p.grams, 295);
    assert.deepEqual(p.snapshot.recipe!.ingredients.map((i) => i.grams), [200, 85, 10]);
    assert.equal(g.grams, 150);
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
    // Só o rendimento e a ordem dos ingredientes mudam: a composição por 100 g é a mesma, continua sem aviso.
    await patchRecipe({ servings: 3 });
    await patchRecipe({ ingredients: [...ings].reverse() });
    [e] = await day();
    assert.equal(e!.recipeStatus, undefined);
    await patchRecipe({ servings: 2, ingredients: ings });
    // Os alimentos lançados e os ingredientes trazem origem e marca (a linha "origem · marca" das listas).
    r = await routes.diary.POST(json({ date: "2026-12-21", mealSlotId: "almoco", type: "food", refId: "taco:3", grams: 100 }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const foodEntry = ((await r.json()) as { entry: { _id: string } }).entry;
    const foodRow = (await day()).find((x) => x._id === foodEntry._id) as unknown as { origin?: { source?: string; ownerId?: string | null } };
    assert.equal(foodRow.origin?.source, "taco");
    assert.equal(foodRow.origin?.ownerId ?? null, null);
    assert.equal((await routes.entry.DELETE(del(token), idParams(foodEntry._id))).status, 204);
    // Valores mudaram: desatualizado, e os valores do lançamento não mudam.
    await patchRecipe({ ingredients: [{ type: "food", refId: "taco:3", grams: 300 }, { type: "food", refId: "taco:561", grams: 100 }] });
    [e] = await day();
    assert.equal(e!.recipeStatus, "custom");
    close(e!.snapshot.per100g.kcal, entry.snapshot.per100g.kcal);
    // Editar a quantidade mantém o aviso.
    r = await routes.entry.PATCH(json({ grams: 200 }, token, "PATCH"), idParams(entry._id));
    assert.equal(((await r.json()) as { entry: SEntry }).entry.recipeStatus, "custom");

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
    assert.deepEqual(statuses, [["feijoada", "custom"], ["prato", "custom"]]);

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
    assert.equal(sopaNow.recipeStatus, "custom");
    await routes.entry.DELETE(del(token), idParams(sopaEntry._id));
    assert.equal((await routes.recipe.DELETE(del(token), idParams(sopa._id))).status, 204);

    // Original excluída: "deleted" (o prato que usa a receita impede a exclusão, então exclui ele antes).
    const pratoEntry = (await day()).find((x) => x.refId === outer._id)!;
    assert.equal((await routes.recipe.DELETE(del(token), idParams(outer._id))).status, 204);
    assert.equal((await day()).find((x) => x._id === pratoEntry._id)!.recipeStatus, "deleted");
    assert.equal((await routes.fromEntry.POST(json({ entryId: "nao-existe", name: "X" }, token))).status, 404);
    assert.equal((await routes.refreshRecipe.POST(json({}, token), idParams(pratoEntry._id))).status, 404);
  });

  test("lançamento × receita: rascunho, nova receita religa, atualizar a receita, outros lançamentos e onde foi usado", async () => {
    const { token } = await login("google-rec-diverge", "recdiverge@example.com");
    type SEntry = Entry & { type: string; refId: string; recipeStatus?: string; snapshot: { name: string; recipe?: { customized?: boolean; ingredients: { refId: string; grams: number }[] } } };
    const ings = [{ type: "food", refId: "taco:3", grams: 200 }, { type: "food", refId: "taco:561", grams: 100 }];
    let r = await routes.recipes.POST(json({ name: "Almoço padrão", servings: 2, ingredients: ings }, token));
    const recipe = ((await r.json()) as { recipe: RecipeDoc }).recipe;
    const launch = async (date: string, grams = 150) => {
      const res = await routes.diary.POST(json({ date, mealSlotId: "almoco", type: "recipe", refId: recipe._id, grams }, token));
      return ((await res.json()) as { entry: SEntry }).entry;
    };
    const e1 = await launch("2026-12-21");
    const e2 = await launch("2026-12-22");
    const e3 = await launch("2026-12-23");
    const entryOf = async (id: string, date: string) =>
      ((await (await routes.diary.GET(get(token, `http://test/api/diary?date=${date}`))).json()) as { entries: SEntry[] }).entries.find((x) => x._id === id)!;

    // Rascunho a partir do lançamento: nada é gravado e o nome leva a data do lançamento.
    r = await routes.draft.GET(get(token, `http://test/api/recipes/draft?entryId=${e1._id}`));
    assert.equal(r.status, 200, await r.clone().text());
    let draft = (await r.json()) as { draft: { name: string; servings: number; ingredients: { grams: number }[] }; existing: { _id: string } | null };
    assert.equal(draft.draft.name, "[21/12/2026] Almoço padrão");
    assert.deepEqual(draft.draft.ingredients.map((i) => i.grams), [200, 100]);
    // Receita idêntica já existe (a própria original): oferece usar a existente.
    assert.equal(draft.existing?._id, recipe._id);
    assert.equal(((await (await routes.recipes.GET(get(token, "http://test/api/recipes"))).json()) as { recipes: unknown[] }).recipes.length, 1);

    // Personaliza o lançamento 1 (troca o feijão por mais arroz): diverge e deixa de ter receita idêntica.
    r = await routes.entry.PATCH(json({ ingredients: [{ type: "food", refId: "taco:3", grams: 120 }, { type: "food", refId: "taco:561", grams: 30 }] }, token, "PATCH"), idParams(e1._id));
    assert.equal(r.status, 200, await r.clone().text());
    draft = (await (await routes.draft.GET(get(token, `http://test/api/recipes/draft?entryId=${e1._id}`))).json()) as typeof draft;
    assert.equal(draft.existing, null);

    // Criar nova receita a partir do lançamento (com linkEntryId): lançamento religado, receita original intacta.
    r = await routes.recipes.POST(json({ name: draft.draft.name, servings: draft.draft.servings, ingredients: draft.draft.ingredients.map((i, k) => ({ ...ings[k], grams: i.grams })), linkEntryId: e1._id }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const created = (await r.json()) as { recipe: RecipeDoc; entry: SEntry };
    assert.equal(created.entry.refId, created.recipe._id);
    assert.equal((await entryOf(e1._id, "2026-12-21")).refId, created.recipe._id);
    assert.equal((await entryOf(e1._id, "2026-12-21")).recipeStatus, undefined);
    assert.equal(created.recipe.name, "[21/12/2026] Almoço padrão");

    // Usar a existente: religa o lançamento 2 a outra receita sua.
    r = await routes.relink.POST(json({ recipeId: created.recipe._id }, token), idParams(e2._id));
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal(((await r.json()) as { entry: SEntry }).entry.refId, created.recipe._id);
    r = await routes.relink.POST(json({ recipeId: recipe._id }, token), idParams(e2._id)); // volta
    assert.equal(r.status, 200);
    assert.equal((await routes.relink.POST(json({ recipeId: "nao-existe" }, token), idParams(e2._id))).status, 404);

    // Atualizar a receita com o lançamento personalizado 3.
    r = await routes.entry.PATCH(json({ ingredients: [{ type: "food", refId: "taco:3", grams: 80 }, { type: "food", refId: "taco:561", grams: 80 }] }, token, "PATCH"), idParams(e3._id));
    assert.equal(r.status, 200, await r.clone().text());
    r = await routes.applyEntry.POST(json({ entryId: e3._id }, token), idParams(recipe._id));
    assert.equal(r.status, 200, await r.clone().text());
    const applied = (await r.json()) as { recipe: RecipeDoc; entry: SEntry };
    assert.equal(applied.recipe.servings, 2);
    assert.ok(applied.recipe.ingredients[0]!.grams < 200 && applied.recipe.ingredients[0]!.grams > 0);
    assert.equal(applied.entry.recipeStatus, undefined);
    assert.equal((await routes.applyEntry.POST(json({ entryId: e3._id }, token), idParams(created.recipe._id))).status, 400);

    // Outros lançamentos da receita ficam desatualizados e dá para atualizá-los de uma vez.
    const usage = async (qs: string) =>
      (await (await routes.usage.GET(get(token, `http://test/api/usage?${qs}`))).json()) as { rows: { _id: string; date: string; status?: string; viaRecipe?: string }[]; more: boolean };
    let out = await usage(`type=recipe&id=${recipe._id}&from=2026-12-31&dir=past&onlyOutdated=1`);
    assert.deepEqual(out.rows.map((x) => x._id), [e2._id]);
    r = await routes.refreshMany.POST(json({ ids: [e2._id, "nao-existe"] }, token));
    assert.equal(((await r.json()) as { updated: number }).updated, 1);
    out = await usage(`type=recipe&id=${recipe._id}&from=2026-12-31&dir=past&onlyOutdated=1`);
    assert.equal(out.rows.length, 0);

    // Onde foi usado: do mais próximo para trás, depois para a frente; alimento aparece dentro da receita lançada.
    // (O lançamento do dia 21 foi religado à receita nova, então a original tem só os dias 22 e 23.)
    out = await usage(`type=recipe&id=${recipe._id}&from=2026-12-23&dir=past&limit=1`);
    assert.deepEqual(out.rows.map((x) => x.date), ["2026-12-23"]);
    assert.equal(out.more, true);
    out = await usage(`type=recipe&id=${recipe._id}&from=2026-12-22&dir=future`);
    assert.deepEqual(out.rows.map((x) => x.date), ["2026-12-23"]);
    out = await usage("type=food&id=taco:3&from=2026-12-31&dir=past");
    assert.ok(out.rows.length >= 3);
    assert.ok(out.rows.every((x) => x.viaRecipe));
    assert.equal((await routes.usage.GET(get(token, "http://test/api/usage?type=food&id=x&from=ontem"))).status, 400);
    assert.equal((await routes.usage.GET(get(undefined, "http://test/api/usage?type=food&id=x&from=2026-12-01"))).status, 401);
  });

  test("lançamento × alimento próprio: desatualiza, atualizar, aplicar valores, criar novo e onde foi usado", async () => {
    const { token } = await login("google-food-diverge", "fooddiverge@example.com");
    type FEntry = Entry & { type: string; refId: string; foodStatus?: string; snapshot: { name: string; per100g: { kcal: number } } };
    const base = { name: "Iogurte e2e", per100g: { kcal: 60, carbsTotal: 5, fiber: null, fat: 2, protein: 5 }, servings: [{ name: "Pote", grams: 170 }], defaultServing: "Pote" };
    let r = await routes.foods.POST(json(base, token));
    const food = ((await r.json()) as { food: FoodDoc }).food;
    const launch = async (date: string) => {
      const res = await routes.diary.POST(json({ date, mealSlotId: "cafe", type: "food", refId: food._id, grams: 170 }, token));
      return ((await res.json()) as { entry: FEntry }).entry;
    };
    const e1 = await launch("2026-12-21");
    const e2 = await launch("2026-12-22");
    const entryOf = async (id: string, date: string) =>
      ((await (await routes.diary.GET(get(token, `http://test/api/diary?date=${date}`))).json()) as { entries: FEntry[] }).entries.find((x) => x._id === id)!;

    // Só o texto muda: o lançamento acompanha o nome e não fica desatualizado.
    r = await routes.food.PATCH(json({ name: "Iogurte grego e2e" }, token, "PATCH"), idParams(food._id));
    assert.equal(r.status, 200, await r.clone().text());
    let cur = await entryOf(e1._id, "2026-12-21");
    assert.equal(cur.snapshot.name, "Iogurte grego e2e");
    assert.equal(cur.foodStatus, undefined);

    // Valores mudam: os dois lançamentos ficam desatualizados, sem mudar sozinhos.
    r = await routes.food.PATCH(json({ per100g: { kcal: 90, carbsTotal: 6, fiber: null, fat: 4, protein: 6 } }, token, "PATCH"), idParams(food._id));
    assert.equal(r.status, 200, await r.clone().text());
    cur = await entryOf(e1._id, "2026-12-21");
    assert.equal(cur.foodStatus, "outdated");
    assert.equal(cur.snapshot.per100g.kcal, 60);

    // Atualizar o lançamento com o alimento atual.
    r = await routes.refreshFood.POST(json({}, token), idParams(e1._id));
    assert.equal(r.status, 200, await r.clone().text());
    cur = await entryOf(e1._id, "2026-12-21");
    assert.equal(cur.foodStatus, undefined);
    assert.equal(cur.snapshot.per100g.kcal, 90);

    // Rascunho de alimento novo a partir do lançamento 2 (valores antigos): prefixo com a data; nada é gravado.
    r = await routes.foodDraft.GET(get(token, `http://test/api/foods/draft?entryId=${e2._id}`));
    assert.equal(r.status, 200, await r.clone().text());
    const draft = (await r.json()) as { draft: { name: string; per100g: { kcal: number }; servings: { name: string }[] }; existing: unknown };
    assert.equal(draft.draft.name, "[22/12/2026] Iogurte grego e2e");
    assert.equal(draft.draft.per100g.kcal, 60);
    assert.deepEqual(draft.draft.servings.map((x) => x.name), ["Pote"]);
    assert.equal(draft.existing, null);
    assert.equal(((await (await routes.foods.GET(get(token, "http://test/api/foods"))).json()) as { foods: unknown[] }).foods.length, 1);

    // Criar o alimento novo (com linkEntryId): o lançamento 2 passa a apontar para ele.
    r = await routes.foods.POST(json({ ...base, name: draft.draft.name, per100g: { kcal: 60, carbsTotal: 5, fiber: null, fat: 2, protein: 5 }, linkEntryId: e2._id }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const created = (await r.json()) as { food: FoodDoc; entry: FEntry };
    assert.equal(created.entry.refId, created.food._id);
    cur = await entryOf(e2._id, "2026-12-22");
    assert.equal(cur.refId, created.food._id);
    assert.equal(cur.foodStatus, undefined);
    assert.equal(cur.snapshot.name, "[22/12/2026] Iogurte grego e2e");
    // O alimento novo é o próprio alvo do lançamento: não há outro idêntico para oferecer.
    r = await routes.foodDraft.GET(get(token, `http://test/api/foods/draft?entryId=${e2._id}`));
    assert.equal(((await r.json()) as { existing: { _id: string } | null }).existing?._id, undefined);
    // Religar o lançamento 2 ao alimento original.
    r = await routes.relink.POST(json({ foodId: food._id }, token), idParams(e2._id));
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal(((await r.json()) as { entry: FEntry }).entry.refId, food._id);
    assert.equal((await routes.relink.POST(json({ foodId: "nao-existe" }, token), idParams(e2._id))).status, 404);

    // Atualizar o alimento com os valores do lançamento: aplica os valores antigos do lançamento 2? (já religado e atual)
    r = await routes.refreshFood.POST(json({}, token), idParams(e2._id));
    assert.equal(r.status, 200);
    // Lançamento com valores diferentes: edita o alimento de novo e aplica o lançamento 1 (90 kcal) de volta.
    r = await routes.food.PATCH(json({ per100g: { kcal: 120, carbsTotal: 7, fiber: null, fat: 5, protein: 7 } }, token, "PATCH"), idParams(food._id));
    assert.equal(r.status, 200);
    r = await routes.foodApply.POST(json({ entryId: e1._id }, token), idParams(food._id));
    assert.equal(r.status, 200, await r.clone().text());
    assert.equal(((await r.json()) as { food: FoodDoc }).food.per100g.kcal, 90);
    cur = await entryOf(e1._id, "2026-12-21");
    assert.equal(cur.foodStatus, undefined);
    assert.equal((await routes.foodApply.POST(json({ entryId: e1._id }, token), idParams(created.food._id))).status, 400);

    // Onde foi usado (alimento direto) sinaliza desatualizados; atualizar vários de uma vez.
    r = await routes.food.PATCH(json({ per100g: { kcal: 100, carbsTotal: 7, fiber: null, fat: 5, protein: 7 } }, token, "PATCH"), idParams(food._id));
    assert.equal(r.status, 200);
    const usage = async (qs: string) =>
      (await (await routes.usage.GET(get(token, `http://test/api/usage?${qs}`))).json()) as { rows: { _id: string; status?: string }[] };
    let out = await usage(`type=food&id=${food._id}&from=2026-12-31&dir=past&onlyOutdated=1`);
    assert.deepEqual(out.rows.map((x) => x._id).sort(), [e1._id, e2._id].sort());
    r = await routes.refreshMany.POST(json({ ids: [e1._id, e2._id] }, token));
    assert.equal(((await r.json()) as { updated: number }).updated, 2);
    out = await usage(`type=food&id=${food._id}&from=2026-12-31&dir=past&onlyOutdated=1`);
    assert.equal(out.rows.length, 0);
    out = await usage(`type=food&id=${food._id}&from=2026-12-31&dir=past`);
    assert.equal(out.rows.length, 2);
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

  test("corpo: medidas personalizadas (criar medida, registrar em qualquer exame, validar)", async () => {
    type Log = { _id: string; weightKg: number; exam: string; custom?: Record<string, number> };
    const { token } = await login("google-medidas", "medidas@example.com");
    const other = await login("google-medidas-2", "medidas2@example.com");
    const patch = (body: unknown, t = token) => routes.settings.PATCH(json(body, t, "PATCH"));

    // Medidas: nome e unidade; sem repetir id nem nome.
    assert.equal((await patch({ bodyMetrics: [{ id: "abd", label: "Abdômen", unit: "cm" }, { id: "abd", label: "Outro", unit: "" }] })).status, 400);
    assert.equal((await patch({ bodyMetrics: [{ id: "abd", label: "Abdômen", unit: "cm" }, { id: "x", label: "abdômen", unit: "" }] })).status, 400);
    assert.equal((await patch({ bodyMetrics: [{ id: "a b", label: "Ruim", unit: "" }] })).status, 400);
    let r = await patch({ bodyMetrics: [{ id: "abd", label: "Abdômen", unit: "cm" }, { id: "coxa", label: "Coxa", unit: "cm" }] });
    assert.equal(r.status, 200, await r.clone().text());

    // Vale em qualquer exame, inclusive "Apenas peso".
    r = await routes.body.POST(json({ date: "2026-12-01", weightKg: 80, custom: { abd: 84.5 } }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const log = ((await r.json()) as { log: Log }).log;
    assert.deepEqual(log.custom, { abd: 84.5 });
    r = await routes.body.POST(json({ date: "2026-12-08", weightKg: 79.5, exam: "bioimpedance", bodyFatPct: 20, custom: { abd: 83, coxa: 55 } }, token));
    assert.equal(r.status, 201, await r.clone().text());

    // Medida que a pessoa não tem, ou valor fora da faixa: 400.
    assert.equal((await routes.body.POST(json({ date: "2026-12-02", weightKg: 80, custom: { fantasma: 1 } }, token))).status, 400);
    assert.equal((await routes.body.POST(json({ date: "2026-12-02", weightKg: 80, custom: { abd: -3 } }, token))).status, 400);
    // A medida de uma pessoa não vale para outra.
    assert.equal((await routes.body.POST(json({ date: "2026-12-02", weightKg: 80, custom: { abd: 80 } }, other.token))).status, 400);

    // Editar mantém e troca os valores; sem custom, saem.
    r = await routes.bodyLog.PUT(json({ date: "2026-12-01", weightKg: 80, custom: { abd: 83.9 } }, token, "PUT"), idParams(log._id));
    assert.equal(r.status, 200, await r.clone().text());
    assert.deepEqual(((await r.json()) as { log: Log }).log.custom, { abd: 83.9 });
    r = await routes.bodyLog.PUT(json({ date: "2026-12-01", weightKg: 80 }, token, "PUT"), idParams(log._id));
    assert.equal(((await r.json()) as { log: Log }).log.custom, undefined);
  });

  test("sem conexão: criar com id do aparelho e reenviar não duplica", async () => {
    const { token } = await login("google-offline", "offline@example.com");
    const other = await login("google-offline-2", "offline2@example.com");
    const entryId = "11111111-1111-4111-8111-111111111111";
    const foodId = "22222222-2222-4222-8222-222222222222";
    const recipeId = "33333333-3333-4333-8333-333333333333";

    // Lançamento: o id do aparelho vira o id do registro; reenviar devolve o mesmo, sem segundo lançamento.
    const body = { clientId: entryId, date: "2026-12-12", mealSlotId: "almoco", refId: "taco:3", grams: 100 };
    let r = await routes.diary.POST(json(body, token));
    assert.equal(r.status, 201, await r.clone().text());
    assert.equal(((await r.json()) as { entry: { _id: string } }).entry._id, entryId);
    r = await routes.diary.POST(json(body, token));
    assert.equal(r.status, 201);
    assert.equal(((await r.json()) as { entry: { _id: string } }).entry._id, entryId);
    r = await routes.diary.GET(get(token, "http://test/api/diary?date=2026-12-12"));
    assert.equal(((await r.json()) as { entries: unknown[] }).entries.length, 1);
    // O id de outra pessoa não pode ser usado.
    assert.equal((await routes.diary.POST(json({ ...body, clientId: entryId }, other.token))).status, 409);
    // Id que não é uuid: 400.
    assert.equal((await routes.diary.POST(json({ ...body, clientId: "abc" }, token))).status, 400);

    // Alimento próprio.
    const food = { clientId: foodId, name: "Pão offline", per100g: { kcal: 250, carbsTotal: 50, fiber: 2, fat: 3, protein: 8 }, servings: [] };
    r = await routes.foods.POST(json(food, token));
    assert.equal(r.status, 201, await r.clone().text());
    assert.equal(((await r.json()) as { food: { _id: string } }).food._id, foodId);
    r = await routes.foods.POST(json(food, token));
    assert.equal(((await r.json()) as { food: { _id: string } }).food._id, foodId);
    r = await routes.foods.GET(get(token));
    assert.equal(((await r.json()) as { foods: { name: string }[] }).foods.filter((f) => f.name === "Pão offline").length, 1);

    // Receita.
    const recipe = { clientId: recipeId, name: "Receita offline", servings: 1, ingredients: [{ type: "food", refId: foodId, grams: 100 }] };
    r = await routes.recipes.POST(json(recipe, token));
    assert.equal(r.status, 201, await r.clone().text());
    assert.equal(((await r.json()) as { recipe: { _id: string } }).recipe._id, recipeId);
    r = await routes.recipes.POST(json(recipe, token));
    assert.equal(((await r.json()) as { recipe: { _id: string } }).recipe._id, recipeId);
    r = await routes.recipes.GET(get(token));
    assert.equal(((await r.json()) as { recipes: { name: string }[] }).recipes.filter((x) => x.name === "Receita offline").length, 1);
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

    // Poses personalizadas: precisam existir nos ajustes da pessoa.
    const biceps = await sendPhoto(jpeg(31));
    assert.equal((await routes.body.POST(json({ date: "2026-11-06", weightKg: 80, photos: [{ id: biceps, pose: "biceps" }] }, token))).status, 400);
    const patchPoses = (poses: unknown) => routes.settings.PATCH(json({ bodyPoses: poses }, token, "PATCH"));
    assert.equal((await patchPoses([{ id: "front", label: "Outra" }])).status, 400);
    assert.equal((await patchPoses([{ id: "biceps", label: "frente" }])).status, 400);
    assert.equal((await patchPoses([{ id: "biceps", label: "Bíceps" }, { id: "b2", label: "bíceps" }])).status, 400);
    assert.equal((await patchPoses([{ id: "biceps", label: "Bíceps" }])).status, 200);
    r = await routes.body.POST(json({ date: "2026-11-06", weightKg: 80, photos: [{ id: biceps, pose: "biceps" }] }, token));
    assert.equal(r.status, 201, await r.clone().text());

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

  // ----- Entrega 9: importar/exportar CSV e excluir conta -----

  type ImportPreviewBody = {
    counts: { ok: number; warning: number; error: number };
    rows: { line: number; status: string; label: string; messages: string[] }[];
    decisions: { id: string; title: string; options: { value: string; label: string }[]; default: string; lines: number[] }[];
    ignoredColumns: string[];
    summary: string;
    importable: number;
    errorCsv: string | null;
  };
  type ImportBody = {
    preview: ImportPreviewBody;
    result?: { imported: number; summary: string; created: Record<string, number> };
    error?: string;
  };
  const runImport = async (token: string, body: object) => {
    const res = await routes.dataImport.POST(json(body, token));
    return { status: res.status, body: (await res.json()) as ImportBody };
  };
  const rowAt = (p: ImportPreviewBody, line: number) => {
    const row = p.rows.find((r) => r.line === line);
    assert.ok(row, `linha ${line} não está na prévia`);
    return row;
  };

  test("importar alimentos: prévia com avisos e erros, BOM, colunas extras e confirmação", async () => {
    const { token, user } = await login("google-csv", "csv@example.com");
    const foods = db.collections(await db.getDb()).foods;
    const csv =
      "﻿nome;marca;codigo_barras;kcal;carb;gord;prot;fibra;acucar;gord_sat;sodio_mg;porcoes;potassio_mg;coluna_estranha\r\n" +
      "Pão de queijo;;;330;38;16;7,5;1,2;0,8;6;450;unidade=25|porção=100;120;x\r\n" +
      "\r\n" +
      '"Iogurte; natural";Marca X;7891234567895;61;4.7;3,2;3,5;;;;;pote=170;;\r\n' +
      "Errado;;;abc;1;1;1;;;;;;;\r\n" +
      "Sem kcal;;;;1;1;1;;;;;;;\r\n" +
      "Calorias estranhas;;;900;10;1;1;;;;;;;\r\n" +
      "Porção ruim;;;100;10;1;1;;;;;pote;;\r\n";

    const dry = await runImport(token, { kind: "foods", csv, dryRun: true });
    assert.equal(dry.status, 200, JSON.stringify(dry.body));
    const p = dry.body.preview;
    assert.deepEqual(p.counts, { ok: 2, warning: 1, error: 3 });
    assert.deepEqual(p.ignoredColumns, ["coluna_estranha"]);
    assert.equal(p.importable, 3);
    assert.match(p.summary, /3 alimentos seus/);
    // A linha 3 (em branco) conta na numeração.
    assert.match(rowAt(p, 5).messages.join(" "), /Valor inválido em kcal/);
    assert.match(rowAt(p, 6).messages.join(" "), /Sem kcal/);
    assert.equal(rowAt(p, 7).status, "warning");
    assert.match(rowAt(p, 7).messages.join(" "), /calorias não batem/);
    assert.match(rowAt(p, 8).messages.join(" "), /Porção inválida/);
    // CSV de erros: as colunas originais e a coluna "erro".
    assert.ok(p.errorCsv);
    const errorLines = p.errorCsv.replace("﻿", "").trim().split("\r\n");
    assert.equal(errorLines.length, 4);
    assert.ok(errorLines[0]!.endsWith(";erro"));
    assert.ok(errorLines[1]!.startsWith("Errado;"));
    assert.equal(await foods.countDocuments({ ownerId: user._id }), 0); // a prévia não grava nada

    const done = await runImport(token, { kind: "foods", csv, dryRun: false });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.result!.created.foods, 3);
    const mine = await foods.find({ ownerId: user._id }).toArray();
    assert.equal(mine.length, 3);
    const pao = mine.find((f) => f.name === "Pão de queijo")!;
    assert.equal(pao.per100g.protein, 7.5);
    assert.equal(pao.per100g.fiber, 1.2);
    assert.equal(pao.per100g.potassiumMg, 120);
    assert.deepEqual(pao.servings, [
      { name: "unidade", grams: 25 },
      { name: "porção", grams: 100 },
    ]);
    const iogurte = mine.find((f) => f.name === "Iogurte; natural")!;
    assert.equal(iogurte.brand, "Marca X");
    assert.equal(iogurte.barcode, "7891234567895");
    assert.equal(iogurte.per100g.carbsTotal, 4.7); // ponto decimal também vale
    assert.equal(iogurte.per100g.fiber, null);
    assert.equal(iogurte.visibility, "private");

    // Importar de novo avisa que já existe (mas deixa importar).
    assert.equal((await runImport(token, { kind: "foods", csv, dryRun: true })).body.preview.counts.warning, 3);

    // Arquivo errado, vazio, tipo inválido, sem login e nada para importar.
    const wrong = await runImport(token, { kind: "foods", csv: "data;refeicao;alimento\n10/12/2026;Almoço;Arroz\n", dryRun: true });
    assert.equal(wrong.status, 400);
    assert.match(wrong.body.error!, /não parece ser de alimentos/);
    assert.equal((await runImport(token, { kind: "foods", csv: "nome;kcal;carb;gord;prot\n", dryRun: true })).status, 400);
    assert.equal((await runImport(token, { kind: "x", csv, dryRun: true })).status, 400);
    assert.equal((await routes.dataImport.POST(json({ kind: "foods", csv, dryRun: true }))).status, 401);
    assert.equal((await runImport(token, { kind: "foods", csv: "nome;kcal;carb;gord;prot\nX;abc;1;1;1\n", dryRun: false })).status, 400);
  });

  test("importar receitas: ingredientes por nome, código de barras, porção e receita do arquivo; erro tira a receita", async () => {
    const { token, user } = await login("google-csv", "csv@example.com");
    const csv = [
      "receita;porcoes;peso_pronto_g;ingrediente;quantidade;unidade",
      "Arroz com feijão;4;800;Arroz, tipo 1, cozido;300;g", // 2: TACO
      "Arroz com feijão;;;feijao, carioca, cozido;200;g", // 3: sem acento
      "Lanche;2;;Pão de queijo;2;unidades", // 4: alimento meu, porção no plural
      "Lanche;;;Arroz com feijão;1;porção", // 5: receita do mesmo arquivo (800 g / 4)
      "Lanche;;;7891234567895;100;g", // 6: código de barras
      "Ruim;1;;Coisa que não existe;100;g", // 7: erro
      "Ruim;1;;Arroz, tipo 1, cozido;50;g", // 8: fica de fora junto
      "Depende;1;;Ruim;1;porção", // 9: usa uma receita com erro
      "Unidade;1;;Arroz, tipo 1, cozido;2;xícara", // 10: unidade que não existe
    ].join("\n");
    const dry = await runImport(token, { kind: "recipes", csv, dryRun: true });
    assert.equal(dry.status, 200, JSON.stringify(dry.body));
    const p = dry.body.preview;
    assert.deepEqual(p.counts, { ok: 5, warning: 0, error: 4 }, JSON.stringify(p.rows));
    assert.match(rowAt(p, 7).messages.join(" "), /Ingrediente não encontrado/);
    assert.match(rowAt(p, 8).messages.join(" "), /fica de fora por causa da linha 7/);
    assert.match(rowAt(p, 9).messages.join(" "), /Usa a receita "Ruim"/);
    assert.match(rowAt(p, 10).messages.join(" "), /Unidade "xícara"/);
    assert.match(p.summary, /2 receitas/);

    const done = await runImport(token, { kind: "recipes", csv, dryRun: false });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.result!.created.recipes, 2);
    const res = await routes.recipes.GET(get(token, "http://test/api/recipes"));
    const { recipes } = (await res.json()) as { recipes: { _id: string; name: string; servings: number; totalWeightG: number; cookedWeightG?: number; ingredients: { type: string; refId: string; grams: number; serving?: { name: string; quantity: number } }[] }[] };
    const arroz = recipes.find((r) => r.name === "Arroz com feijão")!;
    assert.equal(arroz.servings, 4);
    assert.equal(arroz.cookedWeightG, 800);
    assert.deepEqual(arroz.ingredients.map((i) => [i.type, i.grams]), [["food", 300], ["food", 200]]);
    assert.equal(arroz.ingredients[0]!.refId, "taco:3");
    const lanche = recipes.find((r) => r.name === "Lanche")!;
    const iogurte = await db.collections(await db.getDb()).foods.findOne({ ownerId: user._id, barcode: "7891234567895" });
    assert.deepEqual(
      lanche.ingredients.map((i) => [i.type, i.grams, i.serving?.name ?? null]),
      [["food", 50, "unidade"], ["recipe", 200, "porção"], ["food", 100, null]],
    );
    assert.equal(lanche.ingredients[1]!.refId, arroz._id);
    assert.equal(lanche.ingredients[2]!.refId, iogurte!._id);
    assert.equal(recipes.some((r) => r.name === "Ruim" || r.name === "Depende"), false);
  });

  test("importar: descrição da receita e anotação do lançamento", async () => {
    const { token } = await login("google-csv-notas", "notas@example.com");
    const csv = [
      "receita;porcoes;peso_pronto_g;ingrediente;quantidade;unidade;descricao",
      'Arroz de forno;2;;Arroz, tipo 1, cozido;300;g;"Misturar tudo.\nAssar por 20 min."', // 2: descrição com quebra de linha
      "Arroz de forno;;;feijao, carioca, cozido;100;g;", // 4: sem descrição: vale a da primeira linha
      "Arroz de forno;;;Arroz, tipo 1, cozido;50;g;Outra descrição", // 5: diferente: avisa
    ].join("\n");
    const dry = await runImport(token, { kind: "recipes", csv, dryRun: true });
    assert.equal(dry.status, 200, JSON.stringify(dry.body));
    assert.match(rowAt(dry.body.preview, 5).messages.join(" "), /Descrição diferente na mesma receita/); // a descrição ocupa as linhas 2 e 3
    const done = await runImport(token, { kind: "recipes", csv, dryRun: false });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    const { recipes } = (await (await routes.recipes.GET(get(token, "http://test/api/recipes"))).json()) as { recipes: { name: string; description?: string }[] };
    assert.equal(recipes.find((r) => r.name === "Arroz de forno")!.description, "Misturar tudo.\nAssar por 20 min.");

    const entries = [
      "data;refeicao;alimento;quantidade;unidade;kcal;carb;gord;prot;anotacao",
      "07/11/2026;Almoço;Ovo frito;1;unidade;120;0,6;9,3;8,2;Fritei com pouco óleo",
      "07/11/2026;Almoço;Arroz;150;g;192;42,2;0,3;3,8;",
    ].join("\n");
    const res = await runImport(token, { kind: "entries", csv: entries, dryRun: false });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const { note } = (await (await routes.diary.GET(get(token, "http://test/api/diary?date=2026-11-07"))).json()) as { note: string };
    assert.ok(note.includes("- Ovo frito · 1 unidade · 120 kcal · C 0,6 · G 9,3 · P 8,2\n  Fritei com pouco óleo\n- Arroz · 150 g"), note);
  });

  test("importar peso: arquivo com Data,Peso, dia repetido e dia que já existe", async () => {
    const { token } = await login("google-csv-peso", "peso@example.com");
    await routes.body.POST(json({ date: "2025-05-17", weightKg: 69 }, token));
    const csv = ["Data,Peso", "2025-05-12,70.0", "2025-05-17,68.7", "2025-06-06,68.9", "2025-06-06,69.1", "2025-07-31,5"].join("\n");
    const dry = await runImport(token, { kind: "body", csv, dryRun: true });
    assert.equal(dry.status, 200, JSON.stringify(dry.body));
    assert.deepEqual(dry.body.preview.counts, { ok: 2, warning: 0, error: 3 });
    assert.match(rowAt(dry.body.preview, 3).messages.join(" "), /Já existe um registro/); // 17/05 já tinha
    assert.match(rowAt(dry.body.preview, 5).messages.join(" "), /Data repetida/);
    assert.match(rowAt(dry.body.preview, 6).messages.join(" "), /fora do intervalo/);
    const done = await runImport(token, { kind: "body", csv, dryRun: false });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    const { logs } = (await (await routes.body.GET(get(token, "http://test/api/body"))).json()) as { logs: { date: string; weightKg: number; exam: string }[] };
    assert.deepEqual(
      logs.map((l) => `${l.date}:${l.weightKg}:${l.exam}`).sort(),
      ["2025-05-12:70:weight", "2025-05-17:69:weight", "2025-06-06:68.9:weight"],
    );
  });

  test("importar lançamentos: uma adição rápida por refeição, lista na nota do dia e refeição que não existe", async () => {
    const { token } = await login("google-csv-lanc", "lanc@example.com");
    // Um lançamento que já existia no almoço do dia 03/11.
    await routes.diary.POST(json({ date: "2026-11-03", mealSlotId: "almoco", type: "quick", carbs: 10, fat: 0, protein: 0 }, token));
    await routes.note.PUT(json({ date: "2026-11-03", text: "Dia corrido." }, token, "PUT"));
    const csv = [
      "data;refeicao;alimento;quantidade;unidade;kcal;carb;gord;prot",
      "03/11/2026;Almoço;Arroz, tipo 1, cozido;150;g;192;42,2;0,3;3,8", // 2
      "03/11/2026;almoco;Ovo frito;1;unidade;120;0,6;9,3;8,2", // 3: mesmo almoço (sem acento)
      "03/11/2026;Ceia;Cerveja;350;ml;147;;;", // 4: só calorias e refeição nova
      "04/11/2026;Café da manhã;Pão;2;fatias;;30;2;5", // 5: sem kcal
      "31/02/2026;Almoço;Data errada;1;g;1;1;1;1", // 6: erro
      "04/11/2026;Ceia;Chá;1;xícara;0;0;0;0", // 7
    ].join("\n");

    const dry = await runImport(token, { kind: "entries", csv, dryRun: true });
    assert.equal(dry.status, 200, JSON.stringify(dry.body));
    const p = dry.body.preview;
    assert.equal(p.counts.error, 1);
    assert.match(rowAt(p, 6).messages.join(" "), /Data inválida: 31\/02\/2026/);
    assert.match(rowAt(p, 2).messages.join(" "), /já tem 1 item no Almoço/);
    assert.match(rowAt(p, 4).messages.join(" "), /Sem macros, só calorias/);
    assert.match(rowAt(p, 4).messages.join(" "), /Ceia" não existe/);
    assert.equal(p.decisions.length, 1);
    const decision = p.decisions[0]!;
    assert.equal(decision.title, 'Refeição "Ceia" não existe');
    assert.equal(decision.default, "create");
    assert.deepEqual(decision.lines, [4, 7]);
    assert.ok(decision.options.some((o) => o.value === "lanche" && o.label === "Usar Lanche"));
    // Almoço de 03/11 e café de 04/11 têm macros; as duas ceias só têm calorias (ou zero).
    assert.match(p.summary, /2 adições rápidas .* nota de 2 dias/);

    // Usar o Lanche no lugar da Ceia.
    const done = await runImport(token, { kind: "entries", csv, dryRun: false, choices: { [decision.id]: "lanche" } });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.deepEqual(done.body.result!.created, { entries: 2, notes: 2, meals: 0 });
    const day = async (date: string) =>
      (await (await routes.diary.GET(get(token, `http://test/api/diary?date=${date}`))).json()) as {
        entries: { type: string; mealSlotId: string; snapshot: { name: string; per100g: { kcal: number; carbsTotal: number; fat: number; protein: number } } }[];
        note: string;
      };
    const d3 = await day("2026-11-03");
    assert.equal(d3.entries.length, 2); // o que já existia + a adição rápida do almoço
    const quick = d3.entries.find((e) => e.snapshot.name.startsWith("Importado"))!;
    assert.equal(quick.type, "quick");
    assert.equal(quick.mealSlotId, "almoco");
    assert.equal(quick.snapshot.name, "Importado · 2 itens");
    assert.equal(quick.snapshot.per100g.carbsTotal, 42.8);
    assert.equal(quick.snapshot.per100g.fat, 9.6);
    assert.equal(quick.snapshot.per100g.protein, 12);
    assert.equal(quick.snapshot.per100g.kcal, Math.round((4 * 42.8 + 9 * 9.6 + 4 * 12) * 10) / 10); // como na adição rápida
    assert.ok(d3.note.startsWith("Dia corrido.\n\nAlmoço (importado)\n- Arroz, tipo 1, cozido · 150 g · 192 kcal · C 42,2 · G 0,3 · P 3,8"), d3.note);
    assert.ok(d3.note.includes("Lanche (importado)\n- Cerveja · 350 ml · 147 kcal"), d3.note);
    const d4 = await day("2026-11-04");
    assert.equal(d4.entries.length, 1);
    assert.equal(d4.entries[0]!.mealSlotId, "cafe");
    assert.ok(d4.note.includes("- Pão · 2 fatias · 158 kcal · C 30 · G 2 · P 5"), d4.note); // kcal calculada pelos macros

    // Importar de novo avisa que a lista já está na nota.
    const again = await runImport(token, { kind: "entries", csv, dryRun: true, choices: { [decision.id]: "lanche" } });
    assert.match(rowAt(again.body.preview, 2).messages.join(" "), /já tem esta lista/);

    // Criar a refeição que não existe.
    const ceia = "data;refeicao;alimento;quantidade;unidade;kcal;carb;gord;prot\n05/11/2026;Ceia;Leite;200;ml;120;10;6;6\n";
    const created = await runImport(token, { kind: "entries", csv: ceia, dryRun: false });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    assert.equal(created.body.result!.created.meals, 1);
    const me = (await (await routes.me.GET(get(token))).json()) as { user: { settings: { mealSlots: { id: string; name: string }[] } } };
    const slot = me.user.settings.mealSlots.find((s) => s.name === "Ceia")!;
    assert.ok(slot);
    assert.equal((await day("2026-11-05")).entries[0]!.mealSlotId, slot.id);
  });

  test("feedback: tipo, texto até 4.000 caracteres, até 3 fotos, limite por dia e apagado com a conta", async () => {
    const { token, user } = await login("google-feedback", "feedback@example.com");
    const jpeg = (fill: number, size = 2000) => {
      const b = new Uint8Array(new ArrayBuffer(size)).fill(fill);
      b.set([0xff, 0xd8, 0xff, 0xe0]);
      return b;
    };
    const send = (fields: Record<string, string>, photos: Uint8Array<ArrayBuffer>[] = [], t: string | null = token) => {
      const form = new FormData();
      for (const [k, v] of Object.entries(fields)) form.append(k, v);
      for (const p of photos) form.append("photo", new Blob([p], { type: "image/jpeg" }), "foto.jpg");
      return routes.feedback.POST(new Request("http://test/api", { method: "POST", headers: t ? { authorization: `Bearer ${t}` } : {}, body: form }));
    };
    const ok = { type: "bug", text: "O total da refeição não atualizou.", appVersion: "0.1.0", device: "android 14" };
    assert.equal((await send(ok, [], null)).status, 401);
    assert.equal((await send({ ...ok, type: "outro" })).status, 400);
    assert.equal((await send({ ...ok, text: "   " })).status, 400);
    assert.equal((await send({ ...ok, text: "a".repeat(4001) })).status, 400);
    assert.equal((await send(ok, [jpeg(1), jpeg(2), jpeg(3), jpeg(4)])).status, 400);
    assert.equal((await send(ok, [new TextEncoder().encode("não é imagem") as Uint8Array<ArrayBuffer>])).status, 415);
    assert.equal((await send(ok, [jpeg(1, 2 * 1024 * 1024 + 10)])).status, 413);

    // 4.000 caracteres e 3 fotos passam.
    let r = await send({ ...ok, text: "a".repeat(4000) }, [jpeg(1), jpeg(2), jpeg(3)]);
    assert.equal(r.status, 201, await r.clone().text());
    const c = db.collections(await db.getDb());
    const saved = await c.feedback.findOne({ ownerId: user._id });
    assert.equal(saved?.type, "bug");
    assert.equal(saved?.text.length, 4000);
    assert.equal(saved?.photos.length, 3);
    assert.equal(saved?.photos[0]?.contentType, "image/jpeg");
    assert.equal(await (await db.getDb()).collection("photoFiles").countDocuments({ _id: { $in: saved!.photos.map((p) => p.key) } } as never), 3);

    // Limite de 10 por dia (já enviamos 1).
    for (let i = 0; i < 9; i++) assert.equal((await send({ ...ok, type: "opinion" })).status, 201);
    assert.equal((await send(ok)).status, 429);

    // Excluir a conta apaga mensagens e fotos.
    assert.equal((await routes.me.DELETE(json({ confirm: "EXCLUIR" }, token, "DELETE"))).status, 200);
    assert.equal(await c.feedback.countDocuments({ ownerId: user._id }), 0);
    assert.equal(await (await db.getDb()).collection("photoFiles").countDocuments({ _id: { $in: saved!.photos.map((p) => p.key) } } as never), 0);
  });

  test("avisos e mensagens: avisos publicados, não lidos, status do feedback e resposta só do dono", async () => {
    const a = await login("google-inbox-a", "inbox-a@example.com");
    const b = await login("google-inbox-b", "inbox-b@example.com");
    const get = (route: { GET: (r: Request) => Promise<Response> }, t: string | null) => route.GET(new Request("http://test/api", { headers: t ? { authorization: `Bearer ${t}` } : {} }));
    const post = (route: { POST: (r: Request) => Promise<Response> }, t: string | null) => route.POST(new Request("http://test/api", { method: "POST", headers: t ? { authorization: `Bearer ${t}` } : {} }));
    for (const r of [await get(routes.inbox, null), await get(routes.notices, null), await get(routes.feedback, null), await post(routes.noticesRead, null), await post(routes.feedbackRead, null)]) assert.equal(r.status, 401);

    const c = db.collections(await db.getDb());
    const now = Date.now();
    await c.notices.insertMany([
      { _id: randomUUID(), title: "Antigo", text: "de antes do cadastro", status: "published", createdAt: new Date(now - 86400000 * 30).toISOString(), publishedAt: new Date(now - 86400000 * 30).toISOString() },
      { _id: randomUUID(), title: "Novo", text: "depois do cadastro", status: "published", createdAt: new Date(now + 2).toISOString(), publishedAt: new Date(now + 2).toISOString() },
      { _id: randomUUID(), title: "Rascunho", text: "ninguém vê", status: "draft", createdAt: new Date(now + 2000).toISOString() },
    ]);
    // Só o aviso publicado depois do cadastro conta como não lido; rascunho nunca aparece.
    assert.deepEqual(await (await get(routes.inbox, a.token)).json(), { notices: 1, replies: 0 });
    let list = (await (await get(routes.notices, a.token)).json()) as { notices: { title: string; unread: boolean }[] };
    assert.deepEqual(list.notices.map((n) => [n.title, n.unread]), [["Novo", true], ["Antigo", false]]);
    await new Promise((r) => setTimeout(r, 30)); // o "lido" tem que ser depois da data do aviso
    assert.equal((await post(routes.noticesRead, a.token)).status, 200);
    assert.deepEqual(await (await get(routes.inbox, a.token)).json(), { notices: 0, replies: 0 });
    assert.deepEqual(await (await get(routes.inbox, b.token)).json(), { notices: 1, replies: 0 }); // o de B continua não lido

    // Feedback: Enviado -> Visto pela equipe -> Respondido; a resposta é só do dono e some do contador ao abrir.
    const form = new FormData();
    form.append("type", "bug");
    form.append("text", "o botão sumiu");
    assert.equal((await routes.feedback.POST(new Request("http://test/api", { method: "POST", headers: { authorization: `Bearer ${a.token}` }, body: form }))).status, 201);
    let mine = (await (await get(routes.feedback, a.token)).json()) as { feedback: { _id: string; status: string; photos: number; reply?: { text: string; unread: boolean } }[] };
    assert.equal(mine.feedback.length, 1);
    assert.equal(mine.feedback[0]!.status, "sent");
    assert.equal(((await (await get(routes.feedback, b.token)).json()) as { feedback: unknown[] }).feedback.length, 0);
    const fid = mine.feedback[0]!._id;
    await c.feedback.updateOne({ _id: fid }, { $set: { seenAt: new Date().toISOString() } });
    mine = await (await get(routes.feedback, a.token)).json();
    assert.equal(mine.feedback[0]!.status, "seen");
    await c.feedback.updateOne({ _id: fid }, { $set: { handledAt: new Date().toISOString(), reply: { text: "Corrigimos na 0.1.70.", createdAt: new Date().toISOString() } } });
    assert.deepEqual(await (await get(routes.inbox, a.token)).json(), { notices: 0, replies: 1 });
    assert.deepEqual(await (await get(routes.inbox, b.token)).json(), { notices: 1, replies: 0 });
    mine = await (await get(routes.feedback, a.token)).json();
    assert.deepEqual([mine.feedback[0]!.status, mine.feedback[0]!.reply?.text, mine.feedback[0]!.reply?.unread], ["answered", "Corrigimos na 0.1.70.", true]);
    assert.equal((await post(routes.feedbackRead, a.token)).status, 200);
    assert.deepEqual(await (await get(routes.inbox, a.token)).json(), { notices: 0, replies: 0 });
    mine = await (await get(routes.feedback, a.token)).json();
    assert.equal(mine.feedback[0]!.reply?.unread, false);
  });

  test("administração: só o e-mail em ADMIN_EMAILS; avisos, caixa de feedback, resposta em particular e números", async () => {
    process.env.ADMIN_EMAILS = "Admin-Teste@example.com , outro@example.com";
    const admin = await login("google-admin", "admin-teste@example.com");
    const user = await login("google-adm-user", "pessoa@example.com");
    const gj = (route: { GET: (r: Request, c?: never) => Promise<Response> }, t: string | null, url = "http://test/api") => route.GET(new Request(url, { headers: t ? { authorization: `Bearer ${t}` } : {} }));
    // Quem não é administrador (ou não está logado) é recusado em tudo.
    assert.equal((await gj(routes.adminMenu, null)).status, 401);
    assert.equal((await gj(routes.adminMenu, user.token)).status, 403);
    assert.equal((await gj(routes.adminStats, user.token)).status, 403);
    assert.equal((await routes.adminNotices.POST(json({ title: "x", text: "y" }, user.token))).status, 403);
    assert.equal((await gj(routes.adminMenu, admin.token)).status, 200);

    // Avisos: rascunho não aparece para ninguém; publicar mostra para todos; editar e apagar.
    assert.equal((await routes.adminNotices.POST(json({ title: "", text: "y" }, admin.token))).status, 400);
    assert.equal((await routes.adminNotices.POST(json({ title: "t", text: "a".repeat(1001) }, admin.token))).status, 400);
    let r = await routes.adminNotices.POST(json({ title: "Nova câmera", text: "Texto do aviso" }, admin.token));
    assert.equal(r.status, 201);
    const nid = ((await r.json()) as { _id: string })._id;
    const titles = async () => ((await (await gj(routes.notices, user.token)).json()) as { notices: { title: string; unread: boolean }[] }).notices;
    assert.ok(!(await titles()).some((n) => n.title.startsWith("Nova câmera")), "rascunho não pode aparecer");
    assert.equal((await routes.adminNotice.PATCH(json({ title: "Nova câmera 2", text: "Texto do aviso", publish: true }, admin.token, "PATCH"), idParams(nid))).status, 200);
    assert.deepEqual((await titles()).filter((n) => n.title.startsWith("Nova câmera")).map((n) => [n.title, n.unread]), [["Nova câmera 2", true]]);
    assert.ok(((await (await gj(routes.inbox, user.token)).json()) as { notices: number }).notices >= 1);
    await new Promise((r) => setTimeout(r, 30)); // o "lido" tem que ser depois da publicação
    assert.equal((await routes.noticesRead.POST(new Request("http://test/api", { method: "POST", headers: { authorization: `Bearer ${user.token}` } }))).status, 200);
    const listed = (await (await gj(routes.adminNotices, admin.token)).json()) as { notices: { _id: string; status: string; reads: number }[] };
    const ourNotice = listed.notices.find((n) => n._id === nid)!;
    assert.deepEqual([ourNotice.status, ourNotice.reads >= 1], ["published", true]);
    assert.equal((await routes.adminNotice.DELETE(new Request("http://test/api", { method: "DELETE", headers: { authorization: `Bearer ${admin.token}` } }), idParams(nid))).status, 200);
    assert.ok(!(await titles()).some((n) => n.title.startsWith("Nova câmera")), "aviso apagado some para todos");

    // Feedback: novo -> abrir marca como visto -> responder em particular (tratado, só a conta que enviou vê).
    const fb = new FormData();
    fb.append("type", "bug");
    fb.append("text", "o botão sumiu na administração");
    const jpeg = new Uint8Array(new ArrayBuffer(500)).fill(7);
    jpeg.set([0xff, 0xd8, 0xff, 0xe0]);
    fb.append("photo", new Blob([jpeg], { type: "image/jpeg" }), "foto.jpg");
    assert.equal((await routes.feedback.POST(new Request("http://test/api", { method: "POST", headers: { authorization: `Bearer ${user.token}` }, body: fb }))).status, 201);
    type Item = { _id: string; text: string; handle: string; isNew: boolean; handled: boolean; photos: number };
    let box = (await (await gj(routes.adminFeedback, admin.token, "http://test/api?filter=new")).json()) as { feedback: Item[] };
    const ours = box.feedback.find((f) => f.text === "o botão sumiu na administração")!;
    assert.ok(ours, "o feedback novo aparece na caixa");
    assert.equal(ours.isNew, true);
    assert.equal(ours.photos, 1);
    assert.equal((await gj(routes.adminFeedback, admin.token, "http://test/api?filter=zzz")).status, 400);
    const fid = ours._id;
    const mineStatus = async () => ((await (await gj(routes.feedback, user.token)).json()) as { feedback: { _id: string; status: string }[] }).feedback.find((f) => f._id === fid)!.status;
    assert.equal(await mineStatus(), "sent");
    assert.equal((await routes.adminFeedbackOne.GET(new Request("http://test/api", { headers: { authorization: `Bearer ${admin.token}` } }), idParams(fid))).status, 200);
    box = await (await gj(routes.adminFeedback, admin.token, "http://test/api?filter=new")).json();
    assert.ok(!box.feedback.some((f) => f._id === fid), "aberto, some de Novos");
    assert.equal(await mineStatus(), "seen");
    const photo = await routes.adminPhoto.GET(new Request("http://test/api", { headers: { authorization: `Bearer ${admin.token}` } }), { params: Promise.resolve({ id: fid, n: "1" }) });
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get("content-type"), "image/jpeg");
    assert.equal((await routes.adminPhoto.GET(new Request("http://test/api", { headers: { authorization: `Bearer ${user.token}` } }), { params: Promise.resolve({ id: fid, n: "1" }) })).status, 403);
    // A pessoa que enviou vê as próprias fotos; outra conta e foto inexistente respondem 404.
    const myGet = (token: string, n: string) => routes.myPhoto.GET(new Request("http://test/api", { headers: { authorization: `Bearer ${token}` } }), { params: Promise.resolve({ id: fid, n }) });
    const mine1 = await myGet(user.token, "1");
    assert.equal(mine1.status, 200);
    assert.equal(mine1.headers.get("content-type"), "image/jpeg");
    assert.equal((await myGet(user.token, "2")).status, 404);
    assert.equal((await myGet(admin.token, "1")).status, 404, "a foto é só de quem enviou");
    assert.equal((await routes.myPhoto.GET(new Request("http://test/api"), { params: Promise.resolve({ id: fid, n: "1" }) })).status, 401);
    assert.equal((await routes.adminReply.POST(json({ text: "" }, admin.token), idParams(fid))).status, 400);
    assert.equal((await routes.adminReply.POST(json({ text: "Corrigimos na 0.1.70." }, user.token), idParams(fid))).status, 403);
    assert.equal((await routes.adminReply.POST(json({ text: "Corrigimos na 0.1.70." }, admin.token), idParams(fid))).status, 201);
    assert.equal((await routes.adminReply.POST(json({ text: "de novo" }, admin.token), idParams(fid))).status, 409);
    box = await (await gj(routes.adminFeedback, admin.token, "http://test/api?filter=handled")).json();
    assert.equal(box.feedback.find((f) => f._id === fid)?.handled, true);
    const mine = (await (await gj(routes.feedback, user.token)).json()) as { feedback: { _id: string; status: string; reply?: { text: string; unread: boolean } }[] };
    const mineOne = mine.feedback.find((f) => f._id === fid)!;
    assert.deepEqual([mineOne.status, mineOne.reply?.text, mineOne.reply?.unread], ["answered", "Corrigimos na 0.1.70.", true]);
    assert.equal((await routes.adminHandle.POST(new Request("http://test/api", { method: "POST", headers: { authorization: `Bearer ${admin.token}` } }), idParams(fid))).status, 200);

    // Números: contagens e e-mail mascarado; nada de dados de saúde.
    const stats = (await (await gj(routes.adminStats, admin.token)).json()) as { signups: number; accounts: { emailMasked: string }[] };
    assert.ok(stats.signups >= 2);
    assert.ok(stats.accounts.every((a) => /^.•••@•••(\.[a-z]+)?$/.test(a.emailMasked)), JSON.stringify(stats.accounts));
    assert.ok(!JSON.stringify(stats).includes("pessoa@example.com"));
    // Toda consulta fica registrada.
    assert.ok((await (await db.getDb()).collection("adminLog").countDocuments({})) >= 10);
    delete process.env.ADMIN_EMAILS;
  });

  test("exportar tudo: CSV no formato da importação, lançamentos um por linha", async () => {
    const { token } = await login("google-csv", "csv@example.com");
    await routes.diary.POST(json({ date: "2026-11-10", mealSlotId: "almoco", type: "food", refId: "taco:3", grams: 150 }, token));
    assert.equal((await routes.dataExport.GET(get())).status, 401);
    const res = await routes.dataExport.GET(get(token));
    assert.equal(res.status, 200);
    const { files } = (await res.json()) as { files: { kind: string; filename: string; rows: number; csv: string }[] };
    assert.deepEqual(files.map((f) => f.filename), ["alimentos.csv", "receitas.csv", "lancamentos.csv", "peso.csv"]);
    const [foodsFile, recipesFile, entriesFile] = files as [(typeof files)[0], (typeof files)[0], (typeof files)[0]];
    assert.equal(foodsFile.rows, 3);
    assert.ok(foodsFile.csv.startsWith("﻿nome;marca;codigo_barras;kcal;carb;gord;prot;fibra;acucar;gord_sat;sodio_mg;porcoes;gord_mono"));
    assert.ok(foodsFile.csv.includes("Pão de queijo;;;330;38;16;7,5;1,2;0,8;6;450;unidade=25|porção=100;;;;;120;"), foodsFile.csv);
    assert.ok(recipesFile.csv.includes("Lanche;2;;Pão de queijo;2;unidade"), recipesFile.csv);
    assert.ok(recipesFile.csv.includes("Lanche;2;;Arroz com feijão;1;porção"), recipesFile.csv);
    assert.ok(entriesFile.csv.includes("10/11/2026;Almoço;Arroz, tipo 1, cozido;150;g;192;"), entriesFile.csv);

    // Os arquivos exportados voltam pela importação (outro usuário).
    const other = await login("google-csv-volta", "volta@example.com");
    for (const f of files) {
      const kind = f.kind;
      if (f.rows === 0) continue; // arquivo só com o cabeçalho (este usuário não tem peso)
      const back = await runImport(other.token, { kind, csv: f.csv, dryRun: true });
      assert.equal(back.status, 200, `${kind}: ${JSON.stringify(back.body)}`);
      if (kind === "foods") {
        assert.equal(back.body.preview.counts.error, 0, JSON.stringify(back.body.preview.rows));
        await runImport(other.token, { kind, csv: f.csv, dryRun: false });
      }
    }
    const recipesBack = await runImport(other.token, { kind: "recipes", csv: recipesFile.csv, dryRun: true });
    assert.equal(recipesBack.body.preview.counts.error, 0, JSON.stringify(recipesBack.body.preview.rows));
  });

  test("excluir conta: exige EXCLUIR e apaga todos os dados do usuário, sem tocar nos outros", async () => {
    const { token, user } = await login("google-excluir", "excluir@example.com");
    const keep = await login("google-fica", "fica@example.com");
    const d = await db.getDb();
    const c = db.collections(d);
    await runImport(token, { kind: "foods", csv: "nome;kcal;carb;gord;prot\nMeu;100;10;5;5\n", dryRun: false });
    await runImport(keep.token, { kind: "foods", csv: "nome;kcal;carb;gord;prot\nDo outro;100;10;5;5\n", dryRun: false });
    await routes.diary.POST(json({ date: "2026-11-10", mealSlotId: "almoco", type: "quick", carbs: 10, fat: 0, protein: 0 }, token));
    await routes.note.PUT(json({ date: "2026-11-10", text: "nota" }, token, "PUT"));
    await c.bodyLogs.insertOne({ _id: `${user._id}:2026-11-10`, ownerId: user._id, date: "2026-11-10", weightKg: 80 } as never);
    // Foto do Corpo (apagada pelo deleteAllBodyData) e uma coleção qualquer com ownerId.
    await c.bodyPhotos.insertOne({ _id: `${user._id}-foto`, ownerId: user._id, logId: null, storage: "mongo", key: `body/${user._id}/foto`, contentType: "image/jpeg", size: 1 } as never);
    await d.collection("algoNovo").insertOne({ ownerId: user._id } as never);

    assert.equal((await routes.me.DELETE(json({ confirm: "excluir não" }, token, "DELETE"))).status, 400);
    assert.equal((await routes.me.DELETE(json({}, token, "DELETE"))).status, 400);
    assert.equal((await routes.me.DELETE(json({ confirm: "EXCLUIR" }, undefined, "DELETE"))).status, 401);
    assert.equal(await c.users.countDocuments({ _id: user._id }), 1);

    const res = await routes.me.DELETE(json({ confirm: "EXCLUIR" }, token, "DELETE"));
    assert.equal(res.status, 200, await res.clone().text());
    const { deleted } = (await res.json()) as { deleted: Record<string, number> };
    assert.equal(deleted.foods, 1);
    assert.equal(deleted.diaryEntries, 1);
    assert.equal(deleted.dayNotes, 1);
    assert.equal(deleted.algoNovo, 1);
    assert.equal(await c.users.countDocuments({ _id: user._id }), 0);
    for (const name of ["foods", "recipes", "diaryEntries", "deletedEntries", "deletedItems", "dayNotes", "bodyLogs", "bodyPhotos", "algoNovo"]) {
      assert.equal(await d.collection(name).countDocuments({ ownerId: user._id }), 0, name);
    }
    // O outro usuário e os alimentos do sistema continuam.
    assert.equal(await c.foods.countDocuments({ ownerId: keep.user._id }), 1);
    assert.ok(await c.foods.findOne({ _id: "taco:3" }));
    assert.equal((await routes.me.GET(get(token))).status, 401);
    assert.equal((await routes.me.DELETE(json({ confirm: "EXCLUIR" }, token, "DELETE"))).status, 404);
  });
  test("acesso para assistente: chave só de leitura, escopo da conta e MCP", async () => {
    const { token } = await login("google-assistente", "assistente@example.com");
    const other = await login("google-assistente-2", "assistente2@example.com");
    const d = await db.getDb();
    let r = await routes.diary.POST(json({ date: "2026-12-24", mealSlotId: "almoco", type: "food", refId: "taco:3", grams: 100 }, token));
    assert.equal(r.status, 201, await r.clone().text());

    // Gerar: a chave só vem na resposta; o padrão é 30 dias e sem dados do corpo.
    r = await routes.assistantKeys.POST(json({ name: "Meu assistente" }, token));
    assert.equal(r.status, 201, await r.clone().text());
    const made = (await r.json()) as { key: string; record: { _id: string; includeBody: boolean; expiresAt: string | null; lastUsedAt: string | null } };
    assert.ok(made.key.startsWith("fh_live_") && made.key.length > 30);
    assert.equal(made.record.includeBody, false);
    const days = (Date.parse(made.record.expiresAt!) - Date.now()) / 86400000;
    assert.ok(days > 29.9 && days < 30.1, `validade ~30 dias, veio ${days}`);
    assert.equal(await routes.assistantKeys.POST(json({ name: "  " }, token)).then((x) => x.status), 400);
    assert.equal(await routes.assistantKeys.POST(json({ name: "x", validity: "1d" }, token)).then((x) => x.status), 400);
    assert.equal((await routes.assistantKeys.POST(json({ name: "x" }))).status, 401);
    // No banco fica só o hash; a lista nunca traz a chave.
    const stored = await d.collection("assistantKeys").findOne({ _id: made.record._id as never });
    assert.ok(stored && !JSON.stringify(stored).includes(made.key));
    const listText = await (await routes.assistantKeys.GET(get(token))).text();
    assert.ok(listText.includes("Meu assistente") && !listText.includes(made.key) && !listText.includes("hash"));
    assert.equal(((await (await routes.assistantKeys.GET(get(other.token))).json()) as { keys: unknown[] }).keys.length, 0);

    const rpc = (key: string | null, body: unknown, route: "header" | "path" = "header") =>
      route === "header"
        ? routes.mcp.POST(new Request("http://test/api/mcp", { method: "POST", headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(body) }))
        : routes.mcpKey.POST(new Request("http://test/api/mcp/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { params: Promise.resolve({ key: key ?? "" }) });
    const call = async (key: string, name: string, args: unknown, route: "header" | "path" = "header") => {
      const res = await rpc(key, { jsonrpc: "2.0", id: 7, method: "tools/call", params: { name, arguments: args } }, route);
      assert.equal(res.status, 200, await res.clone().text());
      const out = (await res.json()) as { result?: { isError?: boolean; content: { text: string }[] }; error?: { message: string } };
      if (!out.result) return { isError: true, data: null as unknown, text: out.error?.message ?? "" };
      return { isError: out.result.isError === true, data: (out.result.isError ? null : JSON.parse(out.result.content[0]!.text)) as unknown, text: out.result.content[0]!.text };
    };

    // Autenticação: sem chave, chave errada, token de sessão e chave da outra conta não passam.
    assert.equal((await rpc(null, { jsonrpc: "2.0", id: 1, method: "ping" })).status, 401);
    assert.equal((await rpc("fh_live_naoexiste", { jsonrpc: "2.0", id: 1, method: "ping" })).status, 401);
    assert.equal((await rpc(token, { jsonrpc: "2.0", id: 1, method: "ping" })).status, 401, "o token de sessão não vale como chave");
    assert.equal((await routes.mcp.GET()).status, 405);
    const unauth = await rpc("fh_live_naoexiste", { jsonrpc: "2.0", id: 1, method: "ping" });
    assert.ok(unauth.headers.get("www-authenticate")?.startsWith("Bearer"));

    // Protocolo: initialize, notificação (202), lista de ferramentas só de leitura e sem corpo.
    let res = await rpc(made.key, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
    const init = (await res.json()) as { result: { protocolVersion: string; serverInfo: { name: string } } };
    assert.equal(init.result.protocolVersion, "2025-03-26");
    assert.equal(init.result.serverInfo.name, "fit-happens");
    assert.equal((await rpc(made.key, { jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
    res = await rpc(made.key, { jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = ((await res.json()) as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name);
    assert.deepEqual(tools.sort(), ["get_day", "get_favorite_meals", "get_food", "get_goals", "get_progress", "get_recipe", "get_settings", "get_streak", "search_foods", "search_my_items"]);
    assert.equal((await call(made.key, "add_diary_entry", { date: "2026-12-24", mealSlotId: "almoco", type: "quick", carbs: 10, fat: 0, protein: 0 })).isError, true, "chave sem permissão de escrita não escreve");
    res = await rpc(made.key, { jsonrpc: "2.0", id: 3, method: "naoexiste" });
    assert.equal(((await res.json()) as { error: { code: number } }).error.code, -32601);

    // Leitura: o dia lançado aparece, com totais; pelo endereço com a chave também; outra conta não vê nada.
    const day = await call(made.key, "get_day", { date: "2026-12-24" });
    assert.equal(day.isError, false);
    const dd = day.data as { total: { kcal: number }; meals: { meal: string; items: { name: string; grams: number }[] }[] };
    assert.ok(dd.total.kcal > 0);
    assert.ok(dd.meals.some((m) => m.items.length === 1 && m.items[0]!.grams === 100));
    assert.equal((await call(made.key, "get_day", { date: "2026-12-24" }, "path")).text, day.text);
    const bad = await call(made.key, "get_day", { date: "ontem" });
    assert.equal(bad.isError, true);
    const prog = await call(made.key, "get_progress", { from: "2026-12-20", to: "2026-12-26" });
    assert.equal(prog.isError, false);
    assert.equal((await call(made.key, "get_progress", { from: "2026-01-01", to: "2026-12-31" })).isError, true, "período longo demais");
    assert.equal((await call(made.key, "get_goals", {})).isError, false);
    assert.equal((await call(made.key, "get_body_logs", {})).isError, true, "sem permissão do corpo a ferramenta nem existe");
    // Último uso passa a existir depois da primeira chamada.
    const used = ((await (await routes.assistantKeys.GET(get(token))).json()) as { keys: { lastUsedAt: string | null }[] }).keys[0]!;
    assert.ok(used.lastUsedAt);

    // Outra conta, com a própria chave, não enxerga o diário desta.
    const mine2 = (await (await routes.assistantKeys.POST(json({ name: "Outra", validity: "none", includeBody: true }, other.token))).json()) as { key: string; record: { expiresAt: string | null } };
    assert.equal(mine2.record.expiresAt, null);
    const otherDay = (await call(mine2.key, "get_day", { date: "2026-12-24" })).data as { total: { kcal: number } };
    assert.equal(otherDay.total.kcal, 0);
    // Com dados do corpo liberados, a ferramenta aparece e nunca traz fotos.
    res = await rpc(mine2.key, { jsonrpc: "2.0", id: 2, method: "tools/list" });
    assert.ok(((await res.json()) as { result: { tools: { name: string }[] } }).result.tools.some((t) => t.name === "get_body_logs"));
    const body = await call(mine2.key, "get_body_logs", {});
    assert.equal(body.isError, false);
    assert.ok(!body.text.includes("photoId") && !body.text.includes("\"photos\""));

    // Chave com permissão de escrita: cria e edita, nunca exclui.
    const w = (await (await routes.assistantKeys.POST(json({ name: "Escrita", allowWrite: true }, token))).json()) as { key: string; record: { allowWrite: boolean } };
    assert.equal(w.record.allowWrite, true);
    const wtools = ((await (await rpc(w.key, { jsonrpc: "2.0", id: 2, method: "tools/list" })).json()) as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name);
    for (const n of ["add_diary_entry", "update_diary_entry", "create_food", "update_food", "create_recipe", "update_recipe", "save_favorite_meal", "save_day_note", "set_favorite", "update_settings"]) assert.ok(wtools.includes(n), n);
    for (const n of ["create_body_log", "update_body_log", "save_body_metric"]) assert.ok(!wtools.includes(n), `${n} exige dados do corpo`);
    assert.ok(!wtools.some((n) => /delete|remove/.test(n)));
    const cf = await call(w.key, "create_food", { name: "Pão MCP", per100g: { kcal: 250, carbsTotal: 50, fat: 2, protein: 8, fiber: 3, sodiumMg: 400 } });
    assert.equal(cf.isError, false, cf.text);
    const foodId = (cf.data as { id: string }).id;
    assert.equal((await call(w.key, "create_food", { name: "Ruim", per100g: { kcal: -1 } })).isError, true);
    assert.equal((await call(w.key, "update_food", { id: foodId, per100g: { kcal: 260, carbsTotal: 50, fat: 2, protein: 8, fiber: 3, sodiumMg: 410 } })).isError, false);
    const gf = (await call(w.key, "get_food", { id: foodId })).data as { per100g: { kcal: number; sodiumMg: number } };
    assert.deepEqual([gf.per100g.kcal, gf.per100g.sodiumMg], [260, 410]);
    const cr = await call(w.key, "create_recipe", { name: "Torrada MCP", servings: 2, ingredients: [{ type: "food", refId: foodId, grams: 100 }] });
    assert.equal(cr.isError, false, cr.text);
    const recipeId = (cr.data as { id: string }).id;
    assert.equal((await call(w.key, "update_recipe", { id: recipeId, servings: 4 })).isError, false);
    assert.equal(((await call(w.key, "get_recipe", { id: recipeId })).data as { servings: number }).servings, 4);
    const add = await call(w.key, "add_diary_entry", { date: "2026-12-25", mealSlotId: "almoco", type: "food", refId: foodId, grams: 50 });
    assert.equal(add.isError, false, add.text);
    const entryId = (add.data as { id: string }).id;
    assert.equal((await call(w.key, "update_diary_entry", { id: entryId, grams: 80 })).isError, false);
    const wd = (await call(w.key, "get_day", { date: "2026-12-25" })).data as { meals: { items: { id: string; grams: number; nutrients: { sodiumMg: number } }[] }[]; totalNutrients: { sodiumMg: number } };
    const item = wd.meals.flatMap((m) => m.items).find((i) => i.id === entryId)!;
    assert.equal(item.grams, 80);
    assert.equal(item.nutrients.sodiumMg, 328);
    assert.equal(wd.totalNutrients.sodiumMg, 328);
    const fm = await call(w.key, "save_favorite_meal", { name: "Lanche MCP", items: [{ type: "food", refId: foodId, grams: 80 }, { type: "recipe", refId: recipeId, grams: 60 }] });
    assert.equal(fm.isError, false, fm.text);
    const fid = (fm.data as { id: string }).id;
    assert.equal((await call(w.key, "save_favorite_meal", { id: fid, name: "Lanche novo" })).isError, false);
    assert.equal((await call(w.key, "save_favorite_meal", { name: "lanche novo", items: [{ type: "food", refId: foodId, grams: 10 }] })).isError, false, "mesmo nome substitui");
    const favs = ((await call(w.key, "get_favorite_meals", {})).data as { favoriteMeals: { id: string; name: string; items: unknown[] }[] }).favoriteMeals;
    assert.equal(favs.length, 1);
    assert.deepEqual([favs[0]!.id, favs[0]!.name, favs[0]!.items.length], [fid, "lanche novo", 1]);
    // Alterar uma favorita pelo MCP não apaga as refeições aplicáveis (nem os macros dos itens que não mudaram).
    const { id: favId, name: favName, items: favItems } = favs[0]!;
    const patched = await routes.settings.PATCH(json({ favoriteMeals: [{ id: favId, name: favName, items: favItems, mealIds: ["almoco"] }] }, token, "PATCH"));
    assert.equal(patched.status, 200, await patched.clone().text());
    assert.equal((await call(w.key, "save_favorite_meal", { id: fid, name: "Lanche renomeado" })).isError, false);
    assert.equal((await call(w.key, "save_favorite_meal", { name: "lanche renomeado", items: [{ type: "food", refId: foodId, grams: 20 }] })).isError, false);
    const kept = ((await call(w.key, "get_favorite_meals", {})).data as { favoriteMeals: { id: string; mealIds?: string[]; items: { carbs?: number }[] }[] }).favoriteMeals[0]!;
    assert.deepEqual(kept.mealIds, ["almoco"]);
    assert.equal(typeof kept.items[0]!.carbs, "number", "o MCP já grava os macros dos itens");
    assert.equal((await call(w.key, "update_diary_entry", { id: "naoexiste", grams: 5 })).isError, true);
    // Nota do dia, estrela, ajustes, favoritas por refeição, sequência.
    assert.equal((await call(w.key, "save_day_note", { date: "2026-12-25", text: "almocei fora" })).isError, false);
    assert.equal(((await call(w.key, "get_day", { date: "2026-12-25" })).data as { note: string }).note, "almocei fora");
    assert.equal((await call(w.key, "save_day_note", { date: "2026-12-25", text: "  " })).isError, true, "nota vazia apagaria: recusada");
    assert.equal(((await call(w.key, "get_day", { date: "2026-12-25" })).data as { note: string }).note, "almocei fora");
    assert.equal((await call(w.key, "set_favorite", { type: "food", refId: foodId, favorite: true })).isError, false);
    assert.deepEqual(((await call(w.key, "get_settings", {})).data as { favorites: string[] }).favorites, [foodId]);
    assert.equal((await call(w.key, "set_favorite", { type: "food", refId: "naoexiste", favorite: true })).isError, true);
    assert.equal((await call(w.key, "set_favorite", { type: "food", refId: foodId, favorite: false })).isError, false);
    assert.deepEqual(((await call(w.key, "get_settings", {})).data as { favorites: string[] }).favorites, []);
    assert.equal((await call(w.key, "update_settings", { theme: "light", macroView: "portion" })).isError, false);
    const st = (await call(w.key, "get_settings", {})).data as { theme: string; macroView: string };
    assert.deepEqual([st.theme, st.macroView], ["light", "portion"]);
    for (const bad of [{ mealSlots: [] }, { goals: {} }, { goalsFrom: "2026-01-01" }, { favoriteMeals: [] }, { theme: "neon" }]) assert.equal((await call(w.key, "update_settings", bad)).isError, true, JSON.stringify(bad));
    assert.equal((await call(w.key, "update_settings", { profile: { goal: "lose", sex: "male", age: 30, heightCm: 180, weightKg: 80, activity: "light" } })).isError, true, "perfil exige chave com corpo");
    assert.equal((await call(w.key, "save_favorite_meal", { id: fid, mealIds: ["nao-existe"] })).isError, true);
    assert.equal((await call(w.key, "save_favorite_meal", { id: fid, mealIds: ["almoco"] })).isError, false);
    assert.deepEqual(((await call(w.key, "get_favorite_meals", {})).data as { favoriteMeals: { mealIds?: string[] }[] }).favoriteMeals[0]!.mealIds, ["almoco"]);
    assert.equal((await call(w.key, "save_favorite_meal", { id: fid, name: "Outro nome" })).isError, false);
    assert.deepEqual(((await call(w.key, "get_favorite_meals", {})).data as { favoriteMeals: { mealIds?: string[] }[] }).favoriteMeals[0]!.mealIds, ["almoco"], "sem mealIds mantém");
    const sk = (await call(w.key, "get_streak", { today: "2026-12-25" })).data as { current: number; achievements: unknown[]; days?: unknown };
    assert.ok(typeof sk.current === "number" && Array.isArray(sk.achievements) && sk.days === undefined);

    // Corpo: só com chave de escrita e dados do corpo; fotos preservadas.
    const wb = (await (await routes.assistantKeys.POST(json({ name: "Corpo", allowWrite: true, includeBody: true }, token))).json()) as { key: string };
    const btools = ((await (await rpc(wb.key, { jsonrpc: "2.0", id: 2, method: "tools/list" })).json()) as { result: { tools: { name: string }[] } }).result.tools.map((t) => t.name);
    for (const n of ["create_body_log", "update_body_log", "save_body_metric", "get_body_logs"]) assert.ok(btools.includes(n), n);
    const metric = await call(wb.key, "save_body_metric", { label: "Cintura", unit: "cm" });
    assert.equal(metric.isError, false, metric.text);
    const mid = (metric.data as { id: string }).id;
    assert.equal((await call(wb.key, "save_body_metric", { label: "cintura", unit: "cm" })).isError, true, "nome repetido");
    assert.equal((await call(wb.key, "save_body_metric", { id: mid, label: "Cintura (umbigo)", unit: "cm" })).isError, false);
    const bl = await call(wb.key, "create_body_log", { date: "2026-12-26", weightKg: 80.5, custom: { [mid]: 90 }, note: "teste" });
    assert.equal(bl.isError, false, bl.text);
    const blId = (bl.data as { id: string }).id;
    assert.equal((await call(wb.key, "create_body_log", { date: "2026-12-26", weightKg: 81 })).isError, true, "um por dia");
    assert.equal((await call(wb.key, "create_body_log", { date: "2026-12-27", weightKg: 81, photos: [{ id: "x", pose: "front" }] })).isError, true, "sem fotos");
    assert.equal((await call(wb.key, "update_body_log", { id: blId, weightKg: 79.9 })).isError, false);
    assert.equal((await call(wb.key, "update_body_log", { id: blId, photos: [] })).isError, true);
    const logs = ((await call(wb.key, "get_body_logs", {})).data as { logs: { id: string; weightKg: number; note?: string; custom?: Record<string, number> }[] }).logs;
    const mine = logs.find((l) => l.id === blId)!;
    assert.deepEqual([mine.weightKg, mine.note, mine.custom?.[mid]], [79.9, "teste", 90], "campos não enviados ficam como estavam");
    assert.equal((await call(wb.key, "update_settings", { profile: { goal: "lose", sex: "male", age: 30, heightCm: 180, weightKg: 80, activity: "light" } })).isError, false);
    assert.equal((await call(w.key, "update_body_log", { id: blId, weightKg: 70 })).isError, true, "chave sem corpo não vê a ferramenta");
    // Outra conta não mexe no que não é dela.
    const ow = (await (await routes.assistantKeys.POST(json({ name: "Outra escrita", allowWrite: true }, other.token))).json()) as { key: string };
    assert.equal((await call(ow.key, "update_diary_entry", { id: entryId, grams: 5 })).isError, true);
    assert.equal((await call(ow.key, "update_food", { id: foodId, name: "Invadido" })).isError, true);

    // Vencida: para de valer na hora e some da lista.
    await d.collection("assistantKeys").updateOne({ _id: made.record._id as never }, { $set: { expiresAt: new Date(Date.now() - 1000).toISOString() } });
    assert.equal((await rpc(made.key, { jsonrpc: "2.0", id: 1, method: "ping" })).status, 401);
    assert.equal(((await (await routes.assistantKeys.GET(get(token))).json()) as { keys: unknown[] }).keys.length, 2);

    // Revogar: só o dono; vale na hora.
    r = await routes.assistantKeys.POST(json({ name: "Para revogar", validity: "90d" }, token));
    const rev = (await r.json()) as { key: string; record: { _id: string } };
    assert.equal((await rpc(rev.key, { jsonrpc: "2.0", id: 1, method: "ping" })).status, 200);
    assert.equal((await routes.assistantKey.DELETE(del(other.token), idParams(rev.record._id))).status, 404);
    assert.equal((await routes.assistantKey.DELETE(del(token), idParams(rev.record._id))).status, 204);
    assert.equal((await rpc(rev.key, { jsonrpc: "2.0", id: 1, method: "ping" })).status, 401);
    assert.equal((await routes.assistantKey.DELETE(del(token), idParams(rev.record._id))).status, 404);

    // Limite de chaves ativas por conta.
    for (let i = 0; i < 3; i++) assert.equal((await routes.assistantKeys.POST(json({ name: `k${i}` }, token))).status, 201);
    assert.equal((await routes.assistantKeys.POST(json({ name: "demais" }, token))).status, 409);
  });
  test("alterações feitas sem conexão: conflito entre aparelhos (cabeçalhos opcionais)", async () => {
    const { token } = await login("google-conflito", "conflito@example.com");
    const r0 = await routes.diary.POST(json({ date: "2026-12-10", mealSlotId: "almoco", refId: "taco:3", grams: 150 }, token));
    const { entry } = (await r0.json()) as { entry: Entry };
    const offline = (body: unknown, at: number, base: unknown) => {
      const req = json(body, token, "PATCH");
      req.headers.set("x-changed-at", String(at));
      req.headers.set("x-base", encodeURIComponent(JSON.stringify(base)));
      return routes.entry.PATCH(req, idParams(entry._id));
    };
    const read = async (r: Response) => (await r.json()) as { entry: Entry; conflict?: { winner: string; fields: { key: string; mine: unknown; theirs: unknown }[] } };

    // Aparelho sem conexão fez a alteração às 10:00; o outro aparelho mudou a quantidade para 180 depois.
    const offlineAt = Date.now() - 60_000;
    assert.equal((await routes.entry.PATCH(json({ grams: 180 }, token, "PATCH"), idParams(entry._id))).status, 200);

    // Sem cabeçalhos (app antigo): vale a última a chegar, como sempre.
    let r = await routes.entry.PATCH(json({ grams: 170 }, token, "PATCH"), idParams(entry._id));
    assert.equal((await read(r)).entry.grams, 170);
    assert.equal((await read(await routes.entry.PATCH(json({ grams: 180 }, token, "PATCH"), idParams(entry._id)))).conflict, undefined);

    // Campo mudado em outro aparelho depois da alteração: vale o outro, e o campo não é gravado.
    let body = await read(await offline({ grams: 200 }, offlineAt, { grams: 150 }));
    assert.equal(body.conflict?.winner, "theirs");
    assert.deepEqual(body.conflict?.fields, [{ key: "grams", mine: 200, theirs: 180 }]);
    assert.equal(body.entry.grams, 180);

    // Alteração mais nova que a do outro aparelho: grava a sua e avisa.
    body = await read(await offline({ grams: 210 }, Date.now() + 60_000, { grams: 150 }));
    assert.equal(body.conflict?.winner, "mine");
    assert.equal(body.entry.grams, 210);

    // Campos diferentes não conflitam: grava só o que o outro aparelho não tocou.
    body = await read(await offline({ mealSlotId: "jantar" }, offlineAt, { mealSlotId: "almoco" }));
    assert.equal(body.conflict, undefined);
    assert.equal(body.entry.mealSlotId, "jantar");

    // Nota do dia: o mesmo critério, com o texto de antes como base.
    const note = (text: string, at: number, base: string) => {
      const req = json({ date: "2026-12-10", text }, token, "PUT");
      req.headers.set("x-changed-at", String(at));
      req.headers.set("x-base", encodeURIComponent(JSON.stringify({ text: textFingerprint(base) })));
      return routes.note.PUT(req);
    };
    await routes.note.PUT(json({ date: "2026-12-10", text: "do outro aparelho" }, token, "PUT"));
    let n = (await (await note("minha nota", offlineAt, "")).json()) as { note: string; conflict?: { winner: string; theirs: string } };
    assert.equal(n.conflict?.winner, "theirs");
    assert.equal(n.note, "do outro aparelho");
    n = (await (await note("minha nota", Date.now() + 60_000, "")).json()) as typeof n;
    assert.equal(n.conflict?.winner, "mine");
    assert.equal(n.note, "minha nota");
  });
});
