import { ZodError, type ZodType } from "zod";

/** Erro com status HTTP, convertido em resposta JSON por `handle`. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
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
        return Response.json({ error: "Dados inválidos", issues: error.issues }, { status: 400 });
      }
      console.error(error);
      return Response.json({ error: "Erro interno" }, { status: 500 });
    }
  };
}

/** Lê e valida o corpo JSON da requisição. */
export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new HttpError(400, "Corpo da requisição não é um JSON válido");
  }
  return schema.parse(body);
}
