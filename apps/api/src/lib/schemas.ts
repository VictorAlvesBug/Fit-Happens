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

export const settingsPatch = z
  .object({
    carbDisplay: z.enum(["total", "net"]),
    theme: z.enum(["dark", "light", "system"]),
    locale: z.enum(["pt-BR", "en"]),
    mealSlots: z
      .array(mealSlot)
      .min(1)
      .max(12)
      .refine((slots) => new Set(slots.map((s) => s.id)).size === slots.length, "Refeições com id repetido"),
    goals: z.object({
      daily: macroGoals,
      byWeekday: z.record(weekday, macroGoals).optional(),
    }),
  })
  .partial()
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

/** GET /api/progress: sem "from", vai desde o primeiro lançamento. */
export const progressQuery = z
  .object({
    from: isoDate.optional(),
    to: isoDate,
    group: z.enum(["day", "week", "month"]).default("day"),
  })
  .strict();
