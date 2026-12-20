import { API_URL } from "./config";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Falha de rede (sem internet, API fora do ar): status 0. */
export const isNetworkError = (e: unknown) => e instanceof ApiError && e.status === 0;
/** Pedido cancelado de propósito (ex.: a busca mudou antes da resposta chegar); não é erro para mostrar. */
export const isAborted = (e: unknown) => e instanceof ApiError && e.status === -1;

/** Chama a API e devolve o JSON. Lança ApiError com a mensagem da API em caso de erro. */
export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null; signal?: AbortSignal } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers: {
        Accept: "application/json",
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch {
    if (options.signal?.aborted) throw new ApiError(-1, "Pedido cancelado");
    throw new ApiError(0, "Sem conexão com o servidor. Verifique a internet e tente de novo.");
  }
  const data = (await res.json().catch(() => null)) as ({ error?: string } & T) | null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Erro ${res.status} no servidor`);
  return data as T;
}
