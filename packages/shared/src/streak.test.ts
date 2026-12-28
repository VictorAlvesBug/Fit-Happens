import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { computeStreak, hasCompleteMonth, monthProgress, nextStreakMilestone, streakMilestonesReached } from "./streak.ts";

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
