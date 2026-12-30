import test from "node:test";
import assert from "node:assert/strict";
import { maskDateInput, parseBrDate } from "./dateInput";

test("máscara formata e barra dígitos impossíveis", () => {
  assert.equal(maskDateInput("31122026"), "31/12/2026");
  assert.equal(maskDateInput("4"), "");
  assert.equal(maskDateInput("32"), "3");
  assert.equal(maskDateInput("3113"), "31/1");
  assert.equal(maskDateInput("3102"), "31/0");
  assert.equal(maskDateInput("29022027"), "29/02/202");
  assert.equal(maskDateInput("29022028"), "29/02/2028");
  assert.equal(maskDateInput("ab12"), "12");
});

test("parseBrDate só aceita datas válidas e completas", () => {
  assert.equal(parseBrDate("31/12/2026"), "2026-12-31");
  assert.equal(parseBrDate("29/02/2027"), null);
  assert.equal(parseBrDate("31/12/20"), null);
});
