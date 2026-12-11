import type { Db } from "mongodb";
import type { MealSlot, User, UserSettings } from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";
import { getUser } from "./users.ts";

async function requireUserDoc(db: Db, userId: string): Promise<User> {
  const user = await getUser(db, userId);
  if (!user) throw new HttpError(401, "Usuário não encontrado");
  return user;
}

/** Quantos lançamentos (em todos os dias) cada refeição tem. */
export async function mealEntryCounts(db: Db, userId: string): Promise<Record<string, number>> {
  const rows = await collections(db)
    .diaryEntries.aggregate<{ _id: string; n: number }>([
      { $match: { ownerId: userId } },
      { $group: { _id: "$mealSlotId", n: { $sum: 1 } } },
    ])
    .toArray();
  return Object.fromEntries(rows.map((r) => [r._id, r.n]));
}

/** Refeições que saem da lista nova e ainda têm lançamentos. */
async function removedWithEntries(db: Db, userId: string, current: MealSlot[], next: MealSlot[]) {
  const keep = new Set(next.map((s) => s.id));
  const removed = current.filter((s) => !keep.has(s.id));
  if (!removed.length) return [];
  const counts = await mealEntryCounts(db, userId);
  return removed.filter((s) => (counts[s.id] ?? 0) > 0).map((s) => ({ slot: s, count: counts[s.id]! }));
}

async function setSettings(db: Db, userId: string, patch: Partial<UserSettings>): Promise<User> {
  const $set = Object.fromEntries(Object.entries(patch).map(([key, value]) => [`settings.${key}`, value]));
  if (Object.keys($set).length === 0) throw new HttpError(400, "Nada para alterar");
  const user = await collections(db).users.findOneAndUpdate({ _id: userId }, { $set }, { returnDocument: "after" });
  if (!user) throw new HttpError(401, "Usuário não encontrado");
  return user;
}

/**
 * Altera só os campos enviados das configurações. Recusa (409) remover uma
 * refeição que ainda tem lançamentos: para isso use `updateMeals`, que move
 * os lançamentos antes, para nenhum ficar sem refeição.
 */
export async function updateSettings(db: Db, userId: string, patch: Partial<UserSettings>): Promise<User> {
  if (patch.mealSlots) {
    const user = await requireUserDoc(db, userId);
    const blocked = await removedWithEntries(db, userId, user.settings.mealSlots, patch.mealSlots);
    if (blocked.length) {
      throw new HttpError(409, `A refeição ${blocked[0]!.slot.name} tem lançamentos. Escolha para onde eles vão antes de removê-la.`);
    }
  }
  return setSettings(db, userId, patch);
}

/**
 * Grava a lista de refeições. Os lançamentos (de todos os dias, inclusive os
 * guardados para o "Desfazer") de cada refeição removida vão para a refeição
 * indicada em `moveEntries`; nada é apagado.
 */
export async function updateMeals(
  db: Db,
  userId: string,
  input: { mealSlots: MealSlot[]; moveEntries: Record<string, string> },
): Promise<{ user: User; moved: number }> {
  const user = await requireUserDoc(db, userId);
  const keep = new Set(input.mealSlots.map((s) => s.id));
  const blocked = await removedWithEntries(db, userId, user.settings.mealSlots, input.mealSlots);
  for (const { slot } of blocked) {
    const target = input.moveEntries[slot.id];
    if (!target) throw new HttpError(409, `A refeição ${slot.name} tem lançamentos. Escolha para onde eles vão antes de removê-la.`);
    if (!keep.has(target)) throw new HttpError(400, "Refeição de destino não encontrada");
  }
  const c = collections(db);
  let moved = 0;
  for (const { slot } of blocked) {
    const to = input.moveEntries[slot.id]!;
    const r = await c.diaryEntries.updateMany({ ownerId: userId, mealSlotId: slot.id }, { $set: { mealSlotId: to } });
    await c.deletedEntries.updateMany({ ownerId: userId, mealSlotId: slot.id }, { $set: { mealSlotId: to } });
    moved += r.modifiedCount;
  }
  return { user: await setSettings(db, userId, { mealSlots: input.mealSlots }), moved };
}
