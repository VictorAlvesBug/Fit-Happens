import { test } from "node:test";
import assert from "node:assert/strict";
import {
  csvTemplate,
  formatDecimal,
  formatServings,
  normalizeCsvKey,
  parseBrDate,
  parseCsv,
  parseDecimal,
  parseServings,
  toCsv,
} from "./csv.ts";

test("parseCsv: BOM, separador ; e cabeçalho normalizado", () => {
  const csv = parseCsv("﻿Nome;Peso Pronto (g);Açúcar\r\nArroz;100;0\r\n");
  assert.equal(csv.separator, ";");
  assert.deepEqual(csv.rawHeader, ["Nome", "Peso Pronto (g)", "Açúcar"]);
  assert.deepEqual(csv.header, ["nome", "peso_pronto_g", "acucar"]);
  assert.deepEqual(csv.rows, [{ line: 2, cells: ["Arroz", "100", "0"] }]);
});

test("parseCsv: sem BOM dá o mesmo resultado", () => {
  assert.deepEqual(parseCsv("a;b\n1;2\n"), parseCsv("﻿a;b\n1;2\n"));
});

test("parseCsv: aspas com ; e aspas duplas dentro, e quebra de linha dentro de aspas", () => {
  const csv = parseCsv('nome;obs\n"Bolo; de ""vó""";"linha 1\nlinha 2"\nPão;ok\n');
  assert.deepEqual(csv.rows[0], { line: 2, cells: ['Bolo; de "vó"', "linha 1\nlinha 2"] });
  // O registro seguinte começa na linha 4 (a anterior ocupou duas).
  assert.deepEqual(csv.rows[1], { line: 4, cells: ["Pão", "ok"] });
});

test("parseCsv: linhas em branco são ignoradas mas contam na numeração", () => {
  const csv = parseCsv("a;b\n\n1;2\n ; \n\n3;4");
  assert.deepEqual(
    csv.rows.map((r) => [r.line, r.cells[0]]),
    [
      [3, "1"],
      [6, "3"],
    ],
  );
});

test("parseCsv: colunas extras e linhas mais curtas são mantidas como vieram", () => {
  const csv = parseCsv("nome;kcal;coluna_qualquer\nArroz;128;x;sobra\nFeijão\n");
  assert.deepEqual(csv.header, ["nome", "kcal", "coluna_qualquer"]);
  assert.deepEqual(csv.rows[0]!.cells, ["Arroz", "128", "x", "sobra"]);
  assert.deepEqual(csv.rows[1]!.cells, ["Feijão"]);
});

test("parseCsv: aceita vírgula ou tab quando o cabeçalho não tem ;", () => {
  assert.equal(parseCsv("a,b\n1,2").separator, ",");
  assert.deepEqual(parseCsv("a\tb\n1\t2").rows[0]!.cells, ["1", "2"]);
});

test("parseDecimal: vírgula, ponto, milhar, vazio e inválido", () => {
  assert.equal(parseDecimal("1,5"), 1.5);
  assert.equal(parseDecimal("1.5"), 1.5);
  assert.equal(parseDecimal(" 12 "), 12);
  assert.equal(parseDecimal("1.234,5"), 1234.5);
  assert.equal(parseDecimal("1,234.5"), 1234.5);
  assert.equal(parseDecimal(",5"), 0.5);
  assert.equal(parseDecimal(""), null);
  assert.equal(parseDecimal(undefined), null);
  assert.ok(Number.isNaN(parseDecimal("abc")));
  assert.ok(Number.isNaN(parseDecimal("1,2,3")));
});

test("parseBrDate: dd/MM/aaaa, ISO e datas inexistentes", () => {
  assert.equal(parseBrDate("03/11/2026"), "2026-11-03");
  assert.equal(parseBrDate("3/1/2026"), "2026-01-03");
  assert.equal(parseBrDate("2026-11-03"), "2026-11-03");
  assert.equal(parseBrDate("31/02/2026"), null);
  assert.equal(parseBrDate("29/02/2024"), "2024-02-29");
  assert.equal(parseBrDate("11-03-2026"), null);
  assert.equal(parseBrDate(""), null);
});

test("porções: lê e escreve nome=gramas separados por |", () => {
  assert.deepEqual(parseServings("colher de sopa=15|pote=500"), [
    { name: "colher de sopa", grams: 15 },
    { name: "pote", grams: 500 },
  ]);
  assert.deepEqual(parseServings("fatia = 12,5"), [{ name: "fatia", grams: 12.5 }]);
  assert.deepEqual(parseServings(""), []);
  assert.throws(() => parseServings("pote"), /Porção inválida/);
  assert.throws(() => parseServings("pote=0"), /Porção inválida/);
  assert.equal(formatServings([{ name: "pote", grams: 170 }, { name: "fatia", grams: 12.5 }]), "pote=170|fatia=12,5");
});

test("toCsv: BOM, vírgula decimal e aspas quando preciso; volta igual pelo parseCsv", () => {
  const text = toCsv([
    ["nome", "kcal"],
    ['Bolo; "da vó"', 330.456],
    ["Pão", null],
  ]);
  assert.ok(text.startsWith("﻿"));
  assert.ok(text.includes('"Bolo; ""da vó"""'));
  assert.ok(text.includes("330,46"));
  const back = parseCsv(text);
  assert.deepEqual(back.rows.map((r) => r.cells), [
    ['Bolo; "da vó"', "330,46"],
    ["Pão", ""],
  ]);
  assert.equal(formatDecimal(-0.001), "0");
  assert.equal(normalizeCsvKey(" Código de Barras "), "codigo_de_barras");
});

test("templates: cabeçalho certo e exemplos que o parser entende", () => {
  const foods = parseCsv(csvTemplate("foods"));
  assert.equal(foods.header.join(";"), "nome;marca;codigo_barras;kcal;carb;gord;prot;fibra;acucar;gord_sat;sodio_mg;porcoes");
  assert.equal(foods.rows.length, 2);
  const entries = parseCsv(csvTemplate("entries", "2026-12-10"));
  assert.equal(entries.header.join(";"), "data;refeicao;alimento;quantidade;unidade;kcal;carb;gord;prot;anotacao");
  assert.equal(entries.rows[0]!.cells[0], "10/12/2026");
  assert.equal(parseCsv("Data,Peso\n2025-05-12,70.0\n").header.join(";"), "data;peso"); // arquivo de outro app
  assert.equal(parseCsv(csvTemplate("body")).header.join(";"), "data;peso;anotacao");
  assert.equal(parseCsv(csvTemplate("recipes")).header.join(";"), "receita;porcoes;peso_pronto_g;ingrediente;quantidade;unidade;descricao");
});
