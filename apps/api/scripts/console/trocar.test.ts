import assert from "node:assert/strict";
import { test } from "node:test";
import { type FoodLike, type Group, candidates, findByText, isOld, norm, pickReplacement, swapIngredients } from "./trocar.ts";

const f = (id: string, name: string, brand?: string, pts = 0): FoodLike => ({
  _id: id, name, brand, per100g: Object.fromEntries(Array.from({ length: pts }, (_, i) => [`n${i}`, 1])), servings: [],
});

test("norm ignora (old), acentos, caixa e pontuação", () => {
  assert.equal(norm("Açucar refinado (old)"), "acucar refinado");
  assert.equal(norm("Sal,  refinado, moído"), "sal refinado moido");
  assert.ok(isOld({ name: "Whey Protein (old)" }));
  assert.ok(!isOld({ name: "Whey Protein" }));
});

test("prefere mesmo nome e marca; depois mesmo nome; depois o grupo", () => {
  const valid = [f("a", "Açúcar Refinado", "Ver marca", 5), f("b", "Açúcar Refinado", "União", 3), f("c", "Farinha de Aveia", undefined, 5)];
  assert.deepEqual(pickReplacement(f("x", "Açúcar Refinado (old)", "União"), valid, [])?.to._id, "b");
  assert.equal(pickReplacement(f("x", "Açucar refinado (old)", "Petribu"), valid, [])?.why, "mesmo nome");
  assert.equal(pickReplacement(f("x", "Açucar refinado (old)", "Petribu"), valid, [])?.to._id, "a");
  const groups: Group[] = [{ name: /^(farinha de aveia|aveia, farinha)/i }];
  const p = pickReplacement(f("y", "Aveia, farinha, cru (old)", "Taco"), valid, groups);
  assert.equal(p?.to._id, "c");
  assert.equal(p?.why, "mesmo grupo");
  assert.equal(pickReplacement(f("z", "Quinoa (old)"), valid, groups), undefined);
});

test("swapIngredients troca só alimentos do mapa e descarta porção que não existe", () => {
  const to: FoodLike = { ...f("new", "Sal"), servings: [{ name: "colher de sopa", grams: 18 }] };
  const map = new Map([["old1", to]]);
  const r = swapIngredients(
    [
      { type: "food", refId: "old1", grams: 5, serving: { name: "pitada", quantity: 1 } },
      { type: "food", refId: "old1", grams: 18, serving: { name: "colher de sopa", quantity: 1 } },
      { type: "recipe", refId: "old1", grams: 100 },
      { type: "food", refId: "other", grams: 10 },
    ],
    map,
  );
  assert.equal(r.changed, 2);
  assert.equal(r.ingredients[0]!.refId, "new");
  assert.equal(r.ingredients[0]!.serving, undefined);
  assert.deepEqual(r.ingredients[1]!.serving, { name: "colher de sopa", quantity: 1 });
  assert.equal(r.ingredients[2]!.refId, "old1");
  assert.equal(r.ingredients[3]!.refId, "other");
});

test("marca com complemento ainda é a mesma marca", () => {
  const valid = [f("it", "Leite Uht Desnatado Italac", "Leite Desnatado", 6), f("pi", "leite desnatado rico em calcio", "piracanjuba", 6)];
  const groups: Group[] = [{ name: /^leite.*desnatado/i }];
  const p = pickReplacement(f("o", "Leite Desnatado (old)", "Piracanjuba (+ cálcio)"), valid, groups);
  assert.equal(p?.to._id, "pi");
});

test("candidates e findByText", () => {
  const foods = [f("1", "Ovo Cozido", undefined, 4), f("2", "Ovo", "Granja", 6), f("3", "Whey", "Growth", 5)];
  assert.deepEqual(candidates(f("x", "Ovo inteiro (old)", "Taco"), foods).map((x) => x._id), ["2", "1"]);
  assert.deepEqual(findByText("ovo (granja)", foods).map((x) => x._id), ["2"]);
  assert.deepEqual(findByText("Whey", foods).map((x) => x._id), ["3"]);
});
