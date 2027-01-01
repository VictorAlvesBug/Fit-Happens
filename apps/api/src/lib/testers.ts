import { z } from "zod";
import { isEmail, normalizeWhatsapp, TESTER_CONSENT_TEXT, TESTER_CONSENT_VERSION, type AdminAccountView, type AdminTesters, type TesterView } from "@fit-happens/shared";
import type { Db } from "mongodb";
import { HttpError } from "./http.ts";
import { collections, type Tester } from "./mongodb.ts";

/** Convite para testadores desligado por padrão: só liga com TESTER_INVITE_ENABLED=1 no servidor. */
export const testerInviteEnabled = (): boolean => process.env.TESTER_INVITE_ENABLED === "1";
export function requireTesterInvite(): void {
  if (!testerInviteEnabled()) throw new HttpError(404, "Convite para testadores indisponível");
}

export const newTester = z.object({
  email: z.string().trim().toLowerCase().max(200).refine(isEmail, "Informe um e-mail válido"),
  whatsapp: z.string().trim().max(40),
  consent: z.literal(true, { message: "Marque a caixinha de consentimento" }),
});
export type NewTesterInput = z.output<typeof newTester>;

const view = (t: Tester): TesterView => ({ email: t.email, whatsapp: t.whatsapp, createdAt: t.createdAt });

export async function getTester(db: Db, userId: string): Promise<TesterView | null> {
  const t = await collections(db).testers.findOne({ ownerId: userId, status: { $ne: "left" } });
  return t ? view(t) : null;
}

/** Cadastra (ou atualiza) o convite da própria conta. Quem já foi cadastrado no Play Console mantém a situação. */
export async function saveTester(db: Db, userId: string, input: NewTesterInput, now = new Date()): Promise<TesterView> {
  const whatsapp = normalizeWhatsapp(input.whatsapp);
  if (!whatsapp) throw new HttpError(400, "Informe um WhatsApp válido, com DDD");
  const user = await collections(db).users.findOne({ _id: userId }, { projection: { name: 1 } });
  if (!user) throw new HttpError(401, "Conta não encontrada");
  const c = collections(db).testers;
  const existing = await c.findOne({ ownerId: userId });
  const fields = { name: user.name, email: input.email, whatsapp, consentText: TESTER_CONSENT_TEXT, consentVersion: TESTER_CONSENT_VERSION };
  if (existing) {
    const status = existing.status === "left" ? "waiting" : existing.status;
    await c.updateOne({ _id: existing._id }, { $set: { ...fields, status, ...(existing.status === "left" ? { createdAt: now.toISOString() } : {}) } });
    return view({ ...existing, ...fields, status, createdAt: existing.status === "left" ? now.toISOString() : existing.createdAt });
  }
  const doc: Tester = { _id: crypto.randomUUID(), ownerId: userId, ...fields, status: "waiting", createdAt: now.toISOString() };
  await c.insertOne(doc);
  return view(doc);
}

/** Sair da lista: apaga o registro (e-mail e WhatsApp). */
export async function removeTester(db: Db, userId: string): Promise<void> {
  await collections(db).testers.deleteOne({ ownerId: userId });
}

export const appAccessReport = z.object({ source: z.enum(["play", "apk"]), build: z.number().int().min(1).max(10_000_000).optional() });

/** O app Android avisa a cada abertura: quando a conta abriu e de onde veio a instalação. */
export async function recordAndroidAccess(db: Db, userId: string, source: "play" | "apk", build?: number, now = new Date()): Promise<void> {
  await collections(db).users.updateOne({ _id: userId }, { $set: { androidAccess: { source, lastAt: now.toISOString(), ...(build ? { build } : {}) } } });
}

/**
 * Todas as contas do app (por enquanto só testadores usam), com o convite de cada uma e se baixou o app.
 * O convite também conta como baixado quando o e-mail dele é o de qualquer conta que abriu o app no Android.
 */
export async function listAdminTesters(db: Db): Promise<AdminTesters> {
  const c = collections(db);
  const [users, testers] = await Promise.all([
    c.users.find({}, { projection: { name: 1, email: 1, createdAt: 1, androidAccess: 1 } }).sort({ createdAt: -1 }).limit(500).toArray(),
    c.testers.find({}).toArray(),
  ]);
  const byOwner = new Map(testers.map((t) => [t.ownerId, t]));
  const accessByEmail = new Map(users.filter((u) => u.androidAccess).map((u) => [u.email.toLowerCase(), u.androidAccess!]));
  const accounts: AdminAccountView[] = users.map((u) => {
    const t = byOwner.get(u._id);
    const access = u.androidAccess ?? (t ? accessByEmail.get(t.email.toLowerCase()) : undefined);
    return {
      _id: u._id,
      name: u.name,
      email: u.email,
      createdAt: u.createdAt,
      ...(t && t.status !== "left" ? { invite: { ...view(t), _id: t._id, status: t.status } } : {}),
      download: access ? { state: access.source, lastAt: access.lastAt, ...(access.build ? { build: access.build } : {}) } : { state: "none" },
    };
  });
  return { total: accounts.length, viaInvite: accounts.filter((a) => a.invite).length, accounts };
}

export const setTesterStatus = z.object({ status: z.enum(["waiting", "added"]) });

export async function updateTesterStatus(db: Db, id: string, status: "waiting" | "added"): Promise<void> {
  const { matchedCount } = await collections(db).testers.updateOne({ _id: id }, { $set: { status } });
  if (!matchedCount) throw new HttpError(404, "Testador não encontrado");
}
