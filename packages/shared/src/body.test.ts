import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyDelta, bodyValuesError, customDelta, customLabel, customValuesError, daysBetweenDates, activePoses, photoPosesError, poseName, posesWithPhotos } from "./body.ts";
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

test("medidas personalizadas: valida ids e faixa, e calcula a variação", () => {
  const defs = [{ id: "abd", label: "Abdômen", unit: "cm" }];
  assert.equal(customValuesError(defs, undefined), null);
  assert.equal(customValuesError(defs, { abd: 84.5 }), null);
  assert.ok(customValuesError(defs, { outra: 1 }));
  assert.ok(customValuesError(defs, { abd: -1 }));
  assert.ok(customValuesError(undefined, { abd: 1 }));
  const mk = (date: string, custom?: Record<string, number>) => ({ ...log(date, 80), custom });
  const logs = [mk("2026-11-01", { abd: 90 }), mk("2026-11-15"), mk("2026-12-01", { abd: 88.5 })];
  const d = customDelta(logs, logs[2]!, "abd")!;
  assert.equal(d.since, "2026-11-01");
  assert.ok(Math.abs(d.diff + 1.5) < 1e-9);
  assert.equal(customDelta(logs, logs[0]!, "abd"), null);
  assert.equal(customDelta(logs, logs[1]!, "abd"), null);
  assert.equal(customLabel(defs[0]!), "Abdômen (cm)");
});

test("poses personalizadas: ativas, excluídas com foto e validação", () => {
  const defs = [
    { id: "bi", label: "Bíceps" },
    { id: "tri", label: "Tríceps", archived: true },
  ];
  assert.deepEqual(activePoses(defs).map((p) => p.label), ["Frente", "Lado", "Costas", "Bíceps"]);
  assert.deepEqual(posesWithPhotos(defs, []).map((p) => p.value), ["front", "side", "back", "bi"]);
  const withTri = [log("2026-01-01", 80, { photos: [{ id: "f1", pose: "tri" }] })];
  assert.deepEqual(posesWithPhotos(defs, withTri).map((p) => p.value), ["front", "side", "back", "bi", "tri"]);
  assert.equal(poseName(defs, "bi"), "Bíceps");
  assert.equal(poseName(defs, "front"), "Frente");
  assert.equal(poseName(defs, "nada"), "");
  assert.equal(photoPosesError(defs, ["front", "bi"]), null);
  assert.notEqual(photoPosesError(defs, ["abdomen"]), null);
});
