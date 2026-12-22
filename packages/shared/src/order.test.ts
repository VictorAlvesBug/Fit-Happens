import assert from "node:assert/strict";
import { test } from "node:test";
import type { DiaryEntry } from "./types.ts";
import { byEntryOrder, entryOrderKey, placeKeys } from "./order.ts";

const e = (id: string, ms: number, sortKey?: number) =>
  ({ _id: id, createdAt: new Date(ms).toISOString(), ...(sortKey != null ? { sortKey } : {}) }) as DiaryEntry;

test("sem sortKey vale a hora do lançamento; com sortKey vale ela", () => {
  assert.equal(entryOrderKey(e("a", 1000)), 1000);
  assert.equal(entryOrderKey(e("a", 1000, 5)), 5);
  const list = [e("c", 3000), e("a", 1000), e("b", 2000, 500)];
  assert.deepEqual(list.sort(byEntryOrder).map((x) => x._id), ["b", "a", "c"]);
});

test("placeKeys: entre dois itens, no começo e no fim", () => {
  const sib = [e("a", 1000), e("b", 2000), e("c", 3000)];
  const [mid] = placeKeys(sib, 1, "c");
  assert.ok(mid! > 2000 && mid! < 3000);
  const [first] = placeKeys(sib, 1, "a");
  assert.ok(first! < 1000);
  const [last] = placeKeys(sib, 1, null);
  assert.ok(last! > 3000);
  assert.deepEqual(placeKeys([], 2, null).length, 2);
});

test("placeKeys com vários itens mantém a ordem e fica entre os vizinhos", () => {
  const sib = [e("a", 1000), e("b", 2000)];
  const keys = placeKeys(sib, 3, "b");
  assert.equal(keys.length, 3);
  assert.ok(keys[0]! > 1000 && keys[0]! < keys[1]! && keys[1]! < keys[2]! && keys[2]! < 2000);
});

test("antes de um id desconhecido vai para o fim", () => {
  const [k] = placeKeys([e("a", 1000)], 1, "zzz");
  assert.ok(k! > 1000);
});
