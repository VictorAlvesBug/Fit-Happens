import assert from "node:assert/strict";
import { test } from "node:test";
import type { DiaryEntry, Nutrients, ResolvedRecipe } from "@fit-happens/shared";
import { foodDivergences, recipeDivergences } from "./divergences";

const n = (kcal: number, protein = 0, extra: Partial<Nutrients> = {}): Nutrients =>
  ({ kcal, carbsTotal: 0, fiber: null, fat: 0, protein, ...extra }) as Nutrients;
const ing = (refId: string, name: string, grams: number) => ({ type: "food" as const, refId, name, grams, per100g: n(100) });

function entry(over: Partial<DiaryEntry> & { grams?: number }, ings = [ing("a", "Arroz", 200), ing("b", "Azeite", 10)], per = n(150)): DiaryEntry {
  return {
    _id: "e",
    type: "recipe",
    refId: "r",
    grams: over.grams ?? 200,
    snapshot: { name: "Prato", per100g: per, recipe: { servings: 1, totalWeightG: 210, servingGrams: 210, ingredients: ings } },
  } as unknown as DiaryEntry;
}
const recipe = (ings: ReturnType<typeof ing>[], total: number, per = n(150), serving = total) =>
  ({ ingredients: ings, totalWeightG: total, servingGrams: serving, per100g: per }) as unknown as ResolvedRecipe;

test("receita igual ao lançamento não tem divergência", () => {
  const d = recipeDivergences(entry({}), recipe([ing("a", "Arroz", 200), ing("b", "Azeite", 10)], 210))!;
  assert.equal(d.count, 0);
});

test("ingrediente novo, removido e com quantidade diferente, na escala do prato", () => {
  const e = entry({ grams: 210 });
  const r = recipe([ing("a", "Arroz", 180), ing("c", "Brócolis", 60)], 240, n(120));
  const d = recipeDivergences(e, r)!;
  const rows = d.sections.find((s) => s.title.startsWith("Ingredientes"))!.rows;
  const by = Object.fromEntries(rows.map((x) => [x.label, x]));
  assert.equal(by["Arroz"]!.note, "quantidade alterada");
  assert.equal(by["Arroz"]!.mine, "200 g");
  assert.equal(by["Arroz"]!.saved, "157,5 g");
  assert.equal(by["Brócolis"]!.note, "só na receita");
  assert.equal(by["Brócolis"]!.mine, "—");
  assert.equal(by["Azeite"]!.note, "só no lançamento");
  assert.equal(by["Azeite"]!.saved, "—");
  assert.deepEqual(d.sections.at(-1)!.rows.map((x) => x.label), ["Calorias"]);
});

test("diferenças só de arredondamento não contam", () => {
  const d = recipeDivergences(entry({}), recipe([ing("a", "Arroz", 200.04), ing("b", "Azeite", 10)], 210.04, n(150.3)))!;
  assert.equal(d.count, 0);
});

test("outros nutrientes entram na contagem, atrás do sub-link", () => {
  const d = recipeDivergences(entry({}), recipe([ing("a", "Arroz", 200), ing("b", "Azeite", 10)], 210, n(150, 0, { calciumMg: 50 })))!;
  assert.equal(d.more.length, 1);
  assert.equal(d.count, 1);
  assert.equal(d.more[0]!.mine, "—");
});

test("alimento: valor só de um lado aparece com a nota", () => {
  const e = { grams: 150, snapshot: { name: "Iogurte", per100g: n(61, 3.5) } } as unknown as DiaryEntry;
  const d = foodDivergences(e, { per100g: n(68, 4, { calciumMg: 121 }) });
  assert.equal(d.sections[0]!.rows[0]!.label, "Calorias");
  assert.equal(d.more[0]!.note, "só no alimento salvo");
  assert.equal(d.sections[1]!.rows[0]!.mine, "92 kcal");
  assert.equal(d.count, 4);
});
