import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_QUEUE, afterRefused, afterSent, newClientId, queueNotice, sane, withPending, withoutRefused, pendingEntryIds, type QueuedWrite } from "./writeQueueLogic";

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
  assert.deepEqual(sane({ pending: [{ nope: 1 }, w("a")], refused: "x" }), { pending: [w("a")], refused: [] });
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
