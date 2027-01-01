import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inDateRanges, isImportedFood, readListOptions, sortListed } from "./listing.ts";

const opts = (q: string) => readListOptions(new URLSearchParams(q));
const item = (name: string, createdAt: string, updatedAt = createdAt) => ({ name, createdAt, updatedAt });
const list = [item("Banana", "2026-12-02T00:00:00.000Z", "2026-12-30T00:00:00.000Z"), item("aveia", "2026-12-15T00:00:00.000Z"), item("Cacau", "2026-11-10T00:00:00.000Z", "2026-12-28T00:00:00.000Z")];

describe("ordem e filtros das listas de Meus itens", () => {
  test("padrão: alfabética A→Z, sem filtros", () => {
    const o = opts("");
    assert.deepEqual(sortListed(list, o).map((x) => x.name), ["aveia", "Banana", "Cacau"]);
    assert.deepEqual(o.origins, []);
  });
  test("Z→A", () => assert.deepEqual(sortListed(list, opts("order=desc")).map((x) => x.name), ["Cacau", "Banana", "aveia"]));
  test("criação: mais recentes primeiro por padrão, e o sentido inverte", () => {
    assert.deepEqual(sortListed(list, opts("sort=created")).map((x) => x.name), ["aveia", "Banana", "Cacau"]);
    assert.deepEqual(sortListed(list, opts("sort=created&order=asc")).map((x) => x.name), ["Cacau", "Banana", "aveia"]);
  });
  test("modificação: quem nunca foi editado vale pela criação", () => {
    assert.deepEqual(sortListed(list, opts("sort=updated")).map((x) => x.name), ["Banana", "Cacau", "aveia"]);
  });
  test("intervalos de criação e de edição", () => {
    const o = opts("createdFrom=2026-12-01T00:00:00.000Z&updatedTo=2026-12-29T00:00:00.000Z");
    assert.deepEqual(list.filter((x) => inDateRanges(x, o)).map((x) => x.name), ["aveia"]);
  });
  test("importado: planilha do app (imported) ou script (mfp-import); quem digitou não conta", () => {
    assert.equal(isImportedFood({ source: "user", imported: true }), true);
    assert.equal(isImportedFood({ source: "mfp-import" }), true);
    assert.equal(isImportedFood({ source: "user" }), false);
    assert.deepEqual(opts("origin=imported,mine").origins, ["imported", "mine"]);
  });
  test("origens: várias, sem repetir, e recusa as desconhecidas", () => {
    assert.deepEqual(opts("origin=mine,taco,mine").origins, ["mine", "taco"]);
    assert.throws(() => opts("origin=xx"), { status: 400 });
    assert.throws(() => opts("sort=x"), { status: 400 });
    assert.throws(() => opts("order=x"), { status: 400 });
    assert.throws(() => opts("updatedFrom=ontem"), { status: 400 });
  });
});

test("favorite: only/not filtra pelos ids da estrela; sem valor, não filtra", async () => {
  const { byFavorite, readListOptions } = await import("./listing");
  const list = [{ _id: "a" }, { _id: "b" }, { _id: "c" }];
  const favs = new Set(["b"]);
  const opt = (q: string) => readListOptions(new URLSearchParams(q));
  assert.deepEqual(byFavorite(list, opt(""), favs).map((x) => x._id), ["a", "b", "c"]);
  assert.deepEqual(byFavorite(list, opt("favorite=only"), favs).map((x) => x._id), ["b"]);
  assert.deepEqual(byFavorite(list, opt("favorite=not"), favs).map((x) => x._id), ["a", "c"]);
  assert.throws(() => opt("favorite=x"));
});
