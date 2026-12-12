import assert from "node:assert/strict";
import { test } from "node:test";
import { sniffImageType } from "./photoStore.ts";

test("sniffImageType reconhece JPEG, PNG e WebP pelos bytes", () => {
  assert.equal(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0])), "image/jpeg");
  assert.equal(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), "image/png");
  assert.equal(sniffImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  assert.equal(sniffImageType(new TextEncoder().encode("<svg xmlns=...>")), null);
  assert.equal(sniffImageType(new TextEncoder().encode("GIF89a")), null);
  assert.equal(sniffImageType(new Uint8Array([])), null);
});
