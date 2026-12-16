import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { GoalsConfig } from "@fit-happens/shared";
import { buildProgress, datesBetween, mondayOf } from "./progress.ts";

const goals: GoalsConfig = {
  daily: { kcal: 2000, carbs: 250, fat: 60, protein: 100 },
  byWeekday: { 6: { kcal: 2600, carbs: 300, fat: 80, protein: 100 } }, // sábado
};
const arroz = { kcal: 128, carbsTotal: 28, fat: 0.2, protein: 2.5, fiber: 1.6, sodiumMg: 1, sugars: null };
const antigo = { kcal: 200, carbsTotal: 20, fat: 10, protein: 10, fiber: null };
const entry = (date: string, grams: number, per100g: object) => ({ date, grams, snapshot: { per100g } });
const close = (a: number | null | undefined, b: number, eps = 0.01) => assert.ok(a != null && Math.abs(a - b) < eps, `${a} ≈ ${b}`);

describe("progresso", () => {
  test("datas e semanas de segunda a domingo", () => {
    assert.deepEqual(datesBetween("2026-02-27", "2026-03-02"), ["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
    assert.equal(mondayOf("2026-12-13"), "2026-12-07"); // domingo
    assert.equal(mondayOf("2026-12-07"), "2026-12-07");
    assert.equal(mondayOf("2027-01-01"), "2026-12-28");
  });

  test("dias: totais do snapshot, meta do dia, parciais e média só com dias lançados", () => {
    const res = buildProgress(
      [entry("2026-12-07", 200, arroz), entry("2026-12-07", 100, antigo), entry("2026-12-12", 100, arroz)],
      goals,
      { from: "2026-12-07", to: "2026-12-13", group: "day", firstDate: "2026-12-01" },
    );
    assert.equal(res.rows.length, 7);
    const [seg, , , , , sab, dom] = res.rows;
    assert.equal(seg!.daysLogged, 1);
    close(seg!.avg.kcal, 456);
    close(seg!.avg.sodiumMg, 2);
    assert.ok(seg!.partial.includes("sodiumMg"));
    assert.ok(seg!.partial.includes("fiber"));
    assert.equal(sab!.goals.kcal, 2600);
    assert.equal(dom!.daysLogged, 0);
    assert.equal(dom!.avg.kcal, null);
    // Média da semana: só segunda e sábado (2 de 7 dias).
    assert.equal(res.summary.daysLogged, 2);
    assert.equal(res.summary.daysTotal, 7);
    close(res.summary.avg.kcal, (456 + 128) / 2);
    close(res.summary.goals.kcal, 2300);
    assert.equal(res.firstDate, "2026-12-01");
  });

  test("semanas e meses viram médias, cortadas no período", () => {
    const entries = [entry("2026-11-30", 100, arroz), entry("2026-12-01", 300, arroz), entry("2026-12-10", 100, arroz)];
    const weeks = buildProgress(entries, goals, { from: "2026-11-25", to: "2026-12-13", group: "week", firstDate: null });
    assert.deepEqual(
      weeks.rows.map((r) => [r.start, r.end, r.daysLogged, r.daysTotal]),
      [
        ["2026-11-25", "2026-11-29", 0, 5],
        ["2026-11-30", "2026-12-06", 2, 7],
        ["2026-12-07", "2026-12-13", 1, 7],
      ],
    );
    close(weeks.rows[1]!.avg.kcal, 256);
    const months = buildProgress(entries, goals, { from: "2026-11-25", to: "2026-12-13", group: "month", firstDate: null });
    assert.deepEqual(months.rows.map((r) => [r.start, r.end, r.daysLogged]), [
      ["2026-11-25", "2026-11-30", 1],
      ["2026-12-01", "2026-12-13", 2],
    ]);
    close(months.rows[1]!.avg.kcal, 256);
    // Nutriente que nenhum item informa: média null e marcado como parcial.
    assert.equal(months.rows[0]!.avg.ironMg, null);
    assert.ok(months.rows[0]!.partial.includes("ironMg"));
    // Sem nenhum lançamento: meta média de todos os dias, médias null.
    const vazio = buildProgress([], goals, { from: "2026-12-07", to: "2026-12-13", group: "day", firstDate: null });
    assert.equal(vazio.summary.avg.kcal, null);
    close(vazio.summary.goals.kcal, (2000 * 6 + 2600) / 7);
  });
});

test("a meta de cada dia vem de uma função (histórico de metas)", () => {
  const antiga = { daily: { kcal: 1800, carbs: 200, fat: 50, protein: 100 } };
  const nova = { daily: { kcal: 2400, carbs: 280, fat: 70, protein: 130 } };
  const res = buildProgress([], (d) => (d < "2026-12-10" ? antiga : nova), { from: "2026-12-08", to: "2026-12-11", group: "day", firstDate: null });
  const kcal = res.rows.map((r) => r.goals.kcal);
  assert.deepEqual(kcal, [1800, 1800, 2400, 2400]);
});
