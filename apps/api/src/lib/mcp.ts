import type { Db } from "mongodb";
import { z } from "zod";
import { BODY_FIELD_KEYS, goalsAt, scaleNutrients, sumNutrients, type FavoriteMeal, type FavoriteMealItem, type Nutrients } from "@fit-happens/shared";
import type { AssistantAuth } from "./assistantKeys.ts";
import { createEntry, getNote, listEntries, saveNote, updateEntry } from "./diary.ts";
import { getVisibleFood, searchFoods } from "./foods.ts";
import { HttpError } from "./http.ts";
import { updateSettings } from "./settings.ts";
import { createBodyLog, getBodyLog, listBodyLogs, updateBodyLog } from "./body.ts";
import { getStreak } from "./streak.ts";
import { createFood, listMyFoods, updateFood } from "./myFoods.ts";
import { daysBetween, getProgress } from "./progress.ts";
import { createRecipe, getRecipe, listRecipes, recipeSnapshot, updateRecipe } from "./recipes.ts";
import { bodyLogInput, entryPatch, foodPatch, isoDate, newEntry, newFood, newRecipe, recipePatch, settingsPatch } from "./schemas.ts";
import { getUser } from "./users.ts";

/**
 * Servidor MCP (Model Context Protocol) do Fit Happens.
 * Protocolo mínimo por HTTP, sem estado: JSON-RPC 2.0 em POST, resposta em JSON.
 * Tudo vale só para a conta dona da chave (`auth.userId`). As ferramentas de escrita (marcadas `write`)
 * só existem para chaves criadas com permissão de alterar, e só criam ou editam: nenhuma exclui nada.
 */

export const MCP_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_RANGE_DAYS = 92;

const round = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? null : Math.round(n * 10 ** d) / 10 ** d);
/** Todos os nutrientes (macros e micronutrientes) que existem, sem os vazios. */
const fullNutrients = (n: Nutrients) =>
  Object.fromEntries(Object.entries(n).filter(([, v]) => typeof v === "number" && Number.isFinite(v)).map(([k, v]) => [k, round(v as number, 2)]));
const macros = (n: Pick<Nutrients, "kcal" | "carbsTotal" | "fat" | "protein">) => ({
  kcal: round(n.kcal, 0),
  carbsG: round(n.carbsTotal),
  fatG: round(n.fat),
  proteinG: round(n.protein),
});

class ToolError extends Error {}

interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** Só aparece se a chave permite dados do corpo. */
  body?: boolean;
  /** Só aparece se a chave permite alterar dados (criar e editar; nunca excluir). */
  write?: boolean;
  run(db: Db, auth: AssistantAuth, args: unknown): Promise<unknown>;
}

const dateProp = { type: "string", description: "Data no formato AAAA-MM-DD" };

const TOOLS: Tool[] = [
  {
    name: "get_day",
    description: "Diário de um dia: refeições (com id) e cada item (id do lançamento, nome, gramas, calorias, macros e micronutrientes), totais, metas do dia e a nota do dia.",
    inputSchema: { type: "object", properties: { date: dateProp }, required: ["date"], additionalProperties: false },
    async run(db, auth, args) {
      const { date } = z.object({ date: isoDate }).parse(args);
      const user = await getUser(db, auth.userId);
      if (!user) throw new ToolError("Conta não encontrada");
      const [entries, note] = await Promise.all([listEntries(db, auth.userId, date), getNote(db, auth.userId, date)]);
      const all: Nutrients[] = [];
      const meals = [...user.settings.mealSlots]
        .sort((a, b) => a.order - b.order)
        .map((slot) => {
          const items = entries
            .filter((e) => e.mealSlotId === slot.id)
            .map((e) => {
              const n = scaleNutrients(e.snapshot.per100g, e.grams);
              all.push(n);
              return { id: e._id, type: e.type, refId: e.refId, name: e.snapshot.name, grams: round(e.grams), ...macros(n), nutrients: fullNutrients(n) };
            });
          return { meal: slot.name, mealId: slot.id, items };
        });
      const total = sumNutrients(all);
      const g = goalsAt(user.settings, date).goals;
      return { date, meals, total: macros(total), totalNutrients: fullNutrients(total), goals: g, note: note?.text ?? "" };
    },
  },
  {
    name: "get_progress",
    description: `Totais por dia (ou média por semana/mês) entre duas datas, com a meta de cada linha e o resumo do período. Máximo de ${MAX_RANGE_DAYS} dias por chamada.`,
    inputSchema: {
      type: "object",
      properties: { from: dateProp, to: dateProp, group: { type: "string", enum: ["day", "week", "month"], description: "Padrão: day" } },
      required: ["from", "to"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const q = z.object({ from: isoDate, to: isoDate, group: z.enum(["day", "week", "month"]).default("day") }).parse(args);
      if (q.from > q.to) throw new ToolError("A data inicial deve ser antes da final");
      if (daysBetween(q.from, q.to) > MAX_RANGE_DAYS) throw new ToolError(`Período longo demais: no máximo ${MAX_RANGE_DAYS} dias por chamada`);
      return getProgress(db, auth.userId, q);
    },
  },
  {
    name: "get_goals",
    description: "Metas de calorias e macros (e por refeição) que valiam numa data.",
    inputSchema: { type: "object", properties: { date: dateProp }, additionalProperties: false },
    async run(db, auth, args) {
      const { date } = z.object({ date: isoDate.optional() }).parse(args ?? {});
      const user = await getUser(db, auth.userId);
      if (!user) throw new ToolError("Conta não encontrada");
      const day = date ?? new Date().toISOString().slice(0, 10);
      return { date: day, ...goalsAt(user.settings, day) };
    },
  },
  {
    name: "search_my_items",
    description: "Procura nos alimentos e receitas que a pessoa criou. Devolve id, calorias e macros por 100 g e todos os nutrientes (micronutrientes) por 100 g em `nutrients`.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Parte do nome ou da marca" }, limit: { type: "integer", minimum: 1, maximum: 30 } },
      required: ["query"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const { query, limit } = z.object({ query: z.string().trim().min(1).max(80), limit: z.number().int().min(1).max(30).default(15) }).parse(args);
      const [foods, recipes] = await Promise.all([listMyFoods(db, auth.userId, query), listRecipes(db, auth.userId, query)]);
      const items = [
        ...foods.map((f) => ({ id: f._id, type: "alimento", name: f.name, brand: f.brand ?? null, per100g: macros(f.per100g), nutrients: fullNutrients(f.per100g) })),
        ...recipes.map((r) => ({ id: r._id, type: "receita", name: r.name, brand: null, per100g: macros(r.per100g), nutrients: fullNutrients(r.per100g) })),
      ].slice(0, limit);
      return { query, items };
    },
  },
  {
    name: "get_body_logs",
    description: "Registros do corpo (id, peso, composição e medidas, inclusive as personalizadas), do mais novo ao mais antigo. Nunca inclui fotos.",
    body: true,
    inputSchema: { type: "object", properties: { from: dateProp, to: dateProp }, additionalProperties: false },
    async run(db, auth, args) {
      const { from, to } = z.object({ from: isoDate.optional(), to: isoDate.optional() }).parse(args ?? {});
      const logs = (await listBodyLogs(db, auth.userId)).filter((l) => (!from || l.date >= from) && (!to || l.date <= to)).slice(0, 120);
      return {
        logs: logs.map(({ _id, ownerId, photos, createdAt, updatedAt, ...rest }) => ({ id: _id, ...rest, hasPhotos: photos.length > 0 })),
      };
    },
  },

  {
    name: "get_streak",
    description: "Sequência de dias registrados (atual e recorde), dias do mês e conquistas (com nível, tema e se já foram ganhas). `today` é o dia de hoje (AAAA-MM-DD); sem ele, usa a data do servidor.",
    inputSchema: { type: "object", properties: { today: dateProp }, additionalProperties: false },
    async run(db, auth, args) {
      const { today } = z.object({ today: isoDate.optional() }).parse(args ?? {});
      const { days, ...rest } = await getStreak(db, auth.userId, today ?? new Date().toISOString().slice(0, 10));
      return { ...rest, daysLoggedLast400: days.length };
    },
  },
  {
    name: "get_settings",
    description: "Ajustes da conta que o assistente pode ver: visões de macros, carboidrato, tema, idioma, macros nos itens, refeições do dia (id e nome), medidas personalizadas do corpo e ids dos favoritos (estrela). Perfil do corpo só em chave com dados do corpo.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run(db, auth) {
      const user = await getUser(db, auth.userId);
      if (!user) throw new ToolError("Conta não encontrada");
      const s = user.settings;
      return {
        carbDisplay: s.carbDisplay, macroView: s.macroView ?? "remaining", mealMacroView: s.mealMacroView ?? null, progressMacroView: s.progressMacroView ?? null,
        theme: s.theme, locale: s.locale, showItemMacros: s.showItemMacros ?? true,
        meals: [...s.mealSlots].sort((a, b) => a.order - b.order).map((m) => ({ id: m.id, name: m.name })),
        bodyMetrics: s.bodyMetrics ?? [], favorites: s.favorites ?? [],
        ...(auth.includeBody ? { profile: s.profile ?? null } : {}),
      };
    },
  },
  {
    name: "save_day_note",
    write: true,
    description: "Escreve ou substitui a nota do dia (texto não vazio, até o limite do app). Para acrescentar, leia a nota no get_day e envie o texto completo. Não apaga notas.",
    inputSchema: { type: "object", properties: { date: dateProp, text: { type: "string" } }, required: ["date", "text"], additionalProperties: false },
    async run(db, auth, args) {
      const { date, text } = z.object({ date: isoDate, text: z.string().trim().min(1, "A nota não pode ficar vazia (este acesso não apaga)").max(4000) }).strict().parse(args);
      await saveNote(db, auth.userId, date, text);
      return { date, text };
    },
  },
  {
    name: "create_body_log",
    write: true,
    body: true,
    description: "Cria o registro do corpo de um dia (um por dia): date, weightKg e, se houver, exam (\"weight\", \"bioimpedance\" ou \"dexa\") com bodyFatPct, leanMassKg, fatMassKg, muscleMassKg, boneMassKg, visceralFat, waterPct; custom = { idDaMedida: valor } para medidas personalizadas (ids em get_settings); note. Sem fotos.",
    inputSchema: {
      type: "object",
      properties: {
        date: dateProp, weightKg: { type: "number" }, exam: { type: "string", enum: ["weight", "bioimpedance", "dexa"] },
        bodyFatPct: { type: "number" }, leanMassKg: { type: "number" }, fatMassKg: { type: "number" }, muscleMassKg: { type: "number" },
        boneMassKg: { type: "number" }, visceralFat: { type: "number" }, waterPct: { type: "number" },
        custom: { type: "object", additionalProperties: { type: "number" } }, note: { type: "string" },
      },
      required: ["date", "weightKg"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      if (args && typeof args === "object" && "photos" in args) throw new ToolError("Fotos não podem ser enviadas por este acesso");
      const input = bodyLogInput.parse({ ...(args as object), photos: [] });
      const log = await createBodyLog(db, auth.userId, input);
      return { id: log._id, date: log.date, weightKg: log.weightKg };
    },
  },
  {
    name: "update_body_log",
    write: true,
    body: true,
    description: "Altera um registro do corpo (id do get_body_logs): só os campos enviados mudam; as fotos do registro ficam como estão. Mesmos campos do create_body_log.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" }, date: dateProp, weightKg: { type: "number" }, exam: { type: "string", enum: ["weight", "bioimpedance", "dexa"] },
        bodyFatPct: { type: "number" }, leanMassKg: { type: "number" }, fatMassKg: { type: "number" }, muscleMassKg: { type: "number" },
        boneMassKg: { type: "number" }, visceralFat: { type: "number" }, waterPct: { type: "number" },
        custom: { type: "object", additionalProperties: { type: "number" }, description: "Substitui as medidas personalizadas do registro" }, note: { type: "string" },
      },
      required: ["id"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const { id, ...rest } = z.object({ id: z.string().min(1).max(100) }).passthrough().parse(args);
      if ("photos" in rest) throw new ToolError("Fotos não podem ser alteradas por este acesso");
      const cur = await getBodyLog(db, auth.userId, id);
      const base: Record<string, unknown> = { date: cur.date, weightKg: cur.weightKg, exam: cur.exam, photos: cur.photos };
      for (const k of BODY_FIELD_KEYS) if (cur[k] != null) base[k] = cur[k];
      if (cur.custom) base.custom = cur.custom;
      if (cur.note) base.note = cur.note;
      const log = await updateBodyLog(db, auth.userId, id, bodyLogInput.parse({ ...base, ...rest }));
      return { id: log._id, date: log.date, weightKg: log.weightKg };
    },
  },
  {
    name: "save_body_metric",
    write: true,
    body: true,
    description: "Cria uma medida personalizada do corpo (label e unit, ex.: \"Cintura\", \"cm\") ou, com `id`, renomeia/muda a unidade de uma existente. Nunca remove medidas.",
    inputSchema: { type: "object", properties: { id: { type: "string" }, label: { type: "string" }, unit: { type: "string" } }, required: ["label"], additionalProperties: false },
    async run(db, auth, args) {
      const q = z.object({ id: z.string().min(1).max(40).optional(), label: z.string().trim().min(1).max(30), unit: z.string().trim().max(10).default("") }).strict().parse(args);
      const user = await getUser(db, auth.userId);
      if (!user) throw new ToolError("Conta não encontrada");
      const cur = user.settings.bodyMetrics ?? [];
      if (q.id && !cur.some((m) => m.id === q.id)) throw new ToolError("Medida não encontrada");
      const id = q.id ?? `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const next = q.id ? cur.map((m) => (m.id === id ? { id, label: q.label, unit: q.unit } : m)) : [...cur, { id, label: q.label, unit: q.unit }];
      const { bodyMetrics } = settingsPatch.pick({ bodyMetrics: true }).parse({ bodyMetrics: next });
      await updateSettings(db, auth.userId, { bodyMetrics });
      return { id, label: q.label, unit: q.unit };
    },
  },
  {
    name: "set_favorite",
    write: true,
    description: "Marca ou desmarca a estrela de um alimento ou receita (refId = id; favorite true ou false). Não exclui o item.",
    inputSchema: { type: "object", properties: { type: { type: "string", enum: ["food", "recipe"] }, refId: { type: "string" }, favorite: { type: "boolean" } }, required: ["type", "refId", "favorite"], additionalProperties: false },
    async run(db, auth, args) {
      const q = z.object({ type: z.enum(["food", "recipe"]), refId: z.string().min(1).max(100), favorite: z.boolean() }).strict().parse(args);
      if (q.type === "food" ? !(await getVisibleFood(db, auth.userId, q.refId)) : !(await getRecipe(db, auth.userId, q.refId).catch(() => null))) throw new ToolError("Item não encontrado");
      const user = await getUser(db, auth.userId);
      if (!user) throw new ToolError("Conta não encontrada");
      const cur = user.settings.favorites ?? [];
      const has = cur.includes(q.refId);
      if (q.favorite === has) return { refId: q.refId, favorite: has };
      if (q.favorite && cur.length >= 2000) throw new ToolError("Limite de favoritos atingido");
      await updateSettings(db, auth.userId, { favorites: q.favorite ? [...cur, q.refId] : cur.filter((x) => x !== q.refId) });
      return { refId: q.refId, favorite: q.favorite };
    },
  },
  {
    name: "update_settings",
    write: true,
    description: "Altera ajustes simples: carbDisplay (\"total\"|\"net\"), macroView, mealMacroView e progressMacroView (\"remaining\"|\"portion\"), theme (\"dark\"|\"light\"|\"system\"), locale (\"pt-BR\"|\"en\"), showItemMacros (boolean) e, em chave com dados do corpo, profile. Não mexe em metas nem nas refeições do dia.",
    inputSchema: {
      type: "object",
      properties: {
        carbDisplay: { type: "string", enum: ["total", "net"] }, macroView: { type: "string", enum: ["remaining", "portion"] },
        mealMacroView: { type: "string", enum: ["remaining", "portion"] }, progressMacroView: { type: "string", enum: ["remaining", "portion"] },
        theme: { type: "string", enum: ["dark", "light", "system"] }, locale: { type: "string", enum: ["pt-BR", "en"] },
        showItemMacros: { type: "boolean" },
        profile: { type: "object", description: "goal (lose|maintain|gain), sex (male|female), age, heightCm, weightKg, activity (sedentary|light|moderate|active|veryActive)" },
      },
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const shape = settingsPatch.pick({ carbDisplay: true, macroView: true, mealMacroView: true, progressMacroView: true, theme: true, locale: true, showItemMacros: true, profile: true }).strict();
      const patch = shape.parse(args ?? {});
      if (patch.profile && !auth.includeBody) throw new ToolError("O perfil do corpo precisa de uma chave com dados do corpo");
      await updateSettings(db, auth.userId, patch);
      return { updated: Object.keys(patch) };
    },
  },
  {
    name: "search_foods",
    description: "Procura em todos os alimentos que a pessoa pode usar (tabelas TACO/TBCA, produtos e os dela). Devolve id, fonte, porções e todos os nutrientes por 100 g. Use o id para lançar no diário.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Parte do nome ou da marca" }, limit: { type: "integer", minimum: 1, maximum: 30 } },
      required: ["query"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const { query, limit } = z.object({ query: z.string().trim().min(1).max(80), limit: z.number().int().min(1).max(30).default(10) }).parse(args);
      const foods = await searchFoods(db, auth.userId, query, limit);
      return { query, foods: foods.map((f) => ({ id: f._id, name: f.name, brand: f.brand ?? null, source: f.source, mine: f.ownerId === auth.userId, servings: f.servings, per100g: macros(f.per100g), nutrients: fullNutrients(f.per100g) })) };
    },
  },
  {
    name: "get_food",
    description: "Um alimento pelo id, com porções e todos os nutrientes (macros e micronutrientes) por 100 g.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
    async run(db, auth, args) {
      const { id } = z.object({ id: z.string().min(1).max(100) }).parse(args);
      const f = await getVisibleFood(db, auth.userId, id);
      if (!f) throw new ToolError("Alimento não encontrado");
      return {
        id: f._id, name: f.name, brand: f.brand ?? null, barcode: f.barcode ?? null, source: f.source, mine: f.ownerId === auth.userId,
        servings: f.servings, defaultServing: f.defaultServing ?? null, referenceGrams: f.referenceGrams ?? null, quality: f.quality ?? null,
        per100g: fullNutrients(f.per100g),
      };
    },
  },
  {
    name: "get_recipe",
    description: "Uma receita pelo id: ingredientes (com gramas), porções, peso pronto e todos os nutrientes por 100 g da receita pronta.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
    async run(db, auth, args) {
      const { id } = z.object({ id: z.string().min(1).max(100) }).parse(args);
      const r = await getRecipe(db, auth.userId, id);
      return {
        id: r._id, name: r.name, description: r.description ?? null, servings: r.servings, servingGrams: round(r.servingGrams), totalWeightG: round(r.totalWeightG), cookedWeightG: r.cookedWeightG ?? null,
        ingredients: r.ingredients.map((i) => ({ type: i.type, refId: i.refId, name: i.name, grams: i.grams, per100g: macros(i.per100g), nutrients: fullNutrients(i.per100g) })),
        per100g: fullNutrients(r.per100g),
      };
    },
  },
  {
    name: "get_favorite_meals",
    description: "Refeições favoritas salvas: id, nome, refeições aplicáveis (mealIds; vazio = qualquer) e itens (tipo, id, nome, gramas, calorias e macros).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async run(db, auth) {
      const user = await getUser(db, auth.userId);
      if (!user) throw new ToolError("Conta não encontrada");
      return { favoriteMeals: (user.settings.favoriteMeals ?? []).map((m) => ({ ...m, kcal: m.items.reduce((t, i) => t + i.kcal, 0) })) };
    },
  },
  {
    name: "add_diary_entry",
    write: true,
    description:
      "Lança no diário um alimento ou receita (type \"food\" ou \"recipe\", refId = id, grams) ou uma adição rápida (type \"quick\" com carbs, fat, protein em gramas e name opcional), numa data e refeição (mealSlotId = mealId do get_day). Para receita, `ingredients` opcional ajusta só este lançamento.",
    inputSchema: {
      type: "object",
      properties: {
        date: dateProp,
        mealSlotId: { type: "string", description: "Id da refeição (mealId do get_day)" },
        type: { type: "string", enum: ["food", "recipe", "quick"] },
        refId: { type: "string" },
        grams: { type: "number" },
        serving: { type: "object", properties: { name: { type: "string" }, quantity: { type: "number" } }, required: ["name", "quantity"] },
        ingredients: { type: "array", items: { type: "object", properties: { type: { type: "string", enum: ["food", "recipe"] }, refId: { type: "string" }, grams: { type: "number" } }, required: ["type", "refId", "grams"] } },
        name: { type: "string" },
        carbs: { type: "number" },
        fat: { type: "number" },
        protein: { type: "number" },
        alcohol: { type: "number" },
      },
      required: ["date", "mealSlotId", "type"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const input = newEntry.parse(args);
      const e = await createEntry(db, auth.userId, input);
      return { id: e._id, date: e.date, mealSlotId: e.mealSlotId, name: e.snapshot.name, grams: round(e.grams), ...macros(scaleNutrients(e.snapshot.per100g, e.grams)) };
    },
  },
  {
    name: "update_diary_entry",
    write: true,
    description: "Altera um lançamento do diário (id do get_day): gramas, porção (null remove), data, refeição (mealSlotId), ingredientes só deste lançamento (receita) ou, na adição rápida, name, carbs, fat, protein e alcohol. Não exclui.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        grams: { type: "number" },
        serving: { type: ["object", "null"], properties: { name: { type: "string" }, quantity: { type: "number" } } },
        date: dateProp,
        mealSlotId: { type: "string" },
        ingredients: { type: "array", items: { type: "object", properties: { type: { type: "string", enum: ["food", "recipe"] }, refId: { type: "string" }, grams: { type: "number" } }, required: ["type", "refId", "grams"] } },
        name: { type: "string" },
        carbs: { type: "number" },
        fat: { type: "number" },
        protein: { type: "number" },
        alcohol: { type: "number" },
      },
      required: ["id"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const { id, ...rest } = z.object({ id: z.string().min(1).max(100) }).passthrough().parse(args);
      const patch = entryPatch.parse(rest);
      const e = await updateEntry(db, auth.userId, id, patch);
      return { id: e._id, date: e.date, mealSlotId: e.mealSlotId, name: e.snapshot.name, grams: round(e.grams), ...macros(scaleNutrients(e.snapshot.per100g, e.grams)) };
    },
  },
  {
    name: "create_food",
    write: true,
    description: "Cria um alimento da pessoa. `per100g` leva os nutrientes por 100 g: kcal, carbsTotal, fat, protein, fiber (obrigatórios; fiber pode ser null) e, se souber, sugars, addedSugars, saturatedFat, transFat, monounsaturatedFat, polyunsaturatedFat, cholesterolMg, sodiumMg, potassiumMg, calciumMg, ironMg, vitaminAMcg, vitaminCMg, vitaminDMcg.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        brand: { type: ["string", "null"] },
        barcode: { type: ["string", "null"], description: "8 a 14 dígitos" },
        per100g: { type: "object" },
        servings: { type: "array", items: { type: "object", properties: { name: { type: "string" }, grams: { type: "number" } }, required: ["name", "grams"] } },
        defaultServing: { type: ["string", "null"] },
        referenceGrams: { type: ["number", "null"] },
      },
      required: ["name", "per100g"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const { linkEntryId: _l, clientId: _c, copiedFrom: _f, quality: _q, ...schemaShape } = newFood.shape;
      const input = z.object(schemaShape).strict().parse(args);
      const f = await createFood(db, auth.userId, input);
      return { id: f._id, name: f.name, per100g: macros(f.per100g) };
    },
  },
  {
    name: "update_food",
    write: true,
    description: "Altera um alimento da pessoa (só os campos enviados; null remove brand, barcode, referenceGrams ou defaultServing). Mesmos campos do create_food. Lançamentos antigos mantêm a cópia que já tinham.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        brand: { type: ["string", "null"] },
        barcode: { type: ["string", "null"] },
        per100g: { type: "object" },
        servings: { type: "array", items: { type: "object", properties: { name: { type: "string" }, grams: { type: "number" } }, required: ["name", "grams"] } },
        defaultServing: { type: ["string", "null"] },
        referenceGrams: { type: ["number", "null"] },
      },
      required: ["id"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const { id, ...rest } = z.object({ id: z.string().min(1).max(100) }).passthrough().parse(args);
      const { quality: _q, ...shape } = foodPatch.shape;
      const patch = z.object(shape).strict().parse(rest);
      const f = await updateFood(db, auth.userId, id, patch);
      return { id: f._id, name: f.name, per100g: macros(f.per100g) };
    },
  },
  {
    name: "create_recipe",
    write: true,
    description: "Cria uma receita: ingredients [{ type \"food\"|\"recipe\", refId, grams }], servings (número de porções) e, se quiser, description e cookedWeightG (peso da receita inteira pronta).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        description: { type: ["string", "null"] },
        ingredients: { type: "array", items: { type: "object", properties: { type: { type: "string", enum: ["food", "recipe"] }, refId: { type: "string" }, grams: { type: "number" } }, required: ["type", "refId", "grams"] } },
        servings: { type: "number" },
        cookedWeightG: { type: ["number", "null"] },
      },
      required: ["name", "ingredients", "servings"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const { linkEntryId: _l, clientId: _c, copiedFrom: _f, ...shape } = newRecipe.shape;
      const input = z.object(shape).strict().parse(args);
      const r = await createRecipe(db, auth.userId, input);
      return { id: r._id, name: r.name, servingGrams: round(r.servingGrams), per100g: macros(r.per100g) };
    },
  },
  {
    name: "update_recipe",
    write: true,
    description: "Altera uma receita da pessoa (só os campos enviados; ingredients substitui a lista inteira; null remove description e cookedWeightG). Lançamentos antigos mantêm a cópia que já tinham e aparecem como Personalizado se diferirem.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        description: { type: ["string", "null"] },
        ingredients: { type: "array", items: { type: "object", properties: { type: { type: "string", enum: ["food", "recipe"] }, refId: { type: "string" }, grams: { type: "number" } }, required: ["type", "refId", "grams"] } },
        servings: { type: "number" },
        cookedWeightG: { type: ["number", "null"] },
      },
      required: ["id"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const { id, ...rest } = z.object({ id: z.string().min(1).max(100) }).passthrough().parse(args);
      const patch = recipePatch.parse(rest);
      const r = await updateRecipe(db, auth.userId, id, patch);
      return { id: r._id, name: r.name, servingGrams: round(r.servingGrams), per100g: macros(r.per100g) };
    },
  },
  {
    name: "save_favorite_meal",
    write: true,
    description:
      "Cria ou altera uma refeição favorita. Sem `id`: cria (se já existe uma com o mesmo nome, ela é substituída). Com `id`: altera nome e/ou itens (items substitui a lista inteira). Cada item: { type \"food\"|\"recipe\", refId, grams, serving? }; nome e calorias são calculados aqui. Nunca exclui favoritas.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        name: { type: "string" },
        mealIds: { type: "array", items: { type: "string" }, description: "Ids das refeições (mealId do get_day) em que a favorita é sugerida; lista vazia = qualquer refeição. Sem este campo, mantém o que já estava." },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              type: { type: "string", enum: ["food", "recipe"] },
              refId: { type: "string" },
              grams: { type: "number" },
              serving: { type: "object", properties: { name: { type: "string" }, quantity: { type: "number" } }, required: ["name", "quantity"] },
            },
            required: ["type", "refId", "grams"],
          },
        },
      },
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const q = z
        .object({
          id: z.string().min(1).max(40).optional(),
          name: z.string().trim().min(1).max(60).optional(),
          mealIds: z.array(z.string().min(1).max(100)).max(30).optional(),
          items: z
            .array(
              z
                .object({
                  type: z.enum(["food", "recipe"]),
                  refId: z.string().min(1).max(100),
                  grams: z.number().positive().max(10000),
                  serving: z.object({ name: z.string().trim().min(1).max(60), quantity: z.number().positive().max(1000) }).strict().optional(),
                })
                .strict(),
            )
            .min(1)
            .max(50)
            .optional(),
        })
        .strict()
        .parse(args);
      const user = await getUser(db, auth.userId);
      if (!user) throw new ToolError("Conta não encontrada");
      const current: FavoriteMeal[] = user.settings.favoriteMeals ?? [];
      const found = q.id ? current.find((m) => m.id === q.id) : undefined;
      if (q.id && !found) throw new ToolError("Refeição favorita não encontrada");
      const name = q.name ?? found?.name;
      if (!name) throw new ToolError("Informe o nome da refeição favorita");
      const sameName = current.find((m) => m.id !== found?.id && m.name.trim().toLowerCase() === name.trim().toLowerCase());
      if (found && sameName) throw new ToolError("Já existe outra refeição favorita com esse nome");
      let items: FavoriteMealItem[];
      if (q.items) {
        items = [];
        for (const i of q.items) {
          const base = i.type === "food" ? await getVisibleFood(db, auth.userId, i.refId) : await recipeSnapshot(db, auth.userId, i.refId);
          if (!base) throw new ToolError(`Alimento não encontrado: ${i.refId}`);
          const label = "brand" in base && base.brand ? `${base.name} (${base.brand})` : base.name;
          items.push({ type: i.type, refId: i.refId, name: label, grams: i.grams, ...(i.serving ? { serving: i.serving } : {}), ...favoriteNutrients(scaleNutrients(base.per100g, i.grams)) });
        }
      } else if (found) items = found.items; // sem "items": mantém os itens salvos, com macros
      else throw new ToolError("Informe os itens da refeição favorita");
      const target = found ?? sameName;
      if (q.mealIds) {
        const known = new Set(user.settings.mealSlots.map((m) => m.id));
        const bad = q.mealIds.find((m) => !known.has(m));
        if (bad) throw new ToolError(`Refeição não encontrada: ${bad}`);
      }
      const mealIds = q.mealIds ? [...new Set(q.mealIds)] : target?.mealIds;
      const meal: FavoriteMeal = { id: target?.id ?? `fm${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: name.trim(), items, ...(mealIds?.length ? { mealIds } : {}) };
      if (!target && current.length >= 100) throw new ToolError("Limite de 100 refeições favoritas");
      await updateSettings(db, auth.userId, { favoriteMeals: target ? current.map((m) => (m.id === target.id ? meal : m)) : [...current, meal] });
      return { id: meal.id, name: meal.name, items: meal.items.length, kcal: meal.items.reduce((t, i) => t + i.kcal, 0), replaced: !!target };
    },
  },
];

/** kcal e macros de um item da favorita (macros arredondados a 0,1 g). */
const favoriteNutrients = (n: Nutrients) => ({
  kcal: Math.round(n.kcal),
  carbs: Math.round(n.carbsTotal * 10) / 10,
  fat: Math.round(n.fat * 10) / 10,
  protein: Math.round(n.protein * 10) / 10,
});

const visibleTools = (auth: AssistantAuth) => TOOLS.filter((t) => (!t.body || auth.includeBody) && (!t.write || auth.allowWrite));

interface RpcRequest {
  jsonrpc?: unknown;
  id?: string | number | null;
  method?: unknown;
  params?: Record<string, unknown>;
}

const ok = (id: RpcRequest["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: RpcRequest["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Responde uma mensagem JSON-RPC; `null` para notificações (sem resposta). */
export async function handleMcpMessage(db: Db, auth: AssistantAuth, msg: unknown): Promise<object | null> {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return fail(null, -32600, "Requisição inválida");
  const req = msg as RpcRequest;
  if (req.jsonrpc !== "2.0" || typeof req.method !== "string") return fail(req.id, -32600, "Requisição inválida");
  const isNotification = req.id === undefined;

  switch (req.method) {
    case "initialize": {
      const asked = typeof req.params?.protocolVersion === "string" ? req.params.protocolVersion : "";
      return ok(req.id, {
        protocolVersion: MCP_VERSIONS.includes(asked) ? asked : MCP_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "fit-happens", version: "1.1.0" },
        instructions: `Diário alimentar da pessoa dona da chave. ${auth.allowWrite ? "Pode ler e também criar e editar lançamentos, alimentos, receitas e refeições favoritas; nenhuma ferramenta exclui nada." : "Somente leitura."} Datas em AAAA-MM-DD. Energia em kcal; macros e micronutrientes nas unidades do campo (g, mg ou mcg).`,
      });
    }
    case "ping":
      return ok(req.id, {});
    case "tools/list":
      return ok(req.id, { tools: visibleTools(auth).map(({ name, description, inputSchema, write }) => ({ name, description, inputSchema, annotations: { readOnlyHint: !write, destructiveHint: false } })) });
    case "tools/call": {
      const name = req.params?.name;
      const tool = visibleTools(auth).find((t) => t.name === name);
      if (!tool) return fail(req.id, -32602, "Ferramenta desconhecida");
      try {
        const data = await tool.run(db, auth, req.params?.arguments ?? {});
        return ok(req.id, { content: [{ type: "text", text: JSON.stringify(data) }] });
      } catch (e) {
        const text = e instanceof ToolError || (e instanceof HttpError && e.status < 500) ? e.message : e instanceof z.ZodError ? `Argumentos inválidos: ${e.issues.map((i) => `${i.path.join(".") || "valor"}: ${i.message}`).join("; ")}` : (console.error(e), "Não foi possível concluir agora");
        return ok(req.id, { isError: true, content: [{ type: "text", text }] });
      }
    }
    default:
      return isNotification ? null : fail(req.id, -32601, "Método não suportado");
  }
}

/** Corpo da requisição HTTP (uma mensagem ou um lote) → corpo da resposta, ou `null` (HTTP 202). */
export async function handleMcpBody(db: Db, auth: AssistantAuth, body: unknown): Promise<object | object[] | null> {
  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > 20) return fail(null, -32600, "Lote inválido");
    const out = (await Promise.all(body.map((m) => handleMcpMessage(db, auth, m)))).filter((r): r is object => r !== null);
    return out.length ? out : null;
  }
  return handleMcpMessage(db, auth, body);
}
