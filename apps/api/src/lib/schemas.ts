import { z } from "zod";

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
    theme: z.enum(["dark", "light", "system"]),
    locale: z.enum(["pt-BR", "en"]),
    mealSlots,
    goals: z.object({
      daily: macroGoals,
      byWeekday: z.record(weekday, macroGoals).optional(),
    }),
    profile: bodyProfile,
    onboardingDone: z.boolean(),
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

export const newEntry = z
  .object({
    date: isoDate,
    mealSlotId: id,
    type: z.literal("food").default("food"),
    refId: id,
    grams,
    serving: serving.optional(),
  })
  .strict();

export const entryPatch = z
  .object({ grams, serving: serving.nullable(), date: isoDate, mealSlotId: id })
  .partial()
  .strict();

export const copyEntries = z
  .object({ ids: z.array(id).min(1).max(100), date: isoDate, mealSlotId: id })
  .strict();

const ids = z.array(id).min(1).max(100);

export const batchAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move"), ids, date: isoDate, mealSlotId: id }).strict(),
  z.object({ action: z.literal("delete"), ids }).strict(),
]);

export const restoreEntries = z.object({ ids }).strict();

export const copyMeals = z
  .object({ from: isoDate, to: isoDate, mealSlotIds: z.array(id).min(1).max(20) })
  .strict();

export const dayNote = z.object({ date: isoDate, text: z.string().max(4000) }).strict();
