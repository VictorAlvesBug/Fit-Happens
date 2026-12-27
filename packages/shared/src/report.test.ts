import { test } from "node:test";
import assert from "node:assert/strict";
import { MICRO_NUTRIENTS, MICRO_REFERENCES, nutrientGoal, outOfReference, totalNutrients } from "./report.ts";

const close = (a: number | null, b: number, eps = 0.01) => assert.ok(a != null && Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("totalNutrients soma por gramas e marca o que algum item não informa", () => {
  const t = totalNutrients([
    { grams: 200, per100g: { kcal: 128, carbsTotal: 28, fat: 0.2, protein: 2.5, fiber: 1.6, sodiumMg: 1.2, sugars: null } },
    // lançamento antigo, sem micronutrientes
    { grams: 50, per100g: { kcal: 100, carbsTotal: 10, fat: 5, protein: 5, fiber: null } },
  ]);
  close(t.values.kcal, 306);
  close(t.values.fat, 2.9);
  close(t.values.sodiumMg, 2.4);
  close(t.values.fiber, 3.2);
  assert.equal(t.values.sugars, null);
  assert.ok(t.partial.includes("sodiumMg"));
  assert.ok(t.partial.includes("fiber"));
  assert.ok(t.partial.includes("sugars"));
  assert.ok(!t.partial.includes("kcal"));
});

test("totalNutrients sem itens dá zero e nada parcial", () => {
  const t = totalNutrients([]);
  assert.equal(t.values.ironMg, 0);
  assert.deepEqual(t.partial, []);
});

test("metas: macros do usuário, saturada a 10% das calorias e sentido da referência", () => {
  const goals = { kcal: 1800, carbs: 200, fat: 60, protein: 120 };
  assert.deepEqual(nutrientGoal("carbsTotal", goals), { goal: 200, kind: "macro" });
  close(nutrientGoal("saturatedFat", goals)!.goal, 20);
  assert.deepEqual(nutrientGoal("sodiumMg", goals), { goal: 2000, kind: "max" });
  assert.equal(nutrientGoal("monounsaturatedFat", goals), null);
  assert.equal(outOfReference(2100, 2000, "max"), true);
  assert.equal(outOfReference(20, 25, "min"), true);
  assert.equal(outOfReference(30, 25, "min"), false);
  assert.equal(MICRO_REFERENCES.length, 9);
  // Os 12 micronutrientes, na ordem das tabelas nutricionais.
  assert.deepEqual(MICRO_NUTRIENTS, [
    "sugars", "addedSugars", "saturatedFat", "transFat", "monounsaturatedFat", "polyunsaturatedFat",
    "cholesterolMg", "fiber", "sodiumMg", "potassiumMg", "calciumMg", "ironMg",
  ]);
});
