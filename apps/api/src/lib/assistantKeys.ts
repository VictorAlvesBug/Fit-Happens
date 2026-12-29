import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { z } from "zod";
import {
  ASSISTANT_KEY_MAX,
  ASSISTANT_KEY_NAME_MAX,
  ASSISTANT_KEY_VALIDITY,
  ASSISTANT_KEY_VALIDITY_DAYS,
  type AssistantKeyView,
} from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections, type AssistantKey } from "./mongodb.ts";

export const KEY_PREFIX = "fh_live_";
const DAY_MS = 24 * 3600 * 1000;
/** Só regrava "último uso" se passou mais que isso (evita uma escrita a cada chamada do assistente). */
const TOUCH_EVERY_MS = 60 * 1000;

export const newAssistantKey = z.object({
  name: z.string().trim().min(1, "Dê um nome à chave").max(ASSISTANT_KEY_NAME_MAX),
  validity: z.enum(ASSISTANT_KEY_VALIDITY).default("30d"),
  includeBody: z.boolean().default(false),
  /** Também pode criar e editar (nunca excluir). */
  allowWrite: z.boolean().default(false),
});
export type NewAssistantKey = z.output<typeof newAssistantKey>;

export const hashKey = (key: string): string => createHash("sha256").update(key).digest("hex");

const view = (k: AssistantKey): AssistantKeyView => ({
  _id: k._id,
  name: k.name,
  createdAt: k.createdAt,
  lastUsedAt: k.lastUsedAt,
  expiresAt: k.expiresAt,
  includeBody: k.includeBody,
  allowWrite: k.allowWrite === true,
});

/** Chaves ainda válidas (vencidas somem da lista), da mais nova para a mais antiga. */
export async function listAssistantKeys(db: Db, userId: string, now = new Date()): Promise<AssistantKeyView[]> {
  const all = await collections(db).assistantKeys.find({ ownerId: userId }).sort({ createdAt: -1 }).toArray();
  return all.filter((k) => !k.expiresAt || k.expiresAt > now.toISOString()).map(view);
}

/** Cria a chave. A chave em texto só existe na resposta desta chamada: no banco fica só o hash. */
export async function createAssistantKey(db: Db, userId: string, input: NewAssistantKey, now = new Date()): Promise<{ key: string; record: AssistantKeyView }> {
  if ((await listAssistantKeys(db, userId, now)).length >= ASSISTANT_KEY_MAX) {
    throw new HttpError(409, `Você já tem ${ASSISTANT_KEY_MAX} chaves. Revogue uma para gerar outra.`);
  }
  const key = KEY_PREFIX + randomBytes(24).toString("base64url");
  const days = ASSISTANT_KEY_VALIDITY_DAYS[input.validity];
  const doc: AssistantKey = {
    _id: randomUUID(),
    ownerId: userId,
    name: input.name,
    hash: hashKey(key),
    createdAt: now.toISOString(),
    expiresAt: days == null ? null : new Date(now.getTime() + days * DAY_MS).toISOString(),
    lastUsedAt: null,
    includeBody: input.includeBody,
    allowWrite: input.allowWrite,
  };
  await collections(db).assistantKeys.insertOne(doc);
  return { key, record: view(doc) };
}

/** Revoga (apaga) uma chave da própria pessoa. */
export async function revokeAssistantKey(db: Db, userId: string, id: string): Promise<void> {
  const { deletedCount } = await collections(db).assistantKeys.deleteOne({ _id: id, ownerId: userId });
  if (!deletedCount) throw new HttpError(404, "Chave não encontrada");
}

export interface AssistantAuth {
  userId: string;
  keyId: string;
  includeBody: boolean;
  allowWrite: boolean;
}

/** Confere a chave do assistente. Qualquer problema (formato, desconhecida, vencida) é o mesmo 401. */
export async function authenticateAssistantKey(db: Db, raw: string | null | undefined, now = new Date()): Promise<AssistantAuth> {
  const unauthorized = new HttpError(401, "Chave inválida, vencida ou revogada");
  if (!raw || !raw.startsWith(KEY_PREFIX) || raw.length > 100) throw unauthorized;
  const c = collections(db).assistantKeys;
  const k = await c.findOne({ hash: hashKey(raw) });
  if (!k || (k.expiresAt && k.expiresAt <= now.toISOString())) throw unauthorized;
  if (!k.lastUsedAt || now.getTime() - Date.parse(k.lastUsedAt) > TOUCH_EVERY_MS) {
    await c.updateOne({ _id: k._id }, { $set: { lastUsedAt: now.toISOString() } });
  }
  return { userId: k.ownerId, keyId: k._id, includeBody: k.includeBody, allowWrite: k.allowWrite === true };
}

/** Chave do cabeçalho "Authorization: Bearer fh_live_…". */
export function bearerKey(req: Request): string | null {
  return /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;
}
