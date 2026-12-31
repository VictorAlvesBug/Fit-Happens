import type { BodyComposition, BodyExam, BodyLog, BodyMetricDef, BodyPose, BodyPoseDef } from "./types.ts";

/**
 * Registros corporais: tipos de exame, campos de cada exame (rótulo, unidade,
 * faixa aceita) e a variação desde o registro anterior. Usado pela API
 * (validação) e pelo app (formulário e telas).
 */

export const BODY_EXAMS: { value: BodyExam; label: string; short: string }[] = [
  { value: "weight", label: "Apenas peso", short: "Apenas peso" },
  { value: "bioimpedance", label: "Bioimpedância", short: "Bioimpedância" },
  { value: "dexa", label: "Densitometria (DEXA)", short: "DEXA" },
];

export const BODY_POSES: { value: BodyPose; label: string }[] = [
  { value: "front", label: "Frente" },
  { value: "side", label: "Lado" },
  { value: "back", label: "Costas" },
];

/** Poses criadas por pessoa (ativas), tamanho do nome e fotos por registro. */
export const CUSTOM_POSE_MAX = 8;
export const POSE_LABEL_MAX = 20;
export const BODY_PHOTO_MAX = BODY_POSES.length + CUSTOM_POSE_MAX + 8;

const FIXED_POSE_IDS: string[] = BODY_POSES.map((p) => p.value);
export const isFixedPose = (id: string) => FIXED_POSE_IDS.includes(id);

/** Poses para um novo registro: as 3 fixas e as criadas ainda ativas. */
export function activePoses(defs: BodyPoseDef[] | undefined): { value: BodyPose; label: string; custom: boolean }[] {
  return [
    ...BODY_POSES.map((p) => ({ ...p, custom: false })),
    ...(defs ?? []).filter((d) => !d.archived).map((d) => ({ value: d.id, label: d.label, custom: true })),
  ];
}

/** Poses para Comparar e detalhe: as ativas, mais as excluídas que ainda têm foto em algum registro. */
export function posesWithPhotos(defs: BodyPoseDef[] | undefined, logs: BodyLog[] | null | undefined): { value: BodyPose; label: string; custom: boolean }[] {
  const used = new Set((logs ?? []).flatMap((l) => (l.photos ?? []).map((p) => p.pose)));
  return [
    ...BODY_POSES.map((p) => ({ ...p, custom: false })),
    ...(defs ?? []).filter((d) => !d.archived || used.has(d.id)).map((d) => ({ value: d.id, label: d.label, custom: true })),
  ];
}

/** Nome de uma pose (fixa ou criada); vazio se a pose não existe mais. */
export const poseName = (defs: BodyPoseDef[] | undefined, id: string) => BODY_POSES.find((p) => p.value === id)?.label ?? defs?.find((d) => d.id === id)?.label ?? "";

/** Mensagem de erro das poses das fotos (pose que a pessoa não tem), ou null. */
export function photoPosesError(defs: BodyPoseDef[] | undefined, poses: BodyPose[]): string | null {
  const known = new Set([...FIXED_POSE_IDS, ...(defs ?? []).map((d) => d.id)]);
  return poses.every((p) => known.has(p)) ? null : "Pose desconhecida. Atualize a lista de poses.";
}

export type BodyField = keyof BodyComposition;

export interface BodyFieldInfo {
  key: BodyField;
  label: string;
  unit: string;
  decimals: number;
  min: number;
  max: number;
  /** Só números inteiros (índice de gordura visceral da bioimpedância). */
  integer?: boolean;
  /** Explicação curta (botão "i"). */
  info?: string;
}

/** Peso aceito (kg). */
export const WEIGHT_MIN = 20;
export const WEIGHT_MAX = 400;

const BF: BodyFieldInfo = { key: "bodyFatPct", label: "Gordura corporal (BF)", unit: "%", decimals: 1, min: 1, max: 75 };
const LEAN: BodyFieldInfo = { key: "leanMassKg", label: "Massa magra", unit: "kg", decimals: 1, min: 5, max: 250 };
const FAT: BodyFieldInfo = { key: "fatMassKg", label: "Massa gorda", unit: "kg", decimals: 1, min: 0.5, max: 300 };
const MUSCLE: BodyFieldInfo = { key: "muscleMassKg", label: "Massa muscular", unit: "kg", decimals: 1, min: 5, max: 200 };
const BONE: BodyFieldInfo = { key: "boneMassKg", label: "Massa óssea", unit: "kg", decimals: 2, min: 0.5, max: 10 };
const WATER: BodyFieldInfo = { key: "waterPct", label: "Água corporal", unit: "%", decimals: 1, min: 20, max: 80 };

/** Campos de cada exame, na ordem do formulário. */
export const BODY_EXAM_FIELDS: Record<BodyExam, BodyFieldInfo[]> = {
  weight: [],
  bioimpedance: [
    BF,
    LEAN,
    MUSCLE,
    {
      key: "visceralFat",
      label: "Gordura visceral",
      unit: "nível",
      decimals: 0,
      min: 1,
      max: 59,
      integer: true,
      info: "Índice de 1 a 59 da balança de bioimpedância. De 1 a 12 costuma ser saudável; 13 ou mais é alto.",
    },
    FAT,
    WATER,
  ],
  dexa: [
    BF,
    LEAN,
    FAT,
    BONE,
    {
      key: "visceralFat",
      label: "Gordura visceral",
      unit: "g",
      decimals: 0,
      min: 0,
      max: 10000,
      info: "No DEXA, a gordura visceral vem como massa de tecido adiposo visceral (VAT), em gramas.",
    },
  ],
};

export const BODY_FIELD_KEYS: BodyField[] = ["bodyFatPct", "leanMassKg", "fatMassKg", "muscleMassKg", "boneMassKg", "visceralFat", "waterPct"];

export const examLabel = (exam: BodyExam, short = false) => {
  const e = BODY_EXAMS.find((x) => x.value === exam)!;
  return short ? e.short : e.label;
};

/** Campo do exame (ou undefined se o exame não usa esse campo). */
export const fieldInfo = (exam: BodyExam, key: BodyField) => BODY_EXAM_FIELDS[exam].find((f) => f.key === key);

/** Mensagem de erro dos valores do exame, ou null se estão todos dentro da faixa. */
export function bodyValuesError(exam: BodyExam, values: BodyComposition): string | null {
  for (const key of BODY_FIELD_KEYS) {
    const v = values[key];
    if (v == null) continue;
    const info = fieldInfo(exam, key);
    if (!info) return `${examLabel(exam)} não tem o campo ${key}`;
    if (!Number.isFinite(v) || v < info.min || v > info.max) {
      return `${info.label}: use um valor de ${info.min} a ${info.max}${info.unit === "nível" ? "" : ` ${info.unit}`}`;
    }
    if (info.integer && !Number.isInteger(v)) return `${info.label}: use um número inteiro`;
  }
  return null;
}

export type BodyMetric = "weightKg" | BodyField;

const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Dias entre duas datas "AAAA-MM-DD" (to − from). */
export const daysBetweenDates = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / 86400000);

/**
 * Variação do valor desde o registro anterior (por data) que tem esse valor.
 * Devolve null se não há registro anterior com o valor.
 */
export function bodyDelta(logs: BodyLog[], log: BodyLog, metric: BodyMetric): { diff: number; since: string } | null {
  const value = log[metric];
  if (value == null) return null;
  let prev: BodyLog | undefined;
  for (const l of logs) {
    if (l.date < log.date && l[metric] != null && (!prev || l.date > prev.date)) prev = l;
  }
  if (!prev) return null;
  return { diff: value - (prev[metric] as number), since: prev.date };
}

/** Quantas medidas personalizadas cada pessoa pode ter. */
export const CUSTOM_METRIC_MAX = 12;
/** Faixa aceita para o valor de uma medida personalizada. */
export const CUSTOM_VALUE_MIN = 0;
export const CUSTOM_VALUE_MAX = 100000;

/** Mensagem de erro dos valores personalizados (ids que a pessoa não tem, números fora da faixa), ou null. */
export function customValuesError(defs: BodyMetricDef[] | undefined, custom: Record<string, number> | undefined): string | null {
  if (!custom) return null;
  const known = new Map((defs ?? []).map((d) => [d.id, d]));
  for (const [id, v] of Object.entries(custom)) {
    const def = known.get(id);
    if (!def) return "Medida personalizada desconhecida. Atualize a lista de medidas.";
    if (!Number.isFinite(v) || v < CUSTOM_VALUE_MIN || v > CUSTOM_VALUE_MAX) return `${def.label}: use um valor de ${CUSTOM_VALUE_MIN} a ${CUSTOM_VALUE_MAX}`;
  }
  return null;
}

/** Variação de uma medida personalizada desde o registro anterior que a tem. */
export function customDelta(logs: BodyLog[], log: BodyLog, id: string): { diff: number; since: string } | null {
  const value = log.custom?.[id];
  if (value == null) return null;
  let prev: BodyLog | undefined;
  for (const l of logs) {
    if (l.date < log.date && l.custom?.[id] != null && (!prev || l.date > prev.date)) prev = l;
  }
  return prev ? { diff: value - prev.custom![id]!, since: prev.date } : null;
}

/** Formata o valor de uma medida personalizada com a unidade ("84,5 cm"). */
export const customLabel = (def: BodyMetricDef) => (def.unit ? `${def.label} (${def.unit})` : def.label);
