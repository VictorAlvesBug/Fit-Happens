import { z } from "zod";
import { isEmail, normalizeWhatsapp, TESTER_CONSENT_TEXT, TESTER_CONSENT_VERSION, type AdminTesterView, type TesterView } from "@fit-happens/shared";
import type { Db } from "mongodb";
import { HttpError } from "./http.ts";
import { collections, type Tester } from "./mongodb.ts";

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

export async function listAdminTesters(db: Db): Promise<AdminTesterView[]> {
  const all = await collections(db).testers.find({}).sort({ createdAt: -1 }).limit(500).toArray();
  return all.map((t) => ({ ...view(t), _id: t._id, name: t.name, status: t.status }));
}

export const setTesterStatus = z.object({ status: z.enum(["waiting", "added"]) });

export async function updateTesterStatus(db: Db, id: string, status: "waiting" | "added"): Promise<void> {
  const { matchedCount } = await collections(db).testers.updateOne({ _id: id }, { $set: { status } });
  if (!matchedCount) throw new HttpError(404, "Testador não encontrado");
}
