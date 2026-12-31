import assert from "node:assert/strict";
import { test } from "node:test";
import type { FavoriteMeal } from "@fit-happens/shared";
import { favoriteMealKcal, findSameName, firstEmptyMealId, scaledItem } from "./favoriteMealsLogic";

const item = { type: "food" as const, refId: "a", name: "Pão", grams: 50, serving: { name: "fatia", quantity: 2 }, kcal: 120 };
const meal = (id: string, name: string): FavoriteMeal => ({ id, name, items: [item] });

test("findSameName acha pelo nome sem diferenciar maiúsculas nem espaços nas pontas", () => {
  const list = [meal("1", "Café reforçado"), meal("2", "Marmita")];
  assert.equal(findSameName(list, "  café REFORÇADO ")?.id, "1");
  assert.equal(findSameName(list, "Jantar"), undefined);
  assert.equal(findSameName(list, ""), undefined);
});

test("findSameName ignora a própria favorita (editar sem mudar o nome não é repetição)", () => {
  const list = [meal("1", "Café")];
  assert.equal(findSameName(list, "Café", "1"), undefined);
  assert.equal(findSameName(list, "Café", "2")?.id, "1");
});

// O aviso "já existe" olha a lista de antes de abrir a folha: a favorita recém-salva não conta contra ela mesma.
test("a lista de antes de salvar não tem o nome; depois de salvar, ela passaria a ter", () => {
  const before: FavoriteMeal[] = [];
  const after = [...before, meal("1", "Café reforçado")];
  assert.equal(findSameName(before, "Café reforçado"), undefined);
  assert.equal(findSameName(after, "Café reforçado")?.id, "1");
});

test("scaledItem escala gramas, calorias, porção e prato de receita personalizada", () => {
  const r = scaledItem({ ...item, type: "recipe", ingredients: [{ type: "food", refId: "x", grams: 100 }] }, 4);
  assert.equal(r.grams, 100);
  assert.equal(r.kcal, 240);
  assert.equal(r.serving?.quantity, 4);
  assert.equal(r.ingredients?.[0]?.grams, 200);
  assert.equal(scaledItem(item, 0).grams, 0);
});

test("favoriteMealKcal soma as calorias dos itens", () => {
  assert.equal(favoriteMealKcal({ items: [item, { ...item, kcal: 30 }] }), 150);
});

const withMacros = { ...item, carbs: 20, fat: 3.5, protein: 4 };

test("scaledItem escala também os macros salvos", () => {
  const half = scaledItem(withMacros, 1);
  assert.equal(half.carbs, 10);
  assert.equal(half.fat, 1.8);
  assert.equal(half.protein, 2);
});

test("favoriteMealLine: kcal e macros separados por ponto, sem contar itens; sem macros salvos ou desligados, só kcal", async () => {
  const { favoriteMealLine } = await import("./favoriteMealsLogic");
  const f = (n: number, d = 1) => n.toLocaleString("pt-BR", { maximumFractionDigits: d });
  const m = { items: [withMacros, { ...withMacros, kcal: 80, carbs: 10, fat: 1.5, protein: 6 }] };
  assert.equal(favoriteMealLine(m, true, f), "200 kcal · C 30 g · G 5 g · P 10 g");
  assert.equal(favoriteMealLine(m, false, f), "200 kcal");
  assert.equal(favoriteMealLine({ items: [item, withMacros] }, true, f), "240 kcal"); // favorita antiga: sem macros
});

test("appliesTo e sortForMeal: sem refeições marcadas serve para todas; as da refeição vêm primeiro", async () => {
  const { appliesTo, sortForMeal } = await import("./favoriteMealsLogic");
  const any = { id: "a", mealIds: undefined };
  const cafe = { id: "b", mealIds: ["cafe"] };
  const almoco = { id: "c", mealIds: ["almoco"] };
  assert.equal(appliesTo(any, "cafe"), true);
  assert.equal(appliesTo(cafe, "cafe"), true);
  assert.equal(appliesTo(almoco, "cafe"), false);
  assert.equal(appliesTo(almoco, null), true); // "Todas"
  assert.deepEqual(sortForMeal([any, almoco, cafe], "cafe").map((m) => m.id), ["b", "a", "c"]);
});

test("withoutNewFields tira mealIds e macros (API antiga) e mantém o resto", async () => {
  const { withoutNewFields } = await import("./favoriteMealsLogic");
  const out = withoutNewFields({ id: "1", name: "Café", items: [withMacros], mealIds: ["cafe"] });
  assert.equal("mealIds" in out, false);
  assert.deepEqual(out.items[0], item);
});

test("firstEmptyMealId: só a primeira refeição vazia, na ordem do dia", () => {
  assert.equal(firstEmptyMealId(["cafe", "almoco", "jantar"], []), "cafe");
  assert.equal(firstEmptyMealId(["cafe", "almoco", "jantar"], ["cafe"]), "almoco");
  assert.equal(firstEmptyMealId(["cafe", "almoco", "jantar"], ["cafe", "jantar"]), "almoco");
  assert.equal(firstEmptyMealId(["cafe", "almoco"], ["cafe", "almoco", "cafe"]), null);
});
