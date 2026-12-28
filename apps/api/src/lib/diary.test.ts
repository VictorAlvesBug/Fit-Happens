import assert from "node:assert/strict";
import { test } from "node:test";
import { samePlateAsRecipe } from "./diary.ts";

const food = (refId: string, grams: number) => ({ type: "food" as const, refId, grams });

test("samePlateAsRecipe: mesma proporção em qualquer escala", () => {
  assert.equal(samePlateAsRecipe([food("a", 200), food("b", 100)], [food("a", 100), food("b", 50)]), true);
});

test("samePlateAsRecipe: pesos pequenos com uma casa decimal contam como a receita (3,0 g de ômega 3)", () => {
  const recipe = [food("creatina", 4.4), food("omega", 3)];
  // Prato de 7,4 g na escala de 7,5 g: 4,46 e 3,04 viram 4,5 e 3,0 ao arredondar para 0,1 g.
  assert.equal(samePlateAsRecipe(recipe, [food("creatina", 4.5), food("omega", 3)]), true);
  assert.equal(samePlateAsRecipe(recipe, [food("creatina", 4.4), food("omega", 3)]), true);
});

test("samePlateAsRecipe: diferença real de peso continua sendo ajuste", () => {
  const recipe = [food("creatina", 4.4), food("omega", 3)];
  assert.equal(samePlateAsRecipe(recipe, [food("creatina", 4.4), food("omega", 3.3)]), false);
  assert.equal(samePlateAsRecipe(recipe, [food("creatina", 4.4), food("omega", 3.2)]), false);
  assert.equal(samePlateAsRecipe(recipe, [food("creatina", 4.4)]), false);
});
