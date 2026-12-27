import assert from "node:assert/strict";
import { test } from "node:test";
import { textFingerprint } from "./fingerprint.ts";

test("textFingerprint: igual para o mesmo texto (ignora espaços nas pontas) e diferente para outro", () => {
  assert.equal(textFingerprint(" olá "), textFingerprint("olá"));
  assert.notEqual(textFingerprint("olá"), textFingerprint("ola"));
  assert.equal(textFingerprint(""), textFingerprint("   "));
});
