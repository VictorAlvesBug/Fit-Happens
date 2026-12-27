import type { Db } from "mongodb";
import { z } from "zod";
import { goalsAt, scaleNutrients, type Nutrients } from "@fit-happens/shared";
import type { AssistantAuth } from "./assistantKeys.ts";
import { getNote, listEntries } from "./diary.ts";
import { listBodyLogs } from "./body.ts";
import { listMyFoods } from "./myFoods.ts";
import { daysBetween, getProgress } from "./progress.ts";
import { listRecipes } from "./recipes.ts";
import { isoDate } from "./schemas.ts";
import { getUser } from "./users.ts";

/**
 * Servidor MCP (Model Context Protocol) do Fit Happens, só de leitura.
 * Protocolo mínimo por HTTP, sem estado: JSON-RPC 2.0 em POST, resposta em JSON.
 * Tudo é lido na conta dona da chave (`auth.userId`); nenhuma ferramenta escreve nada.
 */

export const MCP_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const MAX_RANGE_DAYS = 92;

const round = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? null : Math.round(n * 10 ** d) / 10 ** d);
const macros = (n: Pick<Nutrients, "kcal" | "carbsTotal" | "fat" | "protein">) => ({
  kcal: round(n.kcal, 0),
  carbsG: round(n.carbsTotal),
  fatG: round(n.fat),
  proteinG: round(n.protein),
});

class ToolError extends Error {}

interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** Só aparece se a chave permite dados do corpo. */
  body?: boolean;
  run(db: Db, auth: AssistantAuth, args: unknown): Promise<unknown>;
}

const dateProp = { type: "string", description: "Data no formato AAAA-MM-DD" };

const TOOLS: Tool[] = [
  {
    name: "get_day",
    description: "Diário de um dia: refeições com cada item (nome, gramas, calorias e macros), totais, metas do dia e a nota do dia.",
    inputSchema: { type: "object", properties: { date: dateProp }, required: ["date"], additionalProperties: false },
    async run(db, auth, args) {
      const { date } = z.object({ date: isoDate }).parse(args);
      const user = await getUser(db, auth.userId);
      if (!user) throw new ToolError("Conta não encontrada");
      const [entries, note] = await Promise.all([listEntries(db, auth.userId, date), getNote(db, auth.userId, date)]);
      const total = { kcal: 0, carbsTotal: 0, fat: 0, protein: 0 };
      const meals = [...user.settings.mealSlots]
        .sort((a, b) => a.order - b.order)
        .map((slot) => {
          const items = entries
            .filter((e) => e.mealSlotId === slot.id)
            .map((e) => {
              const n = scaleNutrients(e.snapshot.per100g, e.grams);
              total.kcal += n.kcal;
              total.carbsTotal += n.carbsTotal;
              total.fat += n.fat;
              total.protein += n.protein;
              return { name: e.snapshot.name, grams: round(e.grams), ...macros(n) };
            });
          return { meal: slot.name, items };
        });
      const g = goalsAt(user.settings, date).goals;
      return { date, meals, total: macros(total), goals: g, note: note?.text ?? "" };
    },
  },
  {
    name: "get_progress",
    description: `Totais por dia (ou média por semana/mês) entre duas datas, com a meta de cada linha e o resumo do período. Máximo de ${MAX_RANGE_DAYS} dias por chamada.`,
    inputSchema: {
      type: "object",
      properties: { from: dateProp, to: dateProp, group: { type: "string", enum: ["day", "week", "month"], description: "Padrão: day" } },
      required: ["from", "to"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const q = z.object({ from: isoDate, to: isoDate, group: z.enum(["day", "week", "month"]).default("day") }).parse(args);
      if (q.from > q.to) throw new ToolError("A data inicial deve ser antes da final");
      if (daysBetween(q.from, q.to) > MAX_RANGE_DAYS) throw new ToolError(`Período longo demais: no máximo ${MAX_RANGE_DAYS} dias por chamada`);
      return getProgress(db, auth.userId, q);
    },
  },
  {
    name: "get_goals",
    description: "Metas de calorias e macros (e por refeição) que valiam numa data.",
    inputSchema: { type: "object", properties: { date: dateProp }, additionalProperties: false },
    async run(db, auth, args) {
      const { date } = z.object({ date: isoDate.optional() }).parse(args ?? {});
      const user = await getUser(db, auth.userId);
      if (!user) throw new ToolError("Conta não encontrada");
      const day = date ?? new Date().toISOString().slice(0, 10);
      return { date: day, ...goalsAt(user.settings, day) };
    },
  },
  {
    name: "search_my_items",
    description: "Procura nos alimentos e receitas que a pessoa criou. Devolve calorias e macros por 100 g.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", description: "Parte do nome ou da marca" }, limit: { type: "integer", minimum: 1, maximum: 30 } },
      required: ["query"],
      additionalProperties: false,
    },
    async run(db, auth, args) {
      const { query, limit } = z.object({ query: z.string().trim().min(1).max(80), limit: z.number().int().min(1).max(30).default(15) }).parse(args);
      const [foods, recipes] = await Promise.all([listMyFoods(db, auth.userId, query), listRecipes(db, auth.userId, query)]);
      const items = [
        ...foods.map((f) => ({ type: "alimento", name: f.name, brand: f.brand ?? null, per100g: macros(f.per100g) })),
        ...recipes.map((r) => ({ type: "receita", name: r.name, brand: null, per100g: macros(r.per100g) })),
      ].slice(0, limit);
      return { query, items };
    },
  },
  {
    name: "get_body_logs",
    description: "Registros do corpo (peso, composição e medidas), do mais novo ao mais antigo. Nunca inclui fotos.",
    body: true,
    inputSchema: { type: "object", properties: { from: dateProp, to: dateProp }, additionalProperties: false },
    async run(db, auth, args) {
      const { from, to } = z.object({ from: isoDate.optional(), to: isoDate.optional() }).parse(args ?? {});
      const logs = (await listBodyLogs(db, auth.userId)).filter((l) => (!from || l.date >= from) && (!to || l.date <= to)).slice(0, 120);
      return {
        logs: logs.map(({ _id, ownerId, photos, createdAt, updatedAt, ...rest }) => ({ ...rest, hasPhotos: photos.length > 0 })),
      };
    },
  },
];

const visibleTools = (auth: AssistantAuth) => TOOLS.filter((t) => !t.body || auth.includeBody);

interface RpcRequest {
  jsonrpc?: unknown;
  id?: string | number | null;
  method?: unknown;
  params?: Record<string, unknown>;
}

const ok = (id: RpcRequest["id"], result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: RpcRequest["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Responde uma mensagem JSON-RPC; `null` para notificações (sem resposta). */
export async function handleMcpMessage(db: Db, auth: AssistantAuth, msg: unknown): Promise<object | null> {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return fail(null, -32600, "Requisição inválida");
  const req = msg as RpcRequest;
  if (req.jsonrpc !== "2.0" || typeof req.method !== "string") return fail(req.id, -32600, "Requisição inválida");
  const isNotification = req.id === undefined;

  switch (req.method) {
    case "initialize": {
      const asked = typeof req.params?.protocolVersion === "string" ? req.params.protocolVersion : "";
      return ok(req.id, {
        protocolVersion: MCP_VERSIONS.includes(asked) ? asked : MCP_VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "fit-happens", version: "1.0.0" },
        instructions: "Dados do diário alimentar da pessoa dona da chave, somente leitura. Datas em AAAA-MM-DD. Valores de energia em kcal e macros em gramas.",
      });
    }
    case "ping":
      return ok(req.id, {});
    case "tools/list":
      return ok(req.id, { tools: visibleTools(auth).map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const name = req.params?.name;
      const tool = visibleTools(auth).find((t) => t.name === name);
      if (!tool) return fail(req.id, -32602, "Ferramenta desconhecida");
      try {
        const data = await tool.run(db, auth, req.params?.arguments ?? {});
        return ok(req.id, { content: [{ type: "text", text: JSON.stringify(data) }] });
      } catch (e) {
        const text = e instanceof ToolError ? e.message : e instanceof z.ZodError ? `Argumentos inválidos: ${e.issues.map((i) => `${i.path.join(".") || "valor"}: ${i.message}`).join("; ")}` : (console.error(e), "Não foi possível ler os dados agora");
        return ok(req.id, { isError: true, content: [{ type: "text", text }] });
      }
    }
    default:
      return isNotification ? null : fail(req.id, -32601, "Método não suportado");
  }
}

/** Corpo da requisição HTTP (uma mensagem ou um lote) → corpo da resposta, ou `null` (HTTP 202). */
export async function handleMcpBody(db: Db, auth: AssistantAuth, body: unknown): Promise<object | object[] | null> {
  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > 20) return fail(null, -32600, "Lote inválido");
    const out = (await Promise.all(body.map((m) => handleMcpMessage(db, auth, m)))).filter((r): r is object => r !== null);
    return out.length ? out : null;
  }
  return handleMcpMessage(db, auth, body);
}
