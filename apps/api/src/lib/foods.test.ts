import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { normalize, rankFoods, termRegex } from "./foods.ts";

describe("busca de alimentos", () => {
  test("ignora acentos e maiúsculas, casando em qualquer parte do nome", () => {
    assert.ok(termRegex("acucar").test("Açúcar, refinado"));
    assert.ok(termRegex("ARRO").test("Arroz, tipo 1, cozido"));
    assert.ok(termRegex("pao").test("Pão, trigo, francês"));
    assert.ok(termRegex("frances").test("Pão, trigo, francês"));
    assert.ok(termRegex("coz").test("Arroz, tipo 1, cozido"));
    assert.ok(termRegex("rroz").test("Arroz, tipo 1, cozido"), "casa no meio da palavra");
    assert.ok(!termRegex("xyz").test("Arroz, tipo 1, cozido"));
  });

  test("escapa caracteres especiais", () => {
    assert.ok(termRegex("(").test("Molho (pronto)"));
    assert.ok(!termRegex(".*").test("Arroz"));
  });

  test("normalize", () => {
    assert.equal(normalize("Feijão Açaí"), "feijao acai");
  });

  test("ordena: do usuário, depois quem começa com o termo, depois nomes curtos", () => {
    const foods = [
      { name: "Bolo, mistura para", ownerId: null },
      { name: "Farinha, de arroz", ownerId: null },
      { name: "Arroz, integral, cozido", ownerId: null },
      { name: "Arroz, tipo 1, cozido", ownerId: null },
      { name: "Meu arroz da vó", ownerId: "u1" },
    ];
    assert.deepEqual(
      rankFoods(foods, "arroz", "u1").map((f) => f.name),
      ["Meu arroz da vó", "Arroz, tipo 1, cozido", "Arroz, integral, cozido", "Farinha, de arroz", "Bolo, mistura para"],
    );
  });
});
