import assert from "node:assert/strict";
import { test } from "node:test";
import type { FavoriteMeal } from "@fit-happens/shared";
import { favoriteMealKcal, findSameName, scaledItem } from "./favoriteMealsLogic";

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
