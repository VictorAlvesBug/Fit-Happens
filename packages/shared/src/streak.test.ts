import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  achievementDef,
  achievementTitle,
  achievementTotal,
  STATIC_ACHIEVEMENTS,
  computeStreak,
  emptyStats,
  familyKeysReached,
  goalStats,
  hasCompleteMonth,
  longestMonthRun,
  monthProgress,
  nextStreakMilestone,
  streakMilestonesReached,
} from "./streak.ts";

const range = (from: number, to: number, month = "2026-12") => Array.from({ length: to - from + 1 }, (_, i) => `${month}-${String(from + i).padStart(2, "0")}`);

describe("sequência", () => {
  test("hoje registrado: conta até hoje; buraco separa as sequências", () => {
    const dates = [...range(1, 10), ...range(12, 14), ...range(17, 28)];
    const s = computeStreak(dates, "2026-12-28");
    assert.deepEqual(s, { current: 12, todayEmpty: false, record: 12 });
  });
  test("hoje vazio não zera: vale a sequência de ontem", () => {
    const s = computeStreak(range(17, 27), "2026-12-28");
    assert.equal(s.current, 11);
    assert.equal(s.todayEmpty, true);
  });
  test("ontem e hoje vazios: sequência zerada", () => {
    assert.equal(computeStreak(range(1, 10), "2026-12-28").current, 0);
  });
  test("registrar o dia esquecido fecha o buraco", () => {
    const base = [...range(12, 14), ...range(17, 28)];
    assert.equal(computeStreak(base, "2026-12-28").current, 12);
    assert.equal(computeStreak([...base, "2026-12-16"], "2026-12-28").current, 13);
    assert.equal(computeStreak([...base, "2026-12-16", "2026-12-15"], "2026-12-28").current, 17);
  });
  test("dia futuro não conta", () => {
    const s = computeStreak([...range(26, 28), "2026-12-29", "2026-12-30"], "2026-12-28");
    assert.equal(s.current, 3);
    assert.equal(s.record, 3);
  });
  test("sequência atravessa mês e ano", () => {
    const s = computeStreak(["2026-12-30", "2026-12-31", "2027-01-01"], "2027-01-01");
    assert.equal(s.current, 3);
  });
  test("recorde maior que a atual", () => {
    const s = computeStreak([...range(1, 31, "2026-10"), "2026-12-28"], "2026-12-28");
    assert.equal(s.record, 31);
    assert.equal(s.current, 1);
  });
  test("marcos: 7, 30, 100 e a cada 100", () => {
    assert.deepEqual(streakMilestonesReached(6), []);
    assert.deepEqual(streakMilestonesReached(31), [7, 30]);
    assert.deepEqual(streakMilestonesReached(250), [7, 30, 100, 200]);
    assert.equal(nextStreakMilestone(5), 7);
    assert.equal(nextStreakMilestone(12), 30);
    assert.equal(nextStreakMilestone(31), 100);
    assert.equal(nextStreakMilestone(100), 200);
  });
  test("mês: progresso e mês completo", () => {
    const dates = [...range(1, 10), ...range(12, 14), ...range(17, 28)];
    assert.deepEqual(monthProgress(dates, "2026-12", "2026-12-28"), { logged: 25, elapsed: 28, total: 31 });
    assert.equal(hasCompleteMonth(dates, "2026-12-28"), false);
    assert.equal(hasCompleteMonth(range(1, 31), "2026-12-31"), true);
    assert.equal(hasCompleteMonth(range(1, 28, "2027-02"), "2027-03-05"), true);
  });
});

describe("conquistas por nível", () => {
  const goals = { kcal: 2000, carbs: 250, fat: 70, protein: 120 };
  const day = (date: string, o: Partial<{ kcal: number; carbs: number; fat: number; protein: number; fiber: number | null; goals: typeof goals }> = {}) => ({
    date,
    kcal: 2000,
    carbs: 250,
    fat: 70,
    protein: 120,
    fiber: 25 as number | null,
    goals,
    ...o,
  });

  test("Na medida, Proteína, Trio e Fibra olham sequências e totais", () => {
    const days = [day("2026-12-20"), day("2026-12-21"), day("2026-12-22", { kcal: 2300, protein: 100, fiber: null }), day("2026-12-23"), day("2026-12-24", { carbs: 100 })];
    const s = goalStats(days, "2026-12-25");
    assert.equal(s.onTarget, 2); // 20 e 21; 22 estoura as calorias; 23 e 24 formam outra de 2
    assert.equal(s.protein, 2); // 20 e 21 batem, 22 não, 23 e 24 batem
    assert.equal(s.fiber, 2);
    assert.equal(s.trio, 3); // 20, 21 e 23 (o 24 erra os carboidratos)
  });

  test("o dia de hoje não conta em Na medida e Trio, mas conta em Proteína e Fibra", () => {
    const s = goalStats([day("2026-12-25")], "2026-12-25");
    assert.equal(s.onTarget, 0);
    assert.equal(s.trio, 0);
    assert.equal(s.protein, 1);
    assert.equal(s.fiber, 1);
  });

  test("dias futuros e metas zeradas não contam", () => {
    const s = goalStats([day("2026-12-30"), day("2026-12-20", { goals: { kcal: 0, carbs: 0, fat: 0, protein: 0 } })], "2026-12-25");
    assert.deepEqual(s, { onTarget: 0, protein: 0, trio: 0, fiber: 1 });
  });

  test("meses seguidos com foto", () => {
    assert.equal(longestMonthRun(["2026-10", "2026-11", "2026-12", "2026-08"]), 3);
    assert.equal(longestMonthRun(["2025-12", "2026-01"]), 2);
    assert.equal(longestMonthRun(["2026-01", "2026-03"]), 1);
    assert.equal(longestMonthRun([]), 0);
  });

  test("chaves alcançadas e catálogo", () => {
    assert.deepEqual(familyKeysReached({ ...emptyStats(), onTarget: 14, trio: 10, timeline: 3 }).sort(), ["on-target-14", "on-target-7", "timeline-3", "trio-10"]);
    assert.equal(achievementDef("protein-60")?.level, "avancado");
    assert.equal(achievementDef("streak-200")?.level, "avancado");
    assert.equal(achievementDef("streak-7")?.level, "iniciante");
    assert.equal(achievementTitle("fiber-14"), "Fibra em dia 14");
  });
});

describe("total de conquistas", () => {
  test("fixas mais os marcos de sequência acima de 100", () => {
    assert.equal(achievementTotal([]), STATIC_ACHIEVEMENTS.length);
    assert.equal(achievementTotal(["streak-7", "streak-100", "streak-200", "streak-300", "first-recipe"]), STATIC_ACHIEVEMENTS.length + 2);
  });
});
