import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { textFingerprint } from "@fit-happens/shared";
import { parseChangeHints, resolveFieldChange, resolveTextChange } from "./conflict.ts";

const T = ["grams", "serving", "date", "mealSlotId"];
const at = Date.parse("2026-12-26T21:00:00Z");
const hints = (base: Record<string, unknown>) => ({ at, base });

describe("parseChangeHints", () => {
  const req = (h: Record<string, string>) => new Request("http://x", { headers: h });
  test("sem cabeçalhos: nulo (comportamento antigo)", () => assert.equal(parseChangeHints(req({})), null));
  test("cabeçalhos válidos", () => assert.deepEqual(parseChangeHints(req({ "x-changed-at": "1000", "x-base": encodeURIComponent('{"grams":150,"t":"ação"}') })), { at: 1000, base: { grams: 150, t: "ação" } }));
  test("malformados: nulo", () => {
    assert.equal(parseChangeHints(req({ "x-changed-at": "abc", "x-base": "{}" })), null);
    assert.equal(parseChangeHints(req({ "x-changed-at": "1", "x-base": "[" })), null);
    assert.equal(parseChangeHints(req({ "x-changed-at": "1", "x-base": "[1]" })), null);
  });
});

describe("resolveFieldChange", () => {
  test("ninguém mexeu: aplica", () => {
    const r = resolveFieldChange({ grams: 200 }, hints({ grams: 150 }), { grams: 150 }, undefined, T);
    assert.deepEqual(r, { apply: { grams: 200 }, conflicts: [], winner: null });
  });
  test("outro aparelho já deixou o mesmo valor: sem conflito", () => {
    const r = resolveFieldChange({ grams: 200 }, hints({ grams: 150 }), { grams: 200 }, "2026-12-26T22:00:00Z", T);
    assert.equal(r.conflicts.length, 0);
  });
  test("campos diferentes: aplica o seu e não há conflito", () => {
    const r = resolveFieldChange({ grams: 200 }, hints({ grams: 150 }), { grams: 150, mealSlotId: "jantar" }, "2026-12-26T22:00:00Z", T);
    assert.deepEqual(r.apply, { grams: 200 });
    assert.equal(r.winner, null);
  });
  test("mesmo campo, o outro é mais novo: vale o outro e não grava o campo", () => {
    const r = resolveFieldChange({ grams: 200, date: "2026-12-27" }, hints({ grams: 150, date: "2026-12-26" }), { grams: 180, date: "2026-12-26" }, "2026-12-26T22:00:00Z", T);
    assert.equal(r.winner, "theirs");
    assert.deepEqual(r.apply, { date: "2026-12-27" });
    assert.deepEqual(r.conflicts, [{ key: "grams", mine: 200, theirs: 180 }]);
  });
  test("mesmo campo, o seu é mais novo: grava o seu e avisa", () => {
    const r = resolveFieldChange({ grams: 200 }, hints({ grams: 150 }), { grams: 180 }, "2026-12-26T20:00:00Z", T);
    assert.equal(r.winner, "mine");
    assert.deepEqual(r.apply, { grams: 200 });
    assert.equal(r.conflicts[0]!.theirs, 180);
  });
  test("sem horário no servidor (lançamento antigo): vale o seu", () => {
    assert.equal(resolveFieldChange({ grams: 200 }, hints({ grams: 150 }), { grams: 180 }, undefined, T).winner, "mine");
  });
  test("porção: ausente e nula são iguais", () => {
    const r = resolveFieldChange({ serving: null }, hints({ serving: undefined }), {}, undefined, T);
    assert.equal(r.conflicts.length, 0);
  });
  test("campo sem base ou fora da lista não passa pela detecção", () => {
    const r = resolveFieldChange({ grams: 200, name: "x" }, hints({}), { grams: 180 }, "2026-12-26T22:00:00Z", T);
    assert.equal(r.conflicts.length, 0);
    assert.deepEqual(r.apply, { grams: 200, name: "x" });
  });
});

describe("resolveTextChange", () => {
  const fp = textFingerprint;
  test("nota mudada em outro aparelho depois: vale a outra", () => {
    const r = resolveTextChange("minha", hints({ text: fp("original") }), "dela", "2026-12-26T22:00:00Z");
    assert.equal(r.winner, "theirs");
    assert.deepEqual(r.apply, {});
  });
  test("nota igual à base: aplica", () => {
    assert.equal(resolveTextChange("minha", hints({ text: fp("original") }), "original", undefined).winner, null);
  });
});
