import type { Db } from "mongodb";
import { mealOrderOf, type GoalBlock, type MacroGoals, type MealSlot, type User, type UserSettings } from "@fit-happens/shared";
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

const dayBefore = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

const mealGoalsOf = (slots: MealSlot[]): Record<string, Partial<MacroGoals>> =>
  Object.fromEntries(slots.filter((s) => s.goals).map((s) => [s.id, s.goals!]));

/**
 * Se as metas do dia ou das refeições mudaram, o bloco anterior vai para o
 * histórico com o período em que valeu (até a véspera de `effectiveFrom`).
 * Não arquiva quando ainda não houve primeiro acesso (nada valeu de fato) nem
 * quando a meta antiga não chegou a valer nenhum dia inteiro.
 */
function goalHistoryPatch(user: User, patch: Partial<UserSettings>, effectiveFrom: string): Partial<UserSettings> {
  const s = user.settings;
  const goalsChanged = patch.goals != null && JSON.stringify(patch.goals) !== JSON.stringify(s.goals);
  const mealsChanged =
    patch.mealSlots != null && JSON.stringify(mealGoalsOf(patch.mealSlots)) !== JSON.stringify(mealGoalsOf(s.mealSlots));
  // Ordem das refeições que continuam existindo (criar ou remover uma refeição sozinho não conta).
  const sameIds = (ids: string[], other: string[]) => ids.filter((id) => other.includes(id));
  const newOrder = patch.mealSlots ? mealOrderOf(patch.mealSlots) : [];
  const oldOrder = mealOrderOf(s.mealSlots);
  const orderChanged =
    patch.mealSlots != null && JSON.stringify(sameIds(newOrder, oldOrder)) !== JSON.stringify(sameIds(oldOrder, newOrder));
  if (!goalsChanged && !mealsChanged && !orderChanged) return {};
  const out: Partial<UserSettings> = { goalsSince: effectiveFrom };
  if (s.onboardingDone === false) return out;
  const from = s.goalsSince ?? user.createdAt.slice(0, 10);
  const to = dayBefore(effectiveFrom);
  if (from > to) return out; // a meta antiga não valeu nenhum dia: só substitui
  const block: GoalBlock = { from, to, goals: s.goals, mealOrder: oldOrder, ...(Object.keys(mealGoalsOf(s.mealSlots)).length ? { mealGoals: mealGoalsOf(s.mealSlots) } : {}) };
  return { ...out, goalHistory: [...(s.goalHistory ?? []), block] };
}

async function setSettings(
  db: Db,
  userId: string,
  patch: Partial<UserSettings>,
  goalsFrom?: string,
): Promise<User> {
  if (Object.keys(patch).length === 0) throw new HttpError(400, "Nada para alterar");
  let full = patch;
  if (patch.goals || patch.mealSlots) {
    const user = await requireUserDoc(db, userId);
    full = { ...patch, ...goalHistoryPatch(user, patch, goalsFrom ?? new Date().toISOString().slice(0, 10)) };
  }
  const $set = Object.fromEntries(Object.entries(full).map(([key, value]) => [`settings.${key}`, value]));
  const user = await collections(db).users.findOneAndUpdate({ _id: userId }, { $set }, { returnDocument: "after" });
  if (!user) throw new HttpError(401, "Usuário não encontrado");
  return user;
}

/**
 * Altera só os campos enviados das configurações. Recusa (409) remover uma
 * refeição que ainda tem lançamentos: para isso use `updateMeals`, que move
 * os lançamentos antes, para nenhum ficar sem refeição.
 */
export async function updateSettings(
  db: Db,
  userId: string,
  patch: Partial<UserSettings>,
  goalsFrom?: string,
): Promise<User> {
  if (patch.mealSlots) {
    const user = await requireUserDoc(db, userId);
    const blocked = await removedWithEntries(db, userId, user.settings.mealSlots, patch.mealSlots);
    if (blocked.length) {
      throw new HttpError(409, `A refeição ${blocked[0]!.slot.name} tem lançamentos. Escolha para onde eles vão antes de removê-la.`);
    }
  }
  return setSettings(db, userId, patch, goalsFrom);
}

/**
 * Grava a lista de refeições. Os lançamentos (de todos os dias, inclusive os
 * guardados para o "Desfazer") de cada refeição removida vão para a refeição
 * indicada em `moveEntries`; nada é apagado.
 */
export async function updateMeals(
  db: Db,
  userId: string,
  input: { mealSlots: MealSlot[]; moveEntries: Record<string, string>; goalsFrom?: string },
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
  return { user: await setSettings(db, userId, { mealSlots: input.mealSlots }, input.goalsFrom), moved };
}
