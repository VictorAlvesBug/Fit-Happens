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
  options: { method?: string; body?: unknown; token?: string | null; signal?: AbortSignal; headers?: Record<string, string> } = {},
): Promise<T> {
  const method = options.method ?? (options.body === undefined ? "GET" : "POST");
  // Leituras repetem até 2 vezes em falha de rede: uma conexão que cai de passagem (ou é reaproveitada
  // depois de um pedido cancelado) não deve virar "Sem conexão". Escritas não repetem, para não duplicar.
  const attempts = method === "GET" ? 3 : 1;
  let res: Response | null = null;
  for (let attempt = 1; attempt <= attempts && !res; attempt++) {
    try {
      res = await fetch(`${API_URL}${path}`, {
        method,
        headers: {
          Accept: "application/json",
          ...(options.headers ?? {}),
          ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal,
      });
    } catch {
      if (options.signal?.aborted) throw new ApiError(-1, "Pedido cancelado");
      if (attempt === attempts) throw new ApiError(0, "Você está sem internet. Ligue o Wi-Fi ou os dados e tente de novo.");
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  if (!res) throw new ApiError(0, "Você está sem internet. Ligue o Wi-Fi ou os dados e tente de novo.");
  const data = (await res.json().catch(() => null)) as ({ error?: string } & T) | null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Erro ${res.status} no servidor`);
  return data as T;
}
