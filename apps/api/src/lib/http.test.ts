import assert from "node:assert/strict";
import { test } from "node:test";
import { zodMessage } from "./http";
import { newFood } from "./schemas";

test("diz o que está errado no código de barras de 15 dígitos", () => {
  const r = newFood.safeParse({ name: "X", barcode: "123456789012345", per100g: {} });
  assert.equal(r.success, false);
  if (!r.success) assert.equal(zodMessage(r.error), "Código de barras deve ter de 8 a 14 dígitos");
});

test("nomeia o campo quando a regra não tem texto próprio", () => {
  const r = newFood.safeParse({ name: "", per100g: {} });
  assert.equal(r.success, false);
  if (!r.success) assert.match(zodMessage(r.error), /Nome/);
});
