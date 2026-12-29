/**
 * Regras e textos das notificações de lembrete (refeição, pesagem e resumo semanal).
 * Funções puras: o servidor chama quando for enviar e o app chama para mostrar "Próximo lembrete".
 * Datas são "AAAA-MM-DD" e horas "HH:MM" no fuso do usuário; nada aqui lê o relógio.
 */

/** Um lembrete de refeição que chega mais de 30 min depois do horário é descartado. */
export const MEAL_REMINDER_MAX_LATE_MIN = 30;
/** Pesagem e resumo semanal valem por até 12 h depois do horário. */
export const SLOW_REMINDER_MAX_LATE_MIN = 12 * 60;
/** Com menos lançamentos que isso da refeição nos últimos 30 dias, o lembrete não cita alimento. */
export const MIN_RECORDS_FOR_FOOD = 5;

export type WeighKind = "daily" | "weekly" | "biweekly" | "monthly" | "custom";
export type CustomUnit = "days" | "weeks" | "months";

export interface WeighReminder {
  enabled: boolean;
  kind: WeighKind;
  /** 0 = domingo … 6 = sábado. Vale para semanal e quinzenal. */
  weekday?: number;
  /** Só na frequência personalizada: a cada N unidades. */
  every?: number;
  unit?: CustomUnit;
  /** "HH:MM". Padrão 07:00. */
  time: string;
}

export const DEFAULT_WEIGH_REMINDER: WeighReminder = { enabled: false, kind: "weekly", weekday: 0, time: "07:00" };

const pad = (n: number) => String(n).padStart(2, "0");
const toUtc = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, day!));
};
const fromUtc = (dt: Date) => `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;

export function addDays(date: string, n: number): string {
  const dt = toUtc(date);
  dt.setUTCDate(dt.getUTCDate() + n);
  return fromUtc(dt);
}

/** Soma meses sem estourar o fim do mês (31/01 + 1 mês = 28/02). */
export function addMonths(date: string, n: number): string {
  const dt = toUtc(date);
  const day = dt.getUTCDate();
  dt.setUTCDate(1);
  dt.setUTCMonth(dt.getUTCMonth() + n);
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(day, last));
  return fromUtc(dt);
}

export const weekdayOf = (date: string) => toUtc(date).getUTCDay();

/** Data mais próxima, a partir de `from`, que cai no dia da semana pedido. */
function onOrAfterWeekday(from: string, weekday: number): string {
  return addDays(from, (weekday - weekdayOf(from) + 7) % 7);
}

/** Primeira data em que o lembrete de pesagem vale. Conta a partir do último peso registrado. */
export function nextWeighDate(cfg: WeighReminder, lastWeighDate: string | null, today: string): string {
  const after = (d: string) => (d < today ? today : d);
  const weekly = cfg.kind === "weekly" || cfg.kind === "biweekly";
  if (!lastWeighDate) return weekly && cfg.weekday != null ? onOrAfterWeekday(today, cfg.weekday) : today;
  switch (cfg.kind) {
    case "daily":
      return after(addDays(lastWeighDate, 1));
    case "weekly":
    case "biweekly": {
      const gap = cfg.kind === "weekly" ? 7 : 14;
      // a folga de 3 dias aceita o peso lançado um dia antes ou depois do dia escolhido sem pular nem repetir o ciclo
      const base = after(addDays(lastWeighDate, gap - 3));
      return cfg.weekday != null ? onOrAfterWeekday(base, cfg.weekday) : after(addDays(lastWeighDate, gap));
    }
    case "monthly":
      return after(addMonths(lastWeighDate, 1));
    case "custom": {
      const n = Math.max(1, Math.floor(cfg.every ?? 1));
      const unit = cfg.unit ?? "days";
      return after(unit === "months" ? addMonths(lastWeighDate, n) : addDays(lastWeighDate, unit === "weeks" ? n * 7 : n));
    }
  }
}

/** Hoje é dia de avisar? Não avisa quem já se pesou hoje. */
export function weighReminderDue(cfg: WeighReminder, lastWeighDate: string | null, today: string): boolean {
  if (!cfg.enabled) return false;
  if (lastWeighDate === today) return false;
  return nextWeighDate(cfg, lastWeighDate, today) === today;
}

export const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h! * 60 + m!;
};

/** O horário já passou há mais tempo do que o lembrete vale? */
export function isTooLate(scheduledMin: number, nowMin: number, maxLateMin: number): boolean {
  return nowMin - scheduledMin > maxLateMin;
}

export type MealReminderTone = "nothing" | "onPace" | "tight" | "wellBelow";

export interface MealReminderInput {
  mealName: string;
  /** Antecedência escolhida: 15, 30 ou 60. */
  leadMin: number;
  /** Nada lançado hoje. */
  nothingToday: boolean;
  /** Ontem teve lançamento nessa refeição (dá para "Copiar de ontem"). */
  yesterdayHadMeal: boolean;
  /** Quanto da meta do dia já foi consumido, em relação ao esperado até agora: <0.6 muito abaixo, >1.1 apertado. */
  paceRatio: number;
  /** Macro que mais falta no dia, já com nome ("proteína"). */
  lackingMacro?: string;
  /** Alimento que a pessoa costuma lançar nessa refeição. */
  usualFood?: string;
  /** Lançamentos dessa refeição nos últimos 30 dias. */
  recordsLast30: number;
}

export function mealReminderTone(i: Pick<MealReminderInput, "nothingToday" | "paceRatio">): MealReminderTone {
  if (i.nothingToday) return "nothing";
  if (i.paceRatio > 1.1) return "tight";
  if (i.paceRatio < 0.6) return "wellBelow";
  return "onPace";
}

const lead = (min: number) => (min === 60 ? "1 h" : `${min} min`);

/** Sem calorias nem gramas no texto (pedido do Victor). */
export function mealReminderText(i: MealReminderInput): { title: string; body: string } {
  const title = `${i.mealName} daqui a ${lead(i.leadMin)}`;
  const food = i.recordsLast30 >= MIN_RECORDS_FOR_FOOD ? i.usualFood : undefined;
  switch (mealReminderTone(i)) {
    case "nothing":
      return {
        title,
        body: i.yesterdayHadMeal
          ? "Ainda não lançou nada hoje. Toque para repetir o que comeu ontem."
          : "Ainda não lançou nada hoje. Toque para registrar o que comeu.",
      };
    case "tight":
      return { title, body: "O saldo de hoje está apertado. Escolha algo leve para essa refeição." };
    case "wellBelow": {
      const lack = i.lackingMacro ? `Falta um pouco de ${i.lackingMacro} hoje.` : "Você está bem abaixo da meta hoje.";
      return { title, body: food ? `${lack} Que tal ${food}?` : `${lack} Escolha algo que ajude a completar o dia.` };
    }
    case "onPace":
      return { title, body: food ? `Você está no ritmo da meta. Que tal ${food}?` : "Você está no ritmo da meta. Bom apetite!" };
  }
}

export const WEIGH_REMINDER_TEXT = {
  title: "Hora de pesar",
  body: "Pese-se em jejum, depois de ir ao banheiro. Toque para registrar o peso.",
};

/** Resumo de domingo: dias dentro da meta e o que mais faltou. */
export function weeklySummaryText(i: { daysWithin: number; daysLogged: number; lackingMacro?: string }): { title: string; body: string } {
  const title = "Resumo da semana";
  if (i.daysLogged < 4) {
    return { title, body: `Você lançou ${i.daysLogged} de 7 dias. Com mais dias registrados o resumo fica mais fiel.` };
  }
  const lack = i.lackingMacro ? ` O que mais ficou devendo foi ${i.lackingMacro === "proteína" ? "a" : "o"} ${i.lackingMacro}.` : "";
  return { title, body: `Você ficou dentro da meta em ${i.daysWithin} de 7 dias.${lack}` };
}

/** Texto do "Próximo lembrete" na configuração da pesagem. */
export function nextWeighLabel(cfg: WeighReminder, lastWeighDate: string | null, today: string): string {
  const due = nextWeighDate(cfg, lastWeighDate, today);
  const names = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const [, m, d] = due.split("-");
  const when = due === today ? "hoje" : `${names[weekdayOf(due)]}, ${d}/${m}`;
  return `${when}, ${cfg.time}`;
}
