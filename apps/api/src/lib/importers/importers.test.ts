import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { kcalLooksInconsistent } from "@fit-happens/shared";
import { mapPersonalNutrients, personalToFoods, type PersonalFoodsFile } from "./personal.ts";
import { tacoToFoods, type TacoFile } from "./taco.ts";

const dataDir = new URL("../../../../../data/", import.meta.url);
const taco = JSON.parse(readFileSync(new URL("taco.json", dataDir), "utf8")) as TacoFile;
const personal = JSON.parse(readFileSync(new URL("alimentos-pessoais.json", dataDir), "utf8")) as PersonalFoodsFile;

describe("TACO", () => {
  const foods = tacoToFoods(taco);

  test("592 alimentos com ids únicos", () => {
    assert.equal(foods.length, 592);
    assert.equal(new Set(foods.map((f) => f._id)).size, 592);
  });

  test("todos são do sistema, verificados e com macros numéricos", () => {
    for (const f of foods) {
      assert.equal(f.ownerId, null);
      assert.equal(f.visibility, "system");
      assert.equal(f.source, "taco");
      assert.equal(f.verified, true);
      for (const k of ["kcal", "carbsTotal", "fat", "protein"] as const) {
        assert.equal(typeof f.per100g[k], "number", `${f.name}: ${k}`);
        assert.ok(f.per100g[k] >= 0, `${f.name}: ${k} negativo`);
      }
    }
  });

  test("valores conferem com a planilha oficial", () => {
    const byId = Object.fromEntries(foods.map((f) => [f._id, f]));
    assert.equal(byId["taco:3"]?.name, "Arroz, tipo 1, cozido");
    assert.deepEqual(
      { kcal: byId["taco:3"]?.per100g.kcal, carbs: byId["taco:3"]?.per100g.carbsTotal, fiber: byId["taco:3"]?.per100g.fiber },
      { kcal: 128, carbs: 28.06, fiber: 1.56 },
    );
    // Azeite: "NA" de proteína/carboidrato/fibra vira 0.
    assert.deepEqual(
      { p: byId["taco:259"]?.per100g.protein, c: byId["taco:259"]?.per100g.carbsTotal, fat: byId["taco:259"]?.per100g.fat },
      { p: 0, c: 0, fat: 100 },
    );
  });

  test("micronutrientes por 100 g, com as regras da legenda da TACO", () => {
    const byId = Object.fromEntries(foods.map((f) => [f._id, f.per100g]));
    // Arroz tipo 1 cozido: minerais da aba CMV, ácidos graxos da aba AG ("Tr" = 0), colesterol "NA" = 0.
    assert.deepEqual(
      [byId["taco:3"]?.sodiumMg, byId["taco:3"]?.potassiumMg, byId["taco:3"]?.calciumMg, byId["taco:3"]?.ironMg, byId["taco:3"]?.cholesterolMg],
      [1.2, 14.67, 3.54, 0.08, 0],
    );
    assert.deepEqual(
      [byId["taco:3"]?.saturatedFat, byId["taco:3"]?.monounsaturatedFat, byId["taco:3"]?.polyunsaturatedFat],
      [0.2, 0, 0],
    );
    for (const [id, n] of Object.entries(byId)) {
      // Açúcar não existe na TACO.
      assert.equal(n.sugars, null, id);
      for (const k of ["fiber", "sodiumMg", "potassiumMg", "calciumMg", "ironMg", "cholesterolMg", "saturatedFat", "transFat"] as const) {
        const v = n[k];
        assert.ok(v == null || v >= 0, `${id}: ${k} negativo`);
      }
    }
    // Quase todos têm os minerais; ácidos graxos faltam só onde a TACO não analisou.
    assert.ok(foods.filter((f) => f.per100g.sodiumMg == null).length < 15);
    assert.ok(foods.filter((f) => f.per100g.saturatedFat != null).length > 450);
  });

  test("calorias coerentes com os macros na grande maioria", () => {
    const off = foods.filter((f) => f.per100g.kcal > 20 && kcalLooksInconsistent(f.per100g, 0.2));
    // Bebidas alcoólicas (álcool tem 7 kcal/g e não é macro) e poucos outros casos.
    assert.ok(off.length < 15, `${off.length} incoerentes: ${off.map((f) => f.name).join("; ")}`);
  });
});

describe("Alimentos pessoais", () => {
  test("todos os 17 convertem, privados e com ids únicos por usuário", () => {
    const foods = personalToFoods(personal, "user-1");
    assert.equal(foods.length, 17);
    assert.equal(new Set(foods.map((f) => f._id)).size, 17);
    for (const f of foods) {
      assert.equal(f.ownerId, "user-1");
      assert.equal(f.visibility, "private");
      assert.equal(f.source, "mfp-import");
      assert.ok(f.servings.length > 0);
      assert.ok(f._id.startsWith("mfp:user-1:"));
    }
  });

  test("mapeia nomes em português e mantém null como não informado", () => {
    const n = mapPersonalNutrients(
      { kcal: 100, carboidratosTotais: 10, fibras: null, gorduras: 5, proteinas: 3, sodioMg: 12, gordurasSaturadas: 1 },
      "Teste",
    );
    assert.deepEqual(n, { kcal: 100, carbsTotal: 10, fiber: null, fat: 5, protein: 3, sodiumMg: 12, saturatedFat: 1 });
  });

  test("recusa macros ausentes e campos desconhecidos", () => {
    assert.throws(() => mapPersonalNutrients({ kcal: 1, carboidratosTotais: 1, gorduras: 1 }, "X"), /proteinas/);
    assert.throws(
      () => mapPersonalNutrients({ kcal: 1, carboidratosTotais: 1, gorduras: 1, proteinas: 1, vitaminaZ: 2 }, "X"),
      /vitaminaZ/,
    );
  });
});
