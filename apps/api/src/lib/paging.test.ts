import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { MAX_PAGE, pageOf, readPage } from "./paging.ts";

const params = (q: string) => new URLSearchParams(q);

describe("paginação das listas", () => {
  test("sem limit a lista vem inteira (apps antigos)", () => {
    assert.equal(readPage(params("")), null);
    assert.equal(readPage(params("cursor=10")), null);
  });
  test("lê limit e cursor", () => {
    assert.deepEqual(readPage(params("limit=50")), { limit: 50, offset: 0 });
    assert.deepEqual(readPage(params("limit=50&cursor=100")), { limit: 50, offset: 100 });
  });
  test("recusa valores inválidos", () => {
    for (const q of ["limit=0", "limit=-1", "limit=abc", "limit=1.5", `limit=${MAX_PAGE + 1}`, "limit=10&cursor=-1", "limit=10&cursor=x"]) {
      assert.throws(() => readPage(params(q)), { status: 400 }, q);
    }
  });
  test("fatia e devolve o próximo cursor até a última página", () => {
    const list = Array.from({ length: 5 }, (_, i) => i);
    assert.deepEqual(pageOf(list, { limit: 2, offset: 0 }), { items: [0, 1], nextCursor: "2" });
    assert.deepEqual(pageOf(list, { limit: 2, offset: 2 }), { items: [2, 3], nextCursor: "4" });
    assert.deepEqual(pageOf(list, { limit: 2, offset: 4 }), { items: [4], nextCursor: null });
    assert.deepEqual(pageOf(list, { limit: 5, offset: 0 }), { items: list, nextCursor: null });
    assert.deepEqual(pageOf(list, { limit: 2, offset: 9 }), { items: [], nextCursor: null });
  });
});
