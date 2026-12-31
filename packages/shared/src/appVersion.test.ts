import assert from "node:assert/strict";
import { test } from "node:test";
import { updateLevel } from "./appVersion.ts";

const cfg = { latestBuild: 480, minBuild: 470 };

test("Atualização: abaixo da mínima é obrigatória, abaixo da mais recente é opcional", () => {
  assert.equal(updateLevel(469, cfg), "required");
  assert.equal(updateLevel(470, cfg), "optional");
  assert.equal(updateLevel(479, cfg), "optional");
  assert.equal(updateLevel(480, cfg), "none");
  assert.equal(updateLevel(500, cfg), "none");
});

test("Atualização: sem build instalado, sem configuração ou com zeros, nunca avisa", () => {
  assert.equal(updateLevel(undefined, cfg), "none");
  assert.equal(updateLevel(100, null), "none");
  assert.equal(updateLevel(100, { latestBuild: 0, minBuild: 0 }), "none");
});
