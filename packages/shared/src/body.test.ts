import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyDelta, bodyValuesError, daysBetweenDates } from "./body.ts";
import type { BodyLog } from "./types.ts";

const log = (date: string, weightKg: number, extra: Partial<BodyLog> = {}): BodyLog => ({
  _id: date,
  ownerId: "u",
  date,
  weightKg,
  exam: "weight",
  photos: [],
  createdAt: "",
  updatedAt: "",
  ...extra,
});

test("bodyValuesError: faixa, inteiro e campo que o exame não usa", () => {
  assert.equal(bodyValuesError("bioimpedance", { bodyFatPct: 18.2, visceralFat: 7, waterPct: 55.4 }), null);
  assert.match(bodyValuesError("bioimpedance", { visceralFat: 60 }) ?? "", /1 a 59/);
  assert.match(bodyValuesError("bioimpedance", { visceralFat: 7.5 }) ?? "", /inteiro/);
  assert.equal(bodyValuesError("dexa", { visceralFat: 850 }), null);
  assert.ok(bodyValuesError("weight", { bodyFatPct: 20 }));
  assert.ok(bodyValuesError("dexa", { waterPct: 50 }));
  assert.ok(bodyValuesError("dexa", { bodyFatPct: 0 }));
});

test("bodyDelta: compara com o registro anterior que tem o valor", () => {
  const logs = [
    log("2026-11-01", 83.9, { exam: "dexa", bodyFatPct: 18.9 }),
    log("2026-11-20", 83.5),
    log("2026-12-01", 83.1, { exam: "bioimpedance", bodyFatPct: 18.2 }),
  ];
  const w = bodyDelta(logs, logs[2]!, "weightKg")!;
  assert.equal(w.since, "2026-11-20");
  assert.ok(Math.abs(w.diff + 0.4) < 1e-9);
  const bf = bodyDelta(logs, logs[2]!, "bodyFatPct")!;
  assert.equal(bf.since, "2026-11-01");
  assert.ok(Math.abs(bf.diff + 0.7) < 1e-9);
  assert.equal(bodyDelta(logs, logs[0]!, "weightKg"), null);
  assert.equal(bodyDelta(logs, logs[1]!, "bodyFatPct"), null);
});

test("daysBetweenDates", () => {
  assert.equal(daysBetweenDates("2026-09-03", "2026-12-01"), 89);
  assert.equal(daysBetweenDates("2026-12-31", "2027-01-01"), 1);
});
