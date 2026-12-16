import { test } from "node:test";
import assert from "node:assert/strict";
import {
  adjustLastMeal,
  clearMealGoals,
  distributeMealGoals,
  fitMealGoalsToDaily,
  hasMealGoals,
  macroKcal,
  macroPercents,
  mifflinStJeor,
  scaleGoals,
  splitInteger,
  suggestGoals,
  sumMealGoals,
} from "./goals.ts";
import { DEFAULT_MEAL_SLOTS } from "./defaults.ts";
import type { BodyProfile } from "./types.ts";

const perfil: BodyProfile = { goal: "lose", sex: "male", age: 30, heightCm: 180, weightKg: 80, activity: "moderate" };

test("Mifflin-St Jeor para homem e mulher", () => {
  assert.equal(mifflinStJeor(perfil), 1780);
  assert.equal(mifflinStJeor({ ...perfil, sex: "female" }), 1614);
});

test("sugestão: −20% para perder, +10% para ganhar, 2,2 g/kg de proteína, 25% de gordura", () => {
  // 1780 × 1,55 = 2759; × 0,8 = 2207 → 2210
  assert.deepEqual(suggestGoals(perfil), { kcal: 2210, carbs: 239, fat: 61, protein: 176 });
  assert.equal(suggestGoals({ ...perfil, goal: "maintain" }).kcal, 2760);
  assert.equal(suggestGoals({ ...perfil, goal: "gain" }).kcal, 3030);
  const g = suggestGoals({ ...perfil, goal: "gain" });
  assert.ok(Math.abs(macroKcal(g) - g.kcal) < 10, "macros fecham com as kcal");
  // Carboidrato nunca fica negativo.
  const pesado = suggestGoals({ goal: "lose", sex: "female", age: 70, heightCm: 150, weightKg: 150, activity: "sedentary" });
  assert.ok(pesado.carbs >= 0);
});

test("porcentagens somam 100 e mudar kcal mantém a divisão", () => {
  const p = macroPercents({ carbs: 250, fat: 65, protein: 100 });
  assert.equal(p.carbs + p.fat + p.protein, 100);
  assert.deepEqual(p, { carbs: 50, fat: 30, protein: 20 });
  const s = scaleGoals({ kcal: 2000, carbs: 250, fat: 65, protein: 100 }, 2200);
  assert.equal(s.kcal, 2200);
  assert.ok(Math.abs(s.carbs - 275) < 1e-9 && Math.abs(s.fat - 71.5) < 1e-9 && Math.abs(s.protein - 110) < 1e-9);
  assert.deepEqual(macroPercents({ carbs: 0, fat: 0, protein: 0 }), { carbs: 0, fat: 0, protein: 0 });
});

test("splitInteger fecha exatamente o total", () => {
  assert.deepEqual(splitInteger(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(splitInteger(65, [20, 35, 15, 30]), [13, 23, 10, 19]);
  assert.deepEqual(splitInteger(7, [0, 0]), [4, 3]);
  assert.deepEqual(splitInteger(5, []), []);
});

test("metas por refeição: dividir, ajustar à meta do dia, ajustar a última e limpar", () => {
  const daily = { kcal: 2000, carbs: 250, fat: 65, protein: 100 };
  const meals = distributeMealGoals(daily, DEFAULT_MEAL_SLOTS);
  assert.ok(hasMealGoals(meals));
  assert.deepEqual(meals.map((m) => m.goals!.kcal), [400, 700, 300, 600]);
  assert.deepEqual(sumMealGoals(meals), daily);

  const bigger = { kcal: 2500, carbs: 300, fat: 80, protein: 150 };
  const fitted = fitMealGoalsToDaily(bigger, meals);
  assert.deepEqual(sumMealGoals(fitted), bigger);
  assert.equal(fitted[1]!.goals!.kcal, 875); // 35%

  const changed = meals.map((m) => (m.id === "cafe" ? { ...m, goals: { ...m.goals!, kcal: 500 } } : m));
  const adjusted = adjustLastMeal(daily, changed);
  assert.deepEqual(sumMealGoals(adjusted), daily);
  assert.equal(adjusted.find((m) => m.id === "jantar")!.goals!.kcal, 500);

  const cleared = clearMealGoals(meals);
  assert.ok(!hasMealGoals(cleared));
  assert.ok(cleared.every((m) => !("goals" in m)));
  assert.ok(!hasMealGoals([]));
  // Refeições criadas pelo usuário dividem em partes iguais.
  const custom = distributeMealGoals(daily, [{ id: "x", name: "X", order: 0 }, { id: "y", name: "Y", order: 1 }]);
  assert.deepEqual(custom.map((m) => m.goals!.kcal), [1000, 1000]);
});
