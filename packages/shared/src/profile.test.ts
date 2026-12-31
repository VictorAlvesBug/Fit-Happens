import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { normalizeProfileUrl } from "./profile.ts";

describe("normalizeProfileUrl", () => {
  test("aceita https e completa o que falta", () => {
    assert.equal(normalizeProfileUrl("instagram.com/ana"), "https://instagram.com/ana");
    assert.equal(normalizeProfileUrl(" https://ana.com.br "), "https://ana.com.br/");
  });
  test("recusa outros protocolos, endereços sem domínio e com espaço", () => {
    for (const bad of ["http://x.com", "javascript:alert(1)", "ftp://x.com", "https://localhost", "https://a b.com", "", "https://user:pw@x.com", "https://x.com".padEnd(250, "a")]) {
      assert.equal(normalizeProfileUrl(bad), null, bad);
    }
  });
});
