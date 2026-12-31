import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedOrigins, corsHeaders } from "./cors";

test("só origens da lista recebem CORS, nunca *", () => {
  const allowed = allowedOrigins("https://fit-happens.vercel.app/, https://x.app", false);
  assert.deepEqual(allowed, ["https://fit-happens.vercel.app", "https://x.app"]);
  assert.equal(corsHeaders("https://fit-happens.vercel.app", allowed)["Access-Control-Allow-Origin"], "https://fit-happens.vercel.app");
  assert.deepEqual(corsHeaders("https://outro.com", allowed), {});
  assert.deepEqual(corsHeaders(null, allowed), {});
});

test("em produção sem lista, ninguém é liberado; em dev, o Expo web", () => {
  assert.deepEqual(allowedOrigins(undefined, false), []);
  assert.ok(allowedOrigins(undefined, true).includes("http://localhost:8081"));
});
