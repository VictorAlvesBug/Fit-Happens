import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_QUEUE, afterConflict, afterRefused, afterSent, formatReviewValue, hasQueueData, newClientId, queueNotice, reviewNotice, reviewSide, reviewSwitchBody, sane, withPending, withoutRefused, withoutReview, pendingEntryIds, type QueuedWrite } from "./writeQueueLogic";

const w = (id: string, label = id): QueuedWrite => ({ id, method: "POST", path: "/api/diary", label, at: 1 });

test("newClientId gera uuid v4 válido e diferente a cada vez", () => {
  const re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const ids = new Set(Array.from({ length: 200 }, () => newClientId()));
  assert.equal(ids.size, 200);
  for (const id of ids) assert.match(id, re);
});

test("a fila anda na ordem: enviada sai do começo, recusada vai para as recusadas", () => {
  let q = withPending(withPending(withPending(EMPTY_QUEUE, w("a")), w("b")), w("c"));
  q = afterSent(q);
  assert.deepEqual(q.pending.map((x) => x.id), ["b", "c"]);
  q = afterRefused(q, "Alimento não encontrado");
  assert.deepEqual(q.pending.map((x) => x.id), ["c"]);
  assert.equal(q.refused[0]!.id, "b");
  assert.equal(q.refused[0]!.error, "Alimento não encontrado");
  assert.deepEqual(withoutRefused(q).refused, []);
  assert.equal(afterRefused(EMPTY_QUEUE, "x"), EMPTY_QUEUE);
});

test("o aviso conta as pendentes e as recusadas", () => {
  assert.equal(queueNotice(EMPTY_QUEUE), "");
  assert.equal(queueNotice(withPending(EMPTY_QUEUE, w("a"))), "1 alteração aguardando conexão");
  const q = afterRefused(withPending(withPending(EMPTY_QUEUE, w("a")), w("b")), "erro");
  assert.equal(queueNotice(q), "1 alteração aguardando conexão · 1 alteração recusada");
});

test("sane descarta lixo guardado e aceita o formato certo", () => {
  assert.deepEqual(sane(null), EMPTY_QUEUE);
  assert.deepEqual(sane({ pending: [{ nope: 1 }, w("a")], refused: "x" }), { pending: [w("a")], refused: [], review: [] });
});

test("pendingEntryIds: criação, edição, exclusão e lote marcam o lançamento", () => {
  const w = (method: QueuedWrite["method"], path: string, body?: unknown): QueuedWrite => ({ id: path, method, path, body, label: "x", at: 0 });
  const ids = pendingEntryIds([
    w("POST", "/api/diary", { clientId: "novo" }),
    w("PATCH", "/api/diary/editado", {}),
    w("DELETE", "/api/diary/apagado"),
    w("POST", "/api/diary/batch", { action: "move", ids: ["a", "b"] }),
    w("PUT", "/api/diary/note", { date: "2026-12-01", text: "x" }),
  ]);
  assert.deepEqual([...ids].sort(), ["a", "apagado", "b", "editado", "novo"]);
});

test("conflito: sai da fila de envio e vai para 'Para revisar'; sane aceita filas antigas sem 'review'", () => {
  const item = { id: "b", kind: "entry" as const, label: "Arroz", targetId: "e1", at: 5, theirsAt: null, winner: "theirs" as const, fields: [{ key: "grams", mine: 200, theirs: 180 }] };
  let q = withPending(withPending(EMPTY_QUEUE, w("a")), w("b"));
  q = afterSent(q);
  q = afterConflict(q, item);
  assert.deepEqual(q.pending, []);
  assert.deepEqual(q.review.map((r) => r.id), ["b"]);
  assert.deepEqual(withoutReview(q, "b").review, []);
  assert.equal(hasQueueData(q), true);
  assert.equal(hasQueueData(withoutReview(q, "b")), false);
  assert.deepEqual(sane({ pending: [w("x")], refused: [] }).review, []);
  assert.equal(sane({ review: [item, { nada: 1 }] }).review.length, 1);
  // Recusar uma alteração não apaga o que está para revisar.
  assert.equal(afterRefused(withPending(q, w("c")), "erro").review.length, 1);
});

test("textos da tela Para revisar: valores, lados e o que enviar para trocar", () => {
  const meal = (id: string) => ({ jantar: "Jantar" })[id as "jantar"];
  assert.equal(formatReviewValue("grams", 200), "200 g");
  assert.equal(formatReviewValue("grams", 12.5), "12,5 g");
  assert.equal(formatReviewValue("serving", { name: "unidades", quantity: 2 }), "2 unidades");
  assert.equal(formatReviewValue("serving", null), "só em gramas");
  assert.equal(formatReviewValue("date", "2026-12-27"), "27/12/2026");
  assert.equal(formatReviewValue("mealSlotId", "jantar", meal), "Jantar");
  assert.equal(formatReviewValue("text", ""), "(vazia)");
  assert.equal(formatReviewValue("text", "a".repeat(100)).length, 58);
  const item = { id: "i", kind: "entry" as const, label: "Arroz", targetId: "e1", at: 1, theirsAt: "2026-12-26T22:41:00Z", winner: "theirs" as const, fields: [{ key: "grams", mine: 1900, theirs: 2100 }, { key: "mealSlotId", mine: "jantar", theirs: "almoco" }] };
  assert.equal(reviewSide(item, "theirs", meal), "2.100 g · almoco".replace("2.100", "2100"));
  assert.equal(reviewSide(item, "mine", meal), "1900 g · Jantar");
  // O que está valendo é o dele: para trocar, envia os valores deste aparelho.
  assert.deepEqual(reviewSwitchBody(item), { grams: 1900, mealSlotId: "jantar" });
  assert.deepEqual(reviewSwitchBody({ ...item, winner: "mine" }), { grams: 2100, mealSlotId: "almoco" });
  assert.equal(reviewNotice(1), "1 mudança");
  assert.equal(reviewNotice(3), "3 mudanças");
});
