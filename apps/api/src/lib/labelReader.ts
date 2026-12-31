import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { HttpError } from "./http";

/**
 * Leitura da tabela nutricional por foto (entrega 8).
 *
 * O leitor recebe a foto (JPEG em base64) e devolve o JSON "cru" do modelo de visão;
 * `parseLabel` valida esse JSON com zod e o transforma no que a API devolve ao app.
 * Com LABEL_READER=fake (testes e teste ponta a ponta), um leitor falso devolve valores
 * fixos sem rede. Os testes também podem trocar o leitor com `setLabelReaderForTests`.
 */

/** Chaves dos nutrientes que a leitura pode trazer (as mesmas de `Nutrients`). */
export const LABEL_NUTRIENTS = [
  "kcal",
  "carbsTotal",
  "fat",
  "protein",
  "fiber",
  "sugars",
  "addedSugars",
  "saturatedFat",
  "transFat",
  "monounsaturatedFat",
  "polyunsaturatedFat",
  "cholesterolMg",
  "sodiumMg",
  "potassiumMg",
  "calciumMg",
  "ironMg",
] as const;
export type LabelNutrient = (typeof LABEL_NUTRIENTS)[number];

/** O que a API devolve: valores da porção da tabela (não por 100 g), null = não está na tabela. */
export interface LabelReading {
  name: string | null;
  servingAmount: number;
  servingUnit: "g" | "ml";
  servingName: string | null;
  values: Record<LabelNutrient, number | null>;
  /** Campos que o modelo leu com dúvida (o app os destaca em amarelo). */
  uncertain: LabelNutrient[];
}

export type LabelReader = (imageBase64: string) => Promise<unknown>;

/** Foto não é uma tabela nutricional legível: vira 422 com mensagem para o usuário. */
export class LabelUnreadableError extends HttpError {
  constructor(message = "Não consegui ler uma tabela nutricional nesta foto. Tente de novo com a tabela inteira, reta e bem iluminada, ou preencha à mão.") {
    super(422, message);
  }
}

// ----- Validação da resposta do modelo -----

const amount = z.number().finite().min(0).max(100000).nullable();

const rawLabel = z.object({
  readable: z.boolean(),
  name: z.string().nullable(),
  servingAmount: z.number().finite().nullable(),
  servingUnit: z.enum(["g", "ml"]).nullable(),
  servingName: z.string().nullable(),
  values: z.object(Object.fromEntries(LABEL_NUTRIENTS.map((k) => [k, amount])) as Record<LabelNutrient, typeof amount>),
  uncertain: z.array(z.string()),
});

const clean = (s: string | null, max: number) => {
  const t = s?.replace(/\s+/g, " ").trim() ?? "";
  return t ? t.slice(0, max) : null;
};
const round = (n: number) => Math.round(n * 100) / 100;

/** Valida o JSON do modelo. Formato errado: erro 502; tabela ilegível ou incompleta: 422. */
export function parseLabel(raw: unknown): LabelReading {
  const parsed = rawLabel.safeParse(raw);
  if (!parsed.success) throw new HttpError(502, "A leitura da tabela voltou num formato inesperado. Tente de novo.");
  const r = parsed.data;
  const serving = r.servingAmount;
  if (!r.readable || serving == null || serving <= 0 || serving > 10000 || r.values.kcal == null) {
    throw new LabelUnreadableError();
  }
  const values = Object.fromEntries(LABEL_NUTRIENTS.map((k) => [k, r.values[k] == null ? null : round(r.values[k]!)])) as LabelReading["values"];
  const known = new Set<string>(LABEL_NUTRIENTS);
  return {
    name: clean(r.name, 120),
    servingAmount: round(serving),
    servingUnit: r.servingUnit ?? "g",
    servingName: clean(r.servingName, 60),
    values,
    uncertain: [...new Set(r.uncertain.filter((k): k is LabelNutrient => known.has(k)))],
  };
}

// ----- Foto recebida -----

/** Leituras por usuário por dia (UTC), para proteger os custos. */
export const DAILY_LABEL_LIMIT = 30;

/** ~3 MB de JPEG. O app reduz a foto para ~1600 px antes de enviar (bem menos que isso). */
export const MAX_IMAGE_BASE64 = 4_000_000;

/** Confere que é base64 de um JPEG de tamanho razoável; devolve o base64 sem prefixo "data:". */
export function checkImage(input: string): string {
  const data = input.replace(/^data:image\/jpeg;base64,/, "").replace(/\s+/g, "");
  if (data.length > MAX_IMAGE_BASE64) throw new HttpError(413, "Foto grande demais. Tente de novo (o app reduz a foto antes de enviar).");
  if (data.length < 100 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new HttpError(400, "Foto inválida");
  const head = Buffer.from(data.slice(0, 8), "base64");
  if (head[0] !== 0xff || head[1] !== 0xd8) throw new HttpError(400, "A foto precisa estar em JPEG");
  return data;
}

// ----- Leitores -----

/** Valores fixos (uma granola), no formato do modelo, para testes sem rede. */
export const FAKE_LABEL = {
  readable: true,
  name: "Granola tradicional",
  servingAmount: 40,
  servingUnit: "g",
  servingName: "½ xícara",
  values: {
    kcal: 176,
    carbsTotal: 27,
    fat: 5.6,
    protein: 4.1,
    fiber: 3.2,
    sugars: 11,
    addedSugars: 9,
    saturatedFat: 1.1,
    transFat: 0,
    monounsaturatedFat: null,
    polyunsaturatedFat: null,
    cholesterolMg: 0,
    sodiumMg: 45,
    potassiumMg: null,
    calciumMg: null,
    ironMg: null,
  },
  uncertain: ["addedSugars", "fiber"],
} as const;

const fakeReader: LabelReader = async () => structuredClone(FAKE_LABEL);

const PROMPT = `Esta foto deveria mostrar a tabela de informação nutricional de uma embalagem de alimento (rótulo brasileiro, ANVISA, ou de outro país).

Transcreva a tabela:
- readable: false se a foto não mostrar uma tabela nutricional ou se não der para ler as calorias e a porção. Nesse caso, os demais campos podem ser null.
- servingAmount e servingUnit: a porção da tabela, em g ou ml (ex.: "Porção de 40 g" → 40, "g"). Se a tabela só tiver a coluna por 100 g ou 100 ml, use 100.
- servingName: a medida caseira impressa junto da porção, como está na embalagem (ex.: "½ xícara", "2 fatias", "1 unidade"). null se não houver.
- values: os valores DA PORÇÃO (não os de 100 g e não o %VD), nas unidades: kcal (não kJ); carbsTotal (carboidratos totais), fat (gorduras totais), protein, fiber (fibra alimentar), sugars (açúcares totais), addedSugars (açúcares adicionados), saturatedFat, transFat, monounsaturatedFat, polyunsaturatedFat em gramas; cholesterolMg, sodiumMg, potassiumMg, calciumMg, ironMg em miligramas (converta se a tabela usar outra unidade). Valor que não aparece na tabela = null. "Zero", "0" ou "não contém" = 0.
- Se a tabela só tiver valores por 100 g/100 ml, transcreva esses valores (com servingAmount 100).
- name: o nome do produto, se aparecer na foto; senão null.
- uncertain: as chaves de values cujo número ficou difícil de ler (borrado, cortado, reflexo).`;

const MODEL = process.env.LABEL_MODEL ?? "claude-sonnet-5-5";

let client: Anthropic | null = null;

/** Pede só o JSON, sem texto em volta (a validação com zod faz o resto). */
const JSON_INSTRUCTIONS = `

Responda SOMENTE com um objeto JSON, sem texto antes ou depois e sem cercas de código, neste formato:
{"readable": boolean, "name": string|null, "servingAmount": number|null, "servingUnit": "g"|"ml"|null, "servingName": string|null, "values": {${LABEL_NUTRIENTS.map((k) => `"${k}": number|null`).join(", ")}}, "uncertain": [chaves de values]}`;

/** Acha o objeto JSON na resposta do modelo (aceita cerca de código ou texto em volta). */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new HttpError(502, "A leitura da tabela voltou num formato inesperado. Tente de novo.");
  try {
    return JSON.parse(text.slice(start, end + 1)) as unknown;
  } catch {
    throw new HttpError(502, "A leitura da tabela voltou num formato inesperado. Tente de novo.");
  }
}

/** Leitor real: modelo de visão do Claude, que devolve o JSON de `rawLabel`. */
const claudeReader: LabelReader = async (imageBase64) => {
  client ??= new Anthropic();
  let response;
  try {
    response = await client.messages.create({
      model: MODEL,
      max_tokens: 4000,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: imageBase64 } },
            { type: "text", text: PROMPT + JSON_INSTRUCTIONS },
          ],
        },
      ],
    });
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      // O motivo real vai no log da Vercel e no fim da mensagem, para dar para diagnosticar.
      console.error("leitura da tabela:", error.status, error.message);
      const detail = `${error.status ?? "rede"}: ${String(error.message).slice(0, 160)}`;
      if (error instanceof Anthropic.RateLimitError) throw new HttpError(503, `Muitas leituras agora. Tente de novo em alguns segundos. (${detail})`);
      throw new HttpError(503, `A leitura da tabela está indisponível no momento. Tente de novo ou preencha à mão. (${detail})`);
    }
    console.error("leitura da tabela:", error);
    throw new HttpError(503, `A leitura da tabela falhou: ${error instanceof Error ? error.message.slice(0, 160) : "erro desconhecido"}`);
  }
  if (response.stop_reason === "refusal") throw new LabelUnreadableError();
  const text = response.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new HttpError(502, "A leitura da tabela não terminou. Tente de novo.");
  return extractJson(text.text);
};

let override: LabelReader | undefined;

/** Só para testes: troca o leitor (undefined volta ao padrão). */
export function setLabelReaderForTests(reader: LabelReader | undefined) {
  override = reader;
}

export function getLabelReader(): LabelReader {
  if (override) return override;
  return process.env.LABEL_READER === "fake" ? fakeReader : claudeReader;
}

/** Lê a foto e devolve os valores validados. */
export async function readLabel(imageBase64: string): Promise<LabelReading> {
  return parseLabel(await getLabelReader()(checkImage(imageBase64)));
}

/**
 * Quem pode usar a leitura (ela gera gasto com o modelo de visão): e-mails de LABEL_ALLOWED_EMAILS
 * ou, sem ela, de ADMIN_EMAILS (separados por vírgula). Sem nenhuma das duas, ninguém, exceto com o
 * leitor falso (testes e e2e, sem custo). Será aberta aos assinantes quando houver a versão paga.
 */
export function labelAllowed(email: string): boolean {
  const list = (process.env.LABEL_ALLOWED_EMAILS ?? process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!list.length) return process.env.LABEL_READER === "fake";
  return list.includes(email.toLowerCase());
}
