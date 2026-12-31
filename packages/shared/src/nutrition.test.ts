import { test } from "node:test";
import assert from "node:assert/strict";
import {
  displayCarbs,
  goalsAt,
  goalsForDate,
  kcalLooksInconsistent,
  quickKcal,
  sortMealsByOrder,
  quickNutrients,
  remaining,
  scaleNutrients,
  sumNutrients,
} from "./nutrition.ts";
import type { Nutrients } from "./types.ts";

const feijao: Nutrients = { kcal: 76, carbsTotal: 13.6, fiber: 8.5, fat: 0.5, protein: 4.8, sodiumMg: 2 };
const arroz: Nutrients = { kcal: 128, carbsTotal: 28.1, fiber: 1.6, fat: 0.2, protein: 2.5, sodiumMg: 1 };
const acucar: Nutrients = { kcal: 387, carbsTotal: 99.5, fiber: null, fat: 0, protein: 0.3 };

const close = (a: number, b: number, eps = 0.01) =>
  assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("scaleNutrients escala por gramas e preserva null", () => {
  const n = scaleNutrients(feijao, 60);
  close(n.kcal, 45.6);
  close(n.fiber!, 5.1);
  close(n.sodiumMg!, 1.2);
  assert.equal(scaleNutrients(acucar, 10).fiber, null);
});

test("sumNutrients ignora fibra desconhecida sem zerar o total", () => {
  const total = sumNutrients([scaleNutrients(arroz, 100), scaleNutrients(acucar, 10)]);
  close(total.kcal, 166.7);
  close(total.fiber!, 1.6);
});

test("displayCarbs: total, líquido e fibra desconhecida", () => {
  close(displayCarbs(feijao, "total").value, 13.6);
  close(displayCarbs(feijao, "net").value, 5.1);
  assert.deepEqual(displayCarbs(acucar, "net"), { value: 99.5, fiberUnknown: true });
});

test("kcalLooksInconsistent detecta fibra contada duas vezes", () => {
  // Cadastro antigo da feijoada: carboidrato 16,7 (fibra somada de novo).
  const feijoadaErrada: Nutrients = { kcal: 117, carbsTotal: 16.7 + 5.1, fiber: 5.1, fat: 6.5, protein: 8.7 };
  assert.equal(kcalLooksInconsistent(feijoadaErrada), true);
  assert.equal(kcalLooksInconsistent(arroz), false);
});

test("goalsForDate usa a meta do dia da semana", () => {
  const daily = { kcal: 2104, carbs: 280, fat: 56, protein: 120 };
  const treino = { kcal: 2400, carbs: 330, fat: 60, protein: 130 };
  const goals = { daily, byWeekday: { 1: treino } };
  assert.deepEqual(goalsForDate(goals, "2026-12-07"), treino); // segunda-feira
  assert.deepEqual(goalsForDate(goals, "2026-12-06"), daily); // domingo
});

test("remaining mostra saldo positivo e excedente negativo", () => {
  const consumed = scaleNutrients(arroz, 300);
  const r = remaining({ kcal: 300, protein: 5 }, consumed, "total");
  assert.equal(r.kcal, -84);
  close(r.protein!, -2.5);
});

test("adição rápida: 4/9/4 kcal por grama e 7 do álcool", () => {
  assert.equal(quickKcal({ carbs: 45, fat: 12, protein: 5, alcohol: 0 }), 308);
  assert.equal(quickKcal({ carbs: 10, fat: 5, protein: 20, alcohol: 2 }), 179);
  const n = quickNutrients({ carbs: 1.5, fat: 0, protein: 0, alcohol: 10 });
  assert.deepEqual(n, { kcal: 76, carbsTotal: 1.5, fiber: null, fat: 0, protein: 0 });
});

test("goalsAt usa a meta da época: histórico, meta atual e dias antes do primeiro bloco", () => {
  const g = (kcal: number) => ({ daily: { kcal, carbs: 0, fat: 0, protein: 0 } });
  const settings = {
    goals: g(2400),
    mealSlots: [
      { id: "a", name: "Almoço", order: 1, goals: { kcal: 800 } },
      { id: "b", name: "Jantar", order: 2 },
    ],
    goalsSince: "2026-12-10",
    goalHistory: [
      { from: "2026-11-01", to: "2026-11-30", goals: g(2000), mealGoals: { a: { kcal: 600 } } },
      { from: "2026-12-01", to: "2026-12-09", goals: g(2200) },
    ],
  };
  assert.equal(goalsAt(settings, "2026-11-15").goals.daily.kcal, 2000);
  assert.equal(goalsAt(settings, "2026-11-15").mealGoals.a?.kcal, 600);
  assert.equal(goalsAt(settings, "2026-12-05").goals.daily.kcal, 2200);
  assert.deepEqual(goalsAt(settings, "2026-12-05").mealGoals, {}); // sem meta por refeição naquela época
  assert.equal(goalsAt(settings, "2026-10-01").goals.daily.kcal, 2000); // antes do primeiro bloco: o primeiro
  assert.equal(goalsAt(settings, "2026-12-10").goals.daily.kcal, 2400); // o dia em que a meta atual passou a valer
  assert.equal(goalsAt(settings, "2026-12-20").mealGoals.a?.kcal, 800);
  assert.equal(goalsAt({ ...settings, goalHistory: undefined, goalsSince: undefined }, "2020-01-01").goals.daily.kcal, 2400);
});

test("ordem das refeições vale pela época: bloco do histórico, refeição nova no fim e sem ordem guardada", () => {
  const slots = [
    { id: "a", name: "Café", order: 0 },
    { id: "b", name: "Almoço", order: 1 },
    { id: "c", name: "Jantar", order: 2 },
  ];
  const ids = (l: { id: string }[]) => l.map((s) => s.id).join("");
  assert.equal(ids(sortMealsByOrder(slots, ["c", "a", "b"])), "cab");
  assert.equal(ids(sortMealsByOrder(slots, ["b", "a"])), "bac"); // "c" é nova: vai para o fim
  assert.equal(ids(sortMealsByOrder(slots, ["z", "b", "a", "c"])), "bac"); // id removido é ignorado
  assert.equal(ids(sortMealsByOrder(slots)), "abc");
  const g = { daily: { kcal: 2000, carbs: 0, fat: 0, protein: 0 } };
  const settings = {
    goals: g,
    mealSlots: slots,
    goalsSince: "2026-12-10",
    goalHistory: [{ from: "2026-12-01", to: "2026-12-09", goals: g, mealOrder: ["c", "b", "a"] }],
  };
  assert.deepEqual(goalsAt(settings, "2026-12-05").mealOrder, ["c", "b", "a"]);
  assert.equal(goalsAt(settings, "2026-12-10").mealOrder, undefined);
});
