import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { isSafeUrl, parseBlocks, stripMarkdown, tokenizeInline } from "./markdown.ts";

describe("markdown simples", () => {
  test("negrito, link e endereço solto; juntar os pedaços devolve a linha original", () => {
    const line = "Segui o plano **sem açúcar** e veja [o site](https://a.com/x) ou https://b.com/y.";
    const t = tokenizeInline(line);
    assert.equal(t.map((x) => x.raw).join(""), line);
    assert.deepEqual(t.filter((x) => x.type !== "text").map((x) => x.type), ["bold", "link", "url"]);
    const url = t.find((x) => x.type === "url");
    assert.equal(url && "url" in url ? url.url : "", "https://b.com/y"); // o ponto final não entra no endereço
  });

  test("asteriscos soltos, negrito vazio e http (sem s) ficam como texto", () => {
    for (const line of ["2 ** 3 e 4 ** 5", "**", "**  **", "veja http://a.com e [x](http://a.com)"]) {
      const t = tokenizeInline(line);
      assert.equal(t.map((x) => x.raw).join(""), line);
      assert.ok(t.every((x) => x.type === "text"), line);
    }
  });

  test("o nível do título (1, 2 ou 3 cerquilhas) fica no bloco", () => {
    const b = parseBlocks("# A\n## B\n### C");
    assert.deepEqual(b.map((x) => x.level), [1, 2, 3]);
    assert.deepEqual(b.map((x) => x.kind), ["title", "subtitle", "subtitle"]);
  });

  test("título, subtítulo, lista, parágrafo e linha em branco", () => {
    const b = parseBlocks("# Dieta\n\n## Para lembrar\n- Beber **3 L**\n* Fazer o mercado\nTexto solto");
    assert.deepEqual(b.map((x) => x.kind), ["title", "blank", "subtitle", "item", "item", "para"]);
    assert.equal(b[0]!.marker, "# ");
    assert.equal(b[3]!.marker, "- ");
    assert.equal(b[0]!.marker + b[0]!.tokens.map((x) => x.raw).join(""), b[0]!.raw);
    assert.equal(parseBlocks("#sem espaço")[0]!.kind, "para");
  });

  test("só https é seguro e a prévia tira os símbolos", () => {
    assert.equal(isSafeUrl("https://a.com"), true);
    for (const u of ["http://a.com", "javascript:alert(1)", "intent://x", "ftp://a.com", "https://a b"]) assert.equal(isSafeUrl(u), false, u);
    assert.equal(stripMarkdown("# Dieta\n- Beber **3 L** de [água](https://a.com)"), "Dieta\n• Beber 3 L de água");
    assert.equal(stripMarkdown("texto puro continua igual"), "texto puro continua igual");
  });
});
