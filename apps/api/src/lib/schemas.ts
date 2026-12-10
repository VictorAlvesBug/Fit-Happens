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
