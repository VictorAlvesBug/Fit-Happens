import assert from "node:assert/strict";
import { test } from "node:test";
import { isEmail, normalizeWhatsapp } from "./testers.ts";

test("WhatsApp: só dígitos, com 55 quando vem sem DDI", () => {
  assert.equal(normalizeWhatsapp("(11) 90000-0000"), "5511900000000");
  assert.equal(normalizeWhatsapp("+55 11 90000-0000"), "5511900000000");
  assert.equal(normalizeWhatsapp("11 3000-0000"), "551130000000");
  assert.equal(normalizeWhatsapp("123"), null);
  assert.equal(normalizeWhatsapp(""), null);
});

test("e-mail simples", () => {
  assert.ok(isEmail("a@b.co"));
  assert.ok(!isEmail("a@b"));
  assert.ok(!isEmail("a b@c.com"));
});
