import type { Db } from "mongodb";
import {
  computeStreak,
  countedDays,
  hasCompleteMonth,
  monthProgress,
  streakMilestonesReached,
  type StreakResponse,
} from "@fit-happens/shared";
import { collections } from "./mongodb.ts";

const DAY_MS = 24 * 3600 * 1000;

/**
 * Sequência de dias registrados do usuário, calculada das datas do diário.
 * Também grava as conquistas que acabaram de ser alcançadas (nunca são apagadas).
 * `today` é o dia de hoje no aparelho da pessoa (fuso dela).
 */
export async function getStreak(db: Db, userId: string, today: string): Promise<StreakResponse> {
  const c = collections(db);
  const [rawDates, recipes, bodyLogs, user] = await Promise.all([
    c.diaryEntries.distinct("date", { ownerId: userId, date: { $lte: today } }),
    c.recipes.countDocuments({ ownerId: userId }),
    c.bodyLogs.countDocuments({ ownerId: userId }),
    c.users.findOne({ _id: userId }, { projection: { "settings.favoriteMeals": 1 } }),
  ]);
  const dates = countedDays(rawDates as string[], today);
  const s = computeStreak(dates, today);

  const earned = new Set<string>(streakMilestonesReached(s.record).map((n) => `streak-${n}`));
  if (recipes > 0) earned.add("first-recipe");
  if ((user?.settings?.favoriteMeals?.length ?? 0) > 0) earned.add("first-favorite-meal");
  if (hasCompleteMonth(dates, today)) earned.add("complete-month");
  if (bodyLogs > 0) earned.add("first-body-log");

  const now = new Date().toISOString();
  if (earned.size) {
    await c.achievements.bulkWrite(
      [...earned].map((key) => ({
        updateOne: {
          filter: { _id: `${userId}:${key}` },
          update: { $setOnInsert: { ownerId: userId, key, earnedAt: now, seen: false } },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  }
  const docs = await c.achievements.find({ ownerId: userId }).sort({ earnedAt: 1 }).toArray();
  const month = monthProgress(dates, today.slice(0, 7), today);
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 400 * DAY_MS).toISOString().slice(0, 10);
  return {
    days: dates.filter((d) => d >= since),
    current: s.current,
    todayEmpty: s.todayEmpty,
    record: s.record,
    monthLogged: month.logged,
    monthElapsed: month.elapsed,
    achievements: docs.map((d) => ({ key: d.key, earnedAt: d.earnedAt, seen: d.seen })),
  };
}

/** Marca como vistas as conquistas cujo aviso já foi mostrado. */
export async function markAchievementsSeen(db: Db, userId: string, keys: string[]): Promise<void> {
  if (!keys.length) return;
  await collections(db).achievements.updateMany({ ownerId: userId, key: { $in: keys } }, { $set: { seen: true } });
}
