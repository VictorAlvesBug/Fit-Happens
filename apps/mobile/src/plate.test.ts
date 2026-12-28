import assert from "node:assert/strict";
import { test } from "node:test";
import type { Nutrients } from "@fit-happens/shared";
import { plateAmount, plateIsValid, plateNutrientsPer100g } from "./plate";

const n = (kcal: number): Nutrients => ({ kcal, carbs: kcal / 4, fat: 0, protein: 0 }) as unknown as Nutrients;

test("campo em branco ou 0 conta como ingrediente fora do prato", () => {
  assert.equal(plateAmount(""), 0);
  assert.equal(plateAmount("  "), 0);
  assert.equal(plateAmount("0"), 0);
  assert.equal(plateAmount("12,5"), 12.5);
  assert.equal(plateAmount("abc"), null);
  assert.equal(plateAmount("-3"), null);
});

test("salada com ingredientes em branco pode ser lançada", () => {
  const texts = ["", "", "20", "25", "55", "", "25", "20", "", "15", "3", ""];
  assert.equal(plateIsValid(texts), true);
  assert.equal(plateIsValid(["", ""]), false);
  assert.equal(plateIsValid(["", "x"]), false);
  assert.equal(plateIsValid([]), false);
});

test("nutrientes por 100 g do prato refletem a soma dos ingredientes", () => {
  // 100 g de algo com 30 kcal/100 g e 50 g de algo com 60 kcal/100 g: 60 kcal em 150 g.
  const items = [
    { per100g: n(30), text: "100" },
    { per100g: n(60), text: "50" },
    { per100g: n(500), text: "" },
  ];
  const per100 = plateNutrientsPer100g(items, 150)!;
  assert.ok(Math.abs(per100.kcal - 40) < 1e-9);
  // lançado de novo em 150 g volta a dar 60 kcal
  assert.ok(Math.abs((per100.kcal * 150) / 100 - 60) < 1e-9);
});

import { plateAgainstRecipe } from "./plate";

test("ingredientes da receita fora do prato voltam desmarcados e o resto vira extra", () => {
  const mk = (refId: string, text = "10"): { type: "food"; refId: string; name: string; per100g: Nutrients; text: string; off?: boolean } => ({ type: "food", refId, name: refId, per100g: n(10), text });
  const rec = ["a", "b", "c"].map((r) => ({ type: "food" as const, refId: r, name: r, per100g: n(10), grams: 100 }));
  const out = plateAgainstRecipe([mk("c", "40"), mk("a", "30"), mk("x", "5")], rec, 0.5, (g) => String(g));
  assert.deepEqual(out.items.map((i) => [i.refId, i.text, !!i.off]), [["a", "30", false], ["b", "50", true], ["c", "40", false], ["x", "5", false]]);
  assert.equal(out.baseCount, 3);
});
