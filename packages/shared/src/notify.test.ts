import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addMonths, isTooLate, mealReminderText, nextWeighDate, nextWeighLabel, weeklySummaryText, weighReminderDue,
  type WeighReminder,
} from "./notify.ts";

const weekly: WeighReminder = { enabled: true, kind: "weekly", weekday: 0, time: "07:00" };

test("addMonths não estoura o fim do mês", () => {
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2026-12-15", 1), "2027-01-15");
});

test("semanal: sem peso anterior vale no próximo domingo (2026-12-29 é terça)", () => {
  assert.equal(nextWeighDate(weekly, null, "2026-12-29"), "2027-01-03");
  assert.equal(nextWeighDate(weekly, null, "2027-01-03"), "2027-01-03");
});

test("semanal: peso no domingo passado leva ao domingo seguinte, mesmo com peso um dia antes", () => {
  assert.equal(nextWeighDate(weekly, "2026-12-27", "2026-12-28"), "2027-01-03");
  assert.equal(nextWeighDate(weekly, "2027-01-02", "2027-01-03"), "2027-01-10");
});

test("quinzenal pula a semana seguinte", () => {
  const c: WeighReminder = { ...weekly, kind: "biweekly" };
  assert.equal(nextWeighDate(c, "2026-12-27", "2026-12-28"), "2027-01-10");
});

test("diária, mensal e personalizada contam a partir do último peso", () => {
  assert.equal(nextWeighDate({ enabled: true, kind: "daily", time: "07:00" }, "2026-12-28", "2026-12-28"), "2026-12-29");
  assert.equal(nextWeighDate({ enabled: true, kind: "monthly", time: "07:00" }, "2026-12-15", "2026-12-29"), "2027-01-15");
  const c: WeighReminder = { enabled: true, kind: "custom", every: 10, unit: "days", time: "07:00" };
  assert.equal(nextWeighDate(c, "2026-12-20", "2026-12-29"), "2026-12-30");
  assert.equal(nextWeighDate({ ...c, every: 2, unit: "weeks" }, "2026-12-20", "2026-12-29"), "2027-01-03");
});

test("atrasado (passou do dia) avisa hoje; quem já se pesou hoje não é avisado; desligado não avisa", () => {
  const c: WeighReminder = { enabled: true, kind: "custom", every: 3, unit: "days", time: "07:00" };
  assert.equal(weighReminderDue(c, "2026-12-01", "2026-12-29"), true);
  assert.equal(weighReminderDue(c, "2026-12-29", "2026-12-29"), false);
  assert.equal(weighReminderDue({ ...c, enabled: false }, "2026-12-01", "2026-12-29"), false);
});

test("rótulo do próximo lembrete", () => {
  assert.equal(nextWeighLabel(weekly, null, "2026-12-29"), "domingo, 03/01, 07:00");
  assert.equal(nextWeighLabel(weekly, null, "2027-01-03"), "hoje, 07:00");
});

test("descarte: refeição vale 30 min, o resto 12 h", () => {
  assert.equal(isTooLate(720, 749, 30), false);
  assert.equal(isTooLate(720, 751, 30), true);
});

const base = { mealName: "Almoço", leadMin: 30, nothingToday: false, yesterdayHadMeal: true, paceRatio: 0.9, recordsLast30: 12 };

test("lembrete sem dados do dia repete o de ontem ou cai em registrar", () => {
  assert.match(mealReminderText({ ...base, nothingToday: true }).body, /repetir o que comeu ontem/);
  assert.match(mealReminderText({ ...base, nothingToday: true, yesterdayHadMeal: false }).body, /registrar o que comeu/);
});

test("alimento só aparece com 5 ou mais lançamentos; nunca há números", () => {
  const t = mealReminderText({ ...base, paceRatio: 0.4, lackingMacro: "proteína", usualFood: "frango grelhado com arroz" });
  assert.match(t.body, /Que tal frango grelhado com arroz\?/);
  const few = mealReminderText({ ...base, paceRatio: 0.4, lackingMacro: "proteína", usualFood: "frango", recordsLast30: 4 });
  assert.doesNotMatch(few.body, /frango/);
  for (const r of [0.4, 0.9, 1.3]) assert.doesNotMatch(mealReminderText({ ...base, paceRatio: r, usualFood: "x" }).body + mealReminderText({ ...base, paceRatio: r }).title.replace(/\d+ ?(min|h)/, ""), /\d/);
});

test("resumo semanal", () => {
  assert.equal(weeklySummaryText({ daysWithin: 5, daysLogged: 7, lackingMacro: "proteína" }).body, "Você ficou dentro da meta em 5 de 7 dias. O que mais ficou devendo foi a proteína.");
  assert.match(weeklySummaryText({ daysWithin: 1, daysLogged: 2 }).body, /lançou 2 de 7 dias/);
});
