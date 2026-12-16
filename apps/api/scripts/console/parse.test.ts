import assert from "node:assert/strict";
import { test } from "node:test";
import { parseJson, splitArgs, tokenize, toFilter } from "./parse.ts";

test("tokenize mantém JSON e aspas juntos", () => {
  assert.deepEqual(tokenize('listar foods {"name": "arroz branco", "kcal": {"$gt": 1}} --limite 5'), [
    "listar", "foods", '{"name": "arroz branco", "kcal": {"$gt": 1}}', "--limite", "5",
  ]);
  assert.throws(() => tokenize('ver foods "abc'));
  assert.throws(() => tokenize("inserir foods {"));
});

test("splitArgs separa opções", () => {
  const a = splitArgs(["foods", "--limite", "5", "--yes", "{}"]);
  assert.deepEqual(a.positional, ["foods", "{}"]);
  assert.deepEqual(a.flags, { limite: "5", yes: true });
});

test("toFilter: objeto ou _id", () => {
  assert.deepEqual(toFilter('{"ownerId":"u1"}'), { ownerId: "u1" });
  assert.deepEqual(toFilter("taco:1"), { _id: "taco:1" });
  assert.deepEqual(toFilter(undefined), {});
});

test("parseJson aceita datas estendidas e rejeita lixo", () => {
  const v = parseJson('{"d":{"$date":"2026-12-16T00:00:00Z"}}');
  assert.ok(v.d instanceof Date);
  assert.throws(() => parseJson("[1]"), /inválido/);
  assert.throws(() => parseJson("{x"), /inválido/);
});
