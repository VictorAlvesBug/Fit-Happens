import { test } from "node:test";
import assert from "node:assert/strict";
import { capitalizar, padronizarPorcoes } from "./porcoes-case.ts";

test("capitalizar: primeira maiúscula, resto minúsculo", () => {
  assert.equal(capitalizar("colher de sopa"), "Colher de sopa");
  assert.equal(capitalizar("COLHER DE CHÁ"), "Colher de chá");
  assert.equal(capitalizar("xícara"), "Xícara");
});

test("padroniza só as caseiras e preserva as demais", () => {
  const r = padronizarPorcoes([
    { name: "xícara", grams: 128 },
    { name: "Colher de Sopa", grams: 8 },
    { name: "colher de café", grams: 1.3 },
    { name: "fatia", grams: 30 },
    { name: "Pote 170g", grams: 170 },
  ])!;
  assert.deepEqual(r.servings.map((s) => s.name), ["Xícara", "Colher de sopa", "Colher de café", "fatia", "Pote 170g"]);
  assert.equal(r.mudancas.length, 3);
});

test("já padronizado não muda", () => {
  assert.equal(padronizarPorcoes([{ name: "Xícara", grams: 1 }, { name: "fatia", grams: 2 }]), null);
});

test("duplicada vira uma só, ficando a última", () => {
  const r = padronizarPorcoes([{ name: "Xícara", grams: 100 }, { name: "xícara", grams: 128 }])!;
  assert.deepEqual(r.servings, [{ name: "Xícara", grams: 128 }]);
  assert.match(r.mudancas[0]!, /duplicada/);
});
