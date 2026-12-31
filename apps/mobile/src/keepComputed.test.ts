import assert from "node:assert/strict";
import { test } from "node:test";
import type { DiaryEntry } from "@fit-happens/shared";
import { keepComputed } from "./keepComputed.ts";

const base = { _id: "1", type: "recipe", mealSlotId: "almoco", date: "2026-12-31" } as unknown as DiaryEntry;

test("mantém origem e etiquetas do cache quando a resposta não traz", () => {
  const old = { ...base, origin: { source: "taco", ownerId: null }, foodStatus: "outdated", recipeStatus: "custom" } as DiaryEntry;
  const out = keepComputed(old, { ...base, mealSlotId: "jantar" });
  assert.equal(out.mealSlotId, "jantar");
  assert.equal(out.recipeStatus, "custom");
  assert.equal(out.foodStatus, "outdated");
  assert.deepEqual(out.origin, { source: "taco", ownerId: null });
});

test("o que o servidor devolve vale mais que o cache", () => {
  const old = { ...base, recipeStatus: "custom" } as DiaryEntry;
  assert.equal(keepComputed(old, { ...base, recipeStatus: "deleted" } as DiaryEntry).recipeStatus, "deleted");
  assert.equal(keepComputed(undefined, base), base);
});
