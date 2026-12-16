import { test } from "node:test";
import assert from "node:assert/strict";
import { recipeTotals, wouldCreateCycle } from "./recipes.ts";
import { effectiveQuality, labelingAlerts, recipeQuality, tacoCategory, foodProteinScore, suggestCategory } from "./quality.ts";
import type { Nutrients } from "./types.ts";

const close = (a: number, b: number, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);
const arroz: Nutrients = { kcal: 128, carbsTotal: 28.1, fiber: 1.6, fat: 0.2, protein: 2.5, sodiumMg: 1 };
const feijao: Nutrients = { kcal: 76, carbsTotal: 13.6, fiber: 8.5, fat: 0.5, protein: 4.8, sodiumMg: 2 };

test("recipeTotals: soma dos ingredientes ÷ peso pronto", () => {
  const t = recipeTotals([{ grams: 100, per100g: arroz }, { grams: 100, per100g: feijao }], 2, 250);
  assert.equal(t.totalRawG, 200);
  assert.equal(t.totalWeightG, 250);
  assert.equal(t.servingGrams, 125);
  close(t.per100g.kcal, (128 + 76) * (100 / 250));
  close(t.total.kcal, 204);
  // Sem peso pronto, usa a soma dos ingredientes.
  const raw = recipeTotals([{ grams: 300, per100g: arroz }], 3);
  assert.equal(raw.totalWeightG, 300);
  assert.equal(raw.servingGrams, 100);
  close(raw.per100g.kcal, 128);
});

test("wouldCreateCycle detecta receita que contém a si mesma", () => {
  const graph: Record<string, string[]> = { a: ["b"], b: ["c"], c: [] };
  const children = (id: string) => graph[id] ?? [];
  assert.equal(wouldCreateCycle("c", [{ type: "recipe", refId: "a" }], children), true);
  assert.equal(wouldCreateCycle("a", [{ type: "recipe", refId: "a" }], children), true);
  assert.equal(wouldCreateCycle("d", [{ type: "recipe", refId: "a" }, { type: "food", refId: "d" }], children), false);
});

test("qualidade: categoria sugere, usuário troca; cereal + leguminosa se completam", () => {
  const q = effectiveQuality({ per100g: arroz, quality: { category: "cereais" } });
  assert.equal(q.protein, "incomplete");
  assert.equal(q.estimated.protein, true);
  assert.equal(effectiveQuality({ per100g: arroz, quality: { category: "cereais", protein: "complete" } }).protein, "complete");
  assert.equal(effectiveQuality({ per100g: feijao, quality: { category: "leguminosas" } }).carbSpeed, "slow");

  const parts = [
    { grams: 150, per100g: arroz, category: "cereais" as const, proteinScore: foodProteinScore({ per100g: arroz, quality: { category: "cereais" } }) },
    { grams: 100, per100g: feijao, category: "leguminosas" as const, proteinScore: 0 },
  ];
  const r = recipeQuality(parts, recipeTotals(parts, 1).per100g);
  assert.equal(r.protein, "complete");
  assert.match(r.proteinNote!, /se completam/);
  const soArroz = recipeQuality([parts[0]!], arroz);
  assert.equal(soArroz.protein, "incomplete");
  assert.match(soArroz.proteinNote!, /leguminosa/);
});

test("qualidade da gordura pela proporção e alertas da ANVISA", () => {
  const pasta: Nutrients = { kcal: 627, carbsTotal: 20, fiber: 8, fat: 53, protein: 27, saturatedFat: 21, monounsaturatedFat: 20, polyunsaturatedFat: 10, sodiumMg: 650 };
  assert.equal(effectiveQuality({ per100g: pasta }).fat, "mixed");
  assert.deepEqual(labelingAlerts(pasta), ["Alto em gordura saturada", "Alto em sódio"]);
  assert.deepEqual(labelingAlerts({ ...arroz, addedSugars: 15 }), ["Alto em açúcar adicionado"]);
  assert.deepEqual(labelingAlerts({ ...arroz, addedSugars: 8 }, "bebidas"), ["Alto em açúcar adicionado"]);
  assert.deepEqual(labelingAlerts(arroz), []);
});

test("tacoCategory mapeia os grupos da TACO", () => {
  assert.equal(tacoCategory("Cereais e derivados", "Arroz"), "cereais");
  assert.equal(tacoCategory("Leguminosas e derivados", "Soja, farinha"), "soja");
  assert.equal(tacoCategory("Pescados e frutos do mar", "Atum"), "carnes");
  assert.equal(tacoCategory("Pescados e frutos do mar", "Camarão, Rio Grande, cozido"), "frutos_mar");
  assert.equal(tacoCategory("Alimentos preparados", "Feijoada"), "outros");
});

test("suggestCategory pelo nome e Não se aplica explícito", () => {
  assert.equal(suggestCategory("Peito de frango grelhado"), "carnes");
  assert.equal(suggestCategory("Camarão empanado"), "frutos_mar");
  assert.equal(suggestCategory("Açaí na tigela"), "frutas");
  assert.equal(suggestCategory("Café com leite"), "laticinios");
  assert.equal(suggestCategory("Pão francês"), "cereais");
  assert.equal(suggestCategory("Xyz"), undefined);
  const frango = { kcal: 159, carbsTotal: 0, fat: 3.2, protein: 32, fiber: 0 };
  const q = effectiveQuality({ name: "Frango grelhado", per100g: frango });
  assert.deepEqual([q.category, q.protein, q.estimated.category, q.estimated.protein], ["carnes", "complete", true, true]);
  const na = effectiveQuality({ name: "Frango grelhado", per100g: frango, quality: { protein: null } });
  assert.deepEqual([na.protein, na.estimated.protein], [null, false]);
});
