import { z } from "zod";
import { BODY_PHOTO_MAX, REPORT_NOTE_MAX, REPORT_REASONS, BODY_POSES, CUSTOM_POSE_MAX, CUSTOM_METRIC_MAX, PROFILE_BIO_MAX, PROFILE_LINKS_MAX, PROFILE_LINK_KINDS, PROFILE_NAME_MAX, POSE_LABEL_MAX, NOTICE_TITLE_MAX, REPORT_NUTRIENTS, WEIGHT_MAX, WEIGHT_MIN, bodyValuesError } from "@fit-happens/shared";

/** Validação do que o app envia (espelha os tipos de packages/shared). */

const macroGoals = z.object({
  kcal: z.number().min(0).max(20000),
  carbs: z.number().min(0).max(2000),
  fat: z.number().min(0).max(2000),
  protein: z.number().min(0).max(2000),
});

const mealSlot = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(60),
  order: z.number().int().min(0),
  goals: macroGoals.partial().optional(),
});

const weekday = z.enum(["0", "1", "2", "3", "4", "5", "6"]);

const mealSlots = z
  .array(mealSlot)
  .min(1, "Deixe pelo menos uma refeição")
  .max(12)
  .refine((slots) => new Set(slots.map((s) => s.id)).size === slots.length, "Refeições com id repetido")
  .refine(
    (slots) => slots.every((s) => s.goals?.kcal != null) || slots.every((s) => s.goals == null),
    "Metas por refeição: todas as refeições têm meta ou nenhuma tem",
  );

export const bodyProfile = z
  .object({
    goal: z.enum(["lose", "maintain", "gain"]),
    sex: z.enum(["male", "female"]),
    age: z.number().int().min(10).max(120),
    heightCm: z.number().min(80).max(250),
    weightKg: z.number().min(25).max(400),
    activity: z.enum(["sedentary", "light", "moderate", "active", "veryActive"]),
  })
  .strict();

export const settingsPatch = z
  .object({
    carbDisplay: z.enum(["total", "net"]),
    macroView: z.enum(["remaining", "portion"]),
    mealMacroView: z.enum(["remaining", "portion"]),
    progressMacroView: z.enum(["remaining", "portion"]),
    theme: z.enum(["dark", "light", "system"]),
    locale: z.enum(["pt-BR", "en"]),
    mealSlots,
    goals: z.object({
      daily: macroGoals,
      byWeekday: z.record(weekday, macroGoals).optional(),
    }),
    profile: bodyProfile,
    bodyMetrics: z
      .array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), label: z.string().trim().min(1).max(30), unit: z.string().trim().max(10) }).strict())
      .max(CUSTOM_METRIC_MAX)
      .refine((l) => new Set(l.map((m) => m.id)).size === l.length, "Medida repetida")
      .refine((l) => new Set(l.map((m) => m.label.toLowerCase())).size === l.length, "Já existe uma medida com esse nome"),
    bodyPoses: z
      .array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), label: z.string().trim().min(1).max(POSE_LABEL_MAX), archived: z.boolean().optional() }).strict())
      .max(CUSTOM_POSE_MAX * 4)
      .refine((l) => new Set(l.map((m) => m.id)).size === l.length, "Pose repetida")
      .refine((l) => !l.some((m) => BODY_POSES.some((p) => p.value === m.id)), "Id reservado")
      .refine((l) => l.filter((m) => !m.archived).length <= CUSTOM_POSE_MAX, `Até ${CUSTOM_POSE_MAX} poses`)
      .refine((l) => {
        const names = [...BODY_POSES.map((p) => p.label), ...l.filter((m) => !m.archived).map((m) => m.label)].map((n) => n.toLowerCase());
        return new Set(names).size === names.length;
      }, "Já existe uma pose com esse nome"),
    onboardingDone: z.boolean(),
    showItemMacros: z.boolean(),
    favorites: z.array(z.string().min(1).max(100)).max(2000),
    favoriteMeals: z
      .array(
        z
          .object({
            id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
            name: z.string().trim().min(1).max(60),
            items: z
              .array(
                z
                  .object({
                    type: z.enum(["food", "recipe"]),
                    refId: z.string().min(1).max(100),
                    name: z.string().trim().min(1).max(120),
                    grams: z.number().positive().max(10000),
                    serving: z.object({ name: z.string().trim().min(1).max(60), quantity: z.number().positive().max(1000) }).strict().optional(),
                    kcal: z.number().min(0).max(100000),
                    carbs: z.number().min(0).max(100000).optional(),
                    fat: z.number().min(0).max(100000).optional(),
                    protein: z.number().min(0).max(100000).optional(),
                    ingredients: z
                      .array(z.object({ type: z.enum(["food", "recipe"]), refId: z.string().min(1).max(100), grams: z.number().positive().max(10000) }).strict())
                      .min(1)
                      .max(100)
                      .optional(),
                  })
                  .strict(),
              )
              .min(1)
              .max(50),
            mealIds: z.array(z.string().min(1).max(100)).max(30).optional(),
          })
          .strict(),
      )
      .max(100)
      .refine((l) => new Set(l.map((m) => m.id)).size === l.length, "Refeição favorita repetida"),
    /** Dia (do aparelho) em que as novas metas passam a valer. */
    goalsFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .partial()
  .strict();

/**
 * PUT /api/me/meals: grava as refeições e, para cada refeição removida que
 * tinha lançamentos, para qual refeição eles vão (`moveEntries[removida] = destino`).
 */
export const mealsUpdate = z
  .object({
    mealSlots,
    moveEntries: z.record(z.string().min(1).max(40), z.string().min(1).max(40)).default({}),
    goalsFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const googleLogin = z.object({ idToken: z.string().min(1) }).strict();

/** Data do diário (YYYY-MM-DD) que existe no calendário. */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve estar no formato AAAA-MM-DD")
  .refine((d) => {
    const parsed = new Date(`${d}T12:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d;
  }, "Data inválida");

const grams = z.number().positive().max(10000);
const serving = z.object({ name: z.string().trim().min(1).max(60), quantity: z.number().positive().max(1000) }).strict();
const id = z.string().min(1).max(100);

/** Ingrediente de receita lançada, na quantidade que foi para o prato ("só neste lançamento"). */
const plateIngredient = z.object({ type: z.enum(["food", "recipe"]), refId: id, grams: z.number().positive().max(10000) }).strict();
const plateIngredients = z.array(plateIngredient).min(1).max(100);

const foodEntry = z
  .object({
    date: isoDate,
    mealSlotId: id,
    type: z.enum(["food", "recipe"]).default("food"),
    refId: id,
    grams,
    serving: serving.optional(),
    /** Só para receitas: composição ajustada só neste lançamento. */
    ingredients: plateIngredients.optional(),
    /** Id gerado no aparelho (uuid): permite lançar sem conexão e reenviar sem duplicar. */
    clientId: z.string().uuid().optional(),
  })
  .strict();

/** Gramas de um macro na adição rápida. */
const macroGrams = z.number().min(0).max(2000);
const quickName = z.string().trim().max(80);
const hasSomeMacro = (m: { carbs?: number; fat?: number; protein?: number; alcohol?: number }) =>
  (m.carbs ?? 0) + (m.fat ?? 0) + (m.protein ?? 0) + (m.alcohol ?? 0) > 0;

/** Adição rápida: só macros (as calorias são calculadas, nunca enviadas). */
const quickEntry = z
  .object({
    date: isoDate,
    mealSlotId: id,
    type: z.literal("quick"),
    /** Id gerado no aparelho (uuid): permite lançar sem conexão e reenviar sem duplicar. */
    clientId: z.string().uuid().optional(),
    name: quickName.optional(),
    carbs: macroGrams,
    fat: macroGrams,
    protein: macroGrams,
    alcohol: macroGrams.optional(),
  })
  .strict()
  .refine(hasSomeMacro, "Informe pelo menos um macro");

export const newEntry = z.union([foodEntry, quickEntry]);

export const entryPatch = z
  .object({
    grams,
    serving: serving.nullable(),
    date: isoDate,
    mealSlotId: id,
    /** Só para receitas: composição ajustada só neste lançamento. */
    ingredients: plateIngredients,
    // Só para adição rápida:
    name: quickName,
    carbs: macroGrams,
    fat: macroGrams,
    protein: macroGrams,
    alcohol: macroGrams,
  })
  .partial()
  .strict();

export const copyEntries = z
  .object({ ids: z.array(id).min(1).max(100), date: isoDate, mealSlotId: id })
  .strict();

const ids = z.array(id).min(1).max(100);

export const batchAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), ids, date: isoDate, mealSlotId: id, beforeId: id.nullish() }).strict(),
  z.object({ action: z.literal("delete"), ids }).strict(),
]);

export const restoreEntries = z.object({ ids }).strict();

export const copyMeals = z
  .object({ from: isoDate, to: isoDate, mealSlotIds: z.array(id).min(1).max(20) })
  .strict();

export const dayNote = z.object({ date: isoDate, text: z.string().max(4000) }).strict();

// ----- Meus itens: alimentos e receitas -----

/** Gramas por 100 g (com folga para arredondamento ao normalizar de outra porção). */
const per100 = z.number().min(0).max(101);
const mgPer100 = z.number().min(0).max(100000);

export const nutrients = z
  .object({
    kcal: z.number().min(0).max(1000),
    carbsTotal: per100,
    fiber: per100.nullable(),
    fat: per100,
    protein: per100,
    sugars: per100.nullable().optional(),
    addedSugars: per100.nullable().optional(),
    saturatedFat: per100.nullable().optional(),
    transFat: per100.nullable().optional(),
    monounsaturatedFat: per100.nullable().optional(),
    polyunsaturatedFat: per100.nullable().optional(),
    cholesterolMg: mgPer100.nullable().optional(),
    sodiumMg: mgPer100.nullable().optional(),
    potassiumMg: mgPer100.nullable().optional(),
    calciumMg: mgPer100.nullable().optional(),
    ironMg: mgPer100.nullable().optional(),
    vitaminAMcg: mgPer100.nullable().optional(),
    vitaminCMg: mgPer100.nullable().optional(),
    vitaminDMcg: mgPer100.nullable().optional(),
  })
  .strict();

const category = z.enum([
  "cereais", "leguminosas", "carnes", "frutos_mar", "ovos", "laticinios", "soja", "nozes",
  "frutas", "hortalicas", "oleos", "doces", "bebidas", "outros",
]);

const foodQuality = z
  .object({
    category,
    // null = "Não se aplica" (escolhido de propósito).
    protein: z.enum(["complete", "medium", "incomplete"]).nullable(),
    carbSpeed: z.enum(["fast", "moderate", "slow"]).nullable(),
    fat: z.enum(["good", "mixed", "bad"]).nullable(),
  })
  .partial()
  .strict();

const foodServing = z.object({ name: z.string().trim().min(1).max(60), grams: z.number().positive().max(10000) }).strict();

const foodFields = {
  name: z.string().trim().min(1).max(120),
  brand: z.string().trim().max(60).nullable(),
  barcode: z.string().regex(/^\d{8,14}$/, "Código de barras deve ter de 8 a 14 dígitos").nullable(),
  per100g: nutrients,
  /** Porção em que a tabela foi digitada (só para reexibir). */
  referenceGrams: z.number().positive().max(10000).nullable(),
  servings: z
    .array(foodServing)
    .max(20)
    .refine((list) => new Set(list.map((s) => s.name.toLowerCase())).size === list.length, "Porções com nome repetido"),
  defaultServing: z.string().trim().min(1).max(60).nullable(),
  quality: foodQuality.nullable(),
};

export const newFood = z
  .object({
    ...foodFields,
    brand: foodFields.brand.optional(),
    barcode: foodFields.barcode.optional(),
    referenceGrams: foodFields.referenceGrams.optional(),
    servings: foodFields.servings.default([]),
    defaultServing: foodFields.defaultServing.optional(),
    quality: foodFields.quality.optional(),
    copiedFrom: id.optional(),
    linkEntryId: id.optional(),
    /** Id gerado no aparelho (uuid): permite lançar sem conexão e reenviar sem duplicar. */
    clientId: z.string().uuid().optional(),
  })
  .strict();

/** null remove o campo opcional. */
export const foodPatch = z.object(foodFields).partial().strict();

const recipeIngredient = z
  .object({
    type: z.enum(["food", "recipe"]),
    refId: id,
    grams: z.number().positive().max(100000),
    serving: serving.optional(),
  })
  .strict();

const recipeFields = {
  name: z.string().trim().min(1).max(120),
  description: z.string().max(4000).nullable(),
  ingredients: z.array(recipeIngredient).min(1, "A receita precisa de pelo menos 1 ingrediente").max(100),
  servings: z.number().positive().max(1000),
  /** Peso da receita INTEIRA pronta; null = usar a soma dos ingredientes. */
  cookedWeightG: z.number().positive().max(100000).nullable(),
};

export const newRecipe = z
  .object({
    ...recipeFields,
    description: recipeFields.description.optional(),
    cookedWeightG: recipeFields.cookedWeightG.optional(),
    copiedFrom: id.optional(),
    /** Receita criada a partir de um lançamento: ao salvar, o lançamento passa a apontar para ela. */
    linkEntryId: id.optional(),
    /** Id gerado no aparelho (uuid): permite lançar sem conexão e reenviar sem duplicar. */
    clientId: z.string().uuid().optional(),
  })
  .strict();

export const recipePatch = z.object(recipeFields).partial().strict();

/** Agrupar itens do Diário como receita. */
export const recipeFromDiary = z
  .object({
    ids,
    name: recipeFields.name,
    servings: recipeFields.servings,
    /** Troca os itens pela receita no Diário (os valores não mudam). */
    replace: z.boolean().default(true),
  })
  .strict();

/** GET /api/progress: sem "from", vai desde o primeiro lançamento. */
export const progressQuery = z
  .object({
    from: isoDate.optional(),
    to: isoDate,
    group: z.enum(["day", "week", "month"]).default("day"),
  })
  .strict();

/** GET /api/streak: hoje, no fuso do aparelho. */
export const streakQuery = z.object({ today: isoDate }).strict();

/** POST /api/streak/seen */
export const achievementsSeen = z.object({ keys: z.array(z.string().max(40)).max(50) }).strict();

/** GET /api/progress/contributors */
export const contributorsQuery = z
  .object({
    from: isoDate,
    to: isoDate,
    nutrient: z.enum(REPORT_NUTRIENTS),
  })
  .strict();

/** "Salvar versão lançada": receita nova com a composição de um lançamento. */
export const recipeFromEntry = z
  .object({
    entryId: id,
    name: z.string().trim().min(1).max(120),
  })
  .strict();

/** Registro corporal (POST /api/body e PUT /api/body/:id). Os campos de composição dependem do exame. */
const bodyNumber = z.number().finite();
export const bodyLogInput = z
  .object({
    date: isoDate,
    weightKg: z.number().min(WEIGHT_MIN).max(WEIGHT_MAX),
    exam: z.enum(["weight", "bioimpedance", "dexa"]).default("weight"),
    bodyFatPct: bodyNumber.optional(),
    leanMassKg: bodyNumber.optional(),
    fatMassKg: bodyNumber.optional(),
    muscleMassKg: bodyNumber.optional(),
    boneMassKg: bodyNumber.optional(),
    visceralFat: bodyNumber.optional(),
    waterPct: bodyNumber.optional(),
    /** Medidas personalizadas, por id da medida (as chaves são conferidas contra as medidas do usuário). */
    custom: z.record(z.string().min(1).max(40), bodyNumber).optional(),
    photos: z
      .array(z.object({ id, pose: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/) }).strict())
      .max(BODY_PHOTO_MAX)
      .refine((p) => new Set(p.map((x) => x.pose)).size === p.length, "Uma foto por pose")
      .refine((p) => new Set(p.map((x) => x.id)).size === p.length, "Foto repetida")
      .default([]),
    note: z.string().trim().max(2000).optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const error = bodyValuesError(v.exam, v);
    if (error) ctx.addIssue({ code: z.ZodIssueCode.custom, message: error, path: ["exam"] });
  });

export const bodyRestore = z.object({ id }).strict();

// ----- Importar e exportar dados (CSV) e excluir conta -----

/** POST /api/data/import: o CSV vai como texto (até ~4 MB, abaixo do limite da Vercel). */
export const dataImport = z
  .object({
    kind: z.enum(["foods", "recipes", "entries", "body"]),
    csv: z.string().min(1, "O arquivo está vazio.").max(4_000_000, "Arquivo grande demais (máximo de 4 MB). Divida em arquivos menores."),
    dryRun: z.boolean().default(true),
    choices: z.record(z.string().max(200), z.string().max(100)).default({}),
  })
  .strict();

/** DELETE /api/me: exige digitar EXCLUIR. */
export const handlePatch = z.object({ handle: z.string().trim().min(1).max(40) }).strict();

/** PATCH /api/me/profile: grava o perfil inteiro (endereços são normalizados e só https vale). */
export const profilePatch = z
  .object({
    public: z.boolean(),
    displayName: z.string().trim().min(1, "Informe um nome").max(PROFILE_NAME_MAX),
    bio: z.string().trim().max(PROFILE_BIO_MAX).optional(),
    links: z
      .array(z.object({ kind: z.enum(PROFILE_LINK_KINDS), url: z.string() }).strict())
      .max(PROFILE_LINKS_MAX, `No máximo ${PROFILE_LINKS_MAX} links`),
  })
  .strict();

/** POST /api/admin/creators: aprova um criador pelo @usuário. */
export const creatorApprove = z.object({ handle: z.string().trim().min(1).max(40) }).strict();

export const recipeReport = z.object({ reason: z.enum(REPORT_REASONS), note: z.string().trim().max(REPORT_NOTE_MAX).optional() }).strict();
export const reportDecision = z.object({ decision: z.enum(["restore", "remove"]) }).strict();

export const accountDelete = z.object({ confirm: z.string() }).strict();

/** Ligar um lançamento a outra receita do usuário (ex.: "usar a existente"). */
export const relinkEntry = z.union([z.object({ recipeId: id }).strict(), z.object({ foodId: id }).strict()]);

/** "Atualizar a receita com este lançamento". */
export const applyEntry = z.object({ entryId: id }).strict();

/** "Atualizar" vários lançamentos de uma vez com a receita atual. */
export const refreshMany = z.object({ ids: z.array(id).min(1).max(200) }).strict();

/** Administração: aviso (título e texto) e resposta em particular a um feedback. */
export const adminNoticeBody = z
  .object({ title: z.string().trim().min(1).max(NOTICE_TITLE_MAX), text: z.string().trim().min(1), publish: z.boolean().optional() })
  .strict();
export const adminReplyBody = z.object({ text: z.string().trim().min(1) }).strict();
