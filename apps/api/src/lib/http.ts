import { ZodError, type ZodTypeAny, type output } from "zod";

/** Erro com status HTTP, convertido em resposta JSON por `handle`. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const FIELD_LABELS: Record<string, string> = {
  name: "Nome",
  brand: "Marca",
  barcode: "Código de barras",
  per100g: "Valores nutricionais",
  referenceGrams: "Porção de referência",
  servings: "Porções",
  defaultServing: "Porção padrão",
  grams: "Gramas",
  quality: "Qualidade",
};

/** Mensagem que diz o que está errado: usa o texto da regra (se foi escrito em português) ou nomeia o campo. */
export function zodMessage(error: ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Dados inválidos";
  const path = issue.path.filter((p) => typeof p === "string") as string[];
  const field = path.map((p) => FIELD_LABELS[p]).find(Boolean) ?? path[path.length - 1];
  const custom = !/^(Invalid|Required|Too |String|Expected|Number|Array|Unrecognized)/.test(issue.message);
  if (custom) return issue.message;
  return field ? `Dados inválidos em "${field}"` : "Dados inválidos";
}

/** Envolve um handler de rota: converte HttpError e ZodError em respostas JSON. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof HttpError) {
        return Response.json({ error: error.message }, { status: error.status });
      }
      if (error instanceof ZodError) {
        return Response.json({ error: zodMessage(error), issues: error.issues }, { status: 400 });
      }
      console.error(error);
      return Response.json({ error: "Erro interno" }, { status: 500 });
    }
  };
}

/** Lê e valida o corpo JSON da requisição. */
export async function readJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<output<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Corpo da requisição não é um JSON válido");
  }
  return schema.parse(body);
}
