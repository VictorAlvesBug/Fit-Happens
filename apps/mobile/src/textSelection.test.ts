import assert from "node:assert/strict";
import { test } from "node:test";
import { shouldUndoSelectAll, type SelectionState } from "./textSelection";

const base: SelectionState = {
  now: 10_000,
  lastTyped: 0,
  lastGrew: 0,
  lastTouch: 0,
  typedSinceFocus: false,
  multiline: false,
  textLength: 1,
  selection: { start: 0, end: 1 },
};

test("tocar num campo com texto seleciona tudo e isso vale", () => {
  assert.equal(shouldUndoSelectAll({ ...base, lastTouch: 9_900 }), false);
});

test("seleção do texto inteiro logo depois de digitar é desfeita", () => {
  assert.equal(shouldUndoSelectAll({ ...base, lastTyped: 9_800, typedSinceFocus: true }), true);
});

test("digitar 1, esperar e o Android selecionar tudo de novo sem toque: desfaz (o 00 não apaga o 1)", () => {
  assert.equal(shouldUndoSelectAll({ ...base, lastTyped: 7_000, lastTouch: 5_000, typedSinceFocus: true }), true);
});

test("tocar de novo no campo já digitado ainda pode selecionar tudo", () => {
  assert.equal(shouldUndoSelectAll({ ...base, lastTyped: 7_000, lastTouch: 9_800, typedSinceFocus: true }), false);
});

test("cursor ou seleção parcial nunca é desfeito", () => {
  assert.equal(shouldUndoSelectAll({ ...base, textLength: 3, selection: { start: 3, end: 3 }, lastTyped: 9_900, typedSinceFocus: true }), false);
  assert.equal(shouldUndoSelectAll({ ...base, textLength: 3, selection: { start: 1, end: 3 }, lastTyped: 9_900, typedSinceFocus: true }), false);
});

test("na web a seleção da pessoa nunca é desfeita (mouse não gera toque)", () => {
  assert.equal(shouldUndoSelectAll({ ...base, web: true, lastTyped: 9_800, typedSinceFocus: true }), false);
  assert.equal(shouldUndoSelectAll({ ...base, web: true, lastTyped: 7_000, lastTouch: 0, typedSinceFocus: true }), false);
});
