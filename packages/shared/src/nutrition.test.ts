import { test } from "node:test";
import assert from "node:assert/strict";
import {
  displayCarbs,
  goalsForDate,
  kcalLooksInconsistent,
  quickKcal,
  quickNutrients,
  recipePer100g,
  recipeServingWeight,
  remaining,
  scaleNutrients,
  sumNutrients,
} from "./nutrition.ts";
import type { Nutrients, Recipe } from "./types.ts";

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

test("recipePer100g usa o peso pronto quando informado", () => {
  const recipe: Recipe = {
    _id: "r1",
    ownerId: "u1",
    name: "Arroz com feijão",
    groups: [
      { name: "Base", ingredients: [{ foodId: "arroz", grams: 100 }, { foodId: "feijao", grams: 100 }] },
    ],
    cookedWeightG: 250,
    yieldServings: 2,
    createdAt: "",
    updatedAt: "",
  };
  const per100 = recipePer100g(recipe, { arroz: { per100g: arroz }, feijao: { per100g: feijao } });
  close(per100.kcal, (128 + 76) * (100 / 250));
  assert.equal(recipeServingWeight(recipe), 125);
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
