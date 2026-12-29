import type { Db } from "mongodb";
import {
  computeStreak,
  countedDays,
  familyKeysReached,
  goalStats,
  goalsAt,
  goalsForDate,
  hasCompleteMonth,
  longestMonthRun,
  monthProgress,
  streakMilestonesReached,
  totalNutrients,
  type AchievementStats,
  type DayTotalsForAchievements,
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
  const [entries, recipes, bodyLogs, photoLogs, user] = await Promise.all([
    c.diaryEntries.find({ ownerId: userId, date: { $lte: today } }, { projection: { date: 1, grams: 1, "snapshot.per100g": 1 } }).toArray(),
    c.recipes.countDocuments({ ownerId: userId }),
    c.bodyLogs.countDocuments({ ownerId: userId }),
    c.bodyLogs.find({ ownerId: userId, "photos.0": { $exists: true } }, { projection: { date: 1 } }).toArray(),
    c.users.findOne({ _id: userId }, { projection: { settings: 1 } }),
  ]);
  const dates = countedDays(entries.map((e) => e.date), today);
  const s = computeStreak(dates, today);

  const byDate = new Map<string, typeof entries>();
  for (const e of entries) {
    const list = byDate.get(e.date);
    if (list) list.push(e);
    else byDate.set(e.date, [e]);
  }
  const days: DayTotalsForAchievements[] = user?.settings
    ? [...byDate].map(([date, list]) => {
        const v = totalNutrients(list.map((e) => ({ grams: e.grams, per100g: e.snapshot.per100g }))).values;
        return {
          date,
          kcal: v.kcal ?? 0,
          carbs: v.carbsTotal ?? 0,
          fat: v.fat ?? 0,
          protein: v.protein ?? 0,
          fiber: v.fiber,
          goals: goalsForDate(goalsAt(user.settings, date).goals, date),
        };
      })
    : [];
  const stats: AchievementStats = {
    ...goalStats(days, today),
    timeline: longestMonthRun(photoLogs.map((l) => l.date.slice(0, 7))),
  };

  const earned = new Set<string>(streakMilestonesReached(s.record).map((n) => `streak-${n}`));
  if (recipes > 0) earned.add("first-recipe");
  if ((user?.settings?.favoriteMeals?.length ?? 0) > 0) earned.add("first-favorite-meal");
  if (hasCompleteMonth(dates, today)) earned.add("complete-month");
  if (bodyLogs > 0) earned.add("first-body-log");
  for (const key of familyKeysReached(stats)) earned.add(key);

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
    stats,
  };
}

/** Marca como vistas as conquistas cujo aviso já foi mostrado. */
export async function markAchievementsSeen(db: Db, userId: string, keys: string[]): Promise<void> {
  if (!keys.length) return;
  await collections(db).achievements.updateMany({ ownerId: userId, key: { $in: keys } }, { $set: { seen: true } });
}
