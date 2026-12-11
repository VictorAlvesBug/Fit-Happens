import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import type { DayNote, DiaryEntry } from "@fit-happens/shared";
import { getVisibleFood } from "./foods.ts";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";
import { customizeSnapshot, recipeSnapshot } from "./recipes.ts";
import { getUser } from "./users.ts";

/** Garante que a refeição existe nas configurações do usuário. */
async function assertMealSlot(db: Db, userId: string, mealSlotId: string) {
  const user = await getUser(db, userId);
  if (!user) throw new HttpError(401, "Usuário não encontrado");
  if (!user.settings.mealSlots.some((m) => m.id === mealSlotId)) {
    throw new HttpError(400, "Refeição não encontrada nas suas configurações");
  }
}

export async function listEntries(db: Db, userId: string, date: string): Promise<DiaryEntry[]> {
  return collections(db).diaryEntries.find({ ownerId: userId, date }).sort({ createdAt: 1 }).toArray();
}

type PlateIngredient = { type: "food" | "recipe"; refId: string; grams: number };

export interface NewEntry {
  date: string;
  mealSlotId: string;
  type: "food" | "recipe";
  refId: string;
  grams: number;
  serving?: { name: string; quantity: number };
  /** Só receitas: composição ajustada só neste lançamento (quantidades no prato). */
  ingredients?: PlateIngredient[];
}

/** Nome e nutrientes (e, nas receitas, a composição) congelados no lançamento. */
async function snapshotFor(db: Db, userId: string, input: NewEntry): Promise<DiaryEntry["snapshot"]> {
  if (input.type === "recipe") {
    const snap = await recipeSnapshot(db, userId, input.refId);
    return input.ingredients ? customizeSnapshot(db, userId, snap, input.grams, input.ingredients) : snap;
  }
  if (input.ingredients) throw new HttpError(400, "Só receitas têm ingredientes");
  const food = await getVisibleFood(db, userId, input.refId);
  if (!food) throw new HttpError(404, "Alimento não encontrado");
  return { name: food.brand ? `${food.name} (${food.brand})` : food.name, per100g: food.per100g };
}

/** Lança um alimento ou uma receita. Nome e nutrientes são congelados no snapshot. */
export async function createEntry(db: Db, userId: string, input: NewEntry): Promise<DiaryEntry> {
  await assertMealSlot(db, userId, input.mealSlotId);
  const snapshot = await snapshotFor(db, userId, input);
  const entry: DiaryEntry = {
    _id: randomUUID(),
    ownerId: userId,
    date: input.date,
    mealSlotId: input.mealSlotId,
    type: input.type,
    refId: input.refId,
    grams: input.grams,
    ...(input.serving ? { serving: input.serving } : {}),
    snapshot,
    createdAt: new Date().toISOString(),
  };
  await collections(db).diaryEntries.insertOne(entry);
  return entry;
}

export interface EntryPatch {
  grams?: number;
  /** null remove a porção (quantidade passa a ser só em gramas). */
  serving?: { name: string; quantity: number } | null;
  date?: string;
  mealSlotId?: string;
  /** Só receitas: ajusta os ingredientes só neste lançamento (quantidades no prato). */
  ingredients?: PlateIngredient[];
}

/** Edita quantidade e/ou move o lançamento para outro dia/refeição. */
export async function updateEntry(db: Db, userId: string, id: string, patch: EntryPatch): Promise<DiaryEntry> {
  if (patch.mealSlotId) await assertMealSlot(db, userId, patch.mealSlotId);
  const { serving, ingredients, ...rest } = patch;
  const update: { $set: Partial<DiaryEntry>; $unset?: { serving: "" } } = { $set: rest };
  if (ingredients) {
    const current = await collections(db).diaryEntries.findOne({ _id: id, ownerId: userId });
    if (!current) throw new HttpError(404, "Lançamento não encontrado");
    if (current.type !== "recipe" || !current.snapshot.recipe) throw new HttpError(400, "Só receitas têm ingredientes");
    const snap = { name: current.snapshot.name, recipe: current.snapshot.recipe };
    update.$set.snapshot = await customizeSnapshot(db, userId, snap, patch.grams ?? current.grams, ingredients);
  }
  if (serving === null) update.$unset = { serving: "" };
  else if (serving) update.$set.serving = serving;
  if (Object.keys(update.$set).length === 0 && !update.$unset) throw new HttpError(400, "Nada para alterar");

  const entry = await collections(db).diaryEntries.findOneAndUpdate({ _id: id, ownerId: userId }, update, {
    returnDocument: "after",
  });
  if (!entry) throw new HttpError(404, "Lançamento não encontrado");
  return entry;
}

/**
 * Exclui lançamentos, guardando uma cópia por 7 dias para o "Desfazer".
 * Devolve os lançamentos removidos.
 */
export async function deleteEntries(db: Db, userId: string, ids: string[]): Promise<DiaryEntry[]> {
  const c = collections(db);
  const found = await c.diaryEntries.find({ _id: { $in: ids }, ownerId: userId }).toArray();
  if (found.length !== new Set(ids).size) throw new HttpError(404, "Lançamento não encontrado");
  const deletedAt = new Date();
  await c.deletedEntries.deleteMany({ _id: { $in: ids } });
  await c.deletedEntries.insertMany(found.map((e) => ({ ...e, deletedAt })));
  await c.diaryEntries.deleteMany({ _id: { $in: ids }, ownerId: userId });
  return found;
}

export async function deleteEntry(db: Db, userId: string, id: string): Promise<void> {
  await deleteEntries(db, userId, [id]);
}

/** Desfaz uma exclusão recente: devolve os lançamentos ao diário. */
export async function restoreEntries(db: Db, userId: string, ids: string[]): Promise<DiaryEntry[]> {
  const c = collections(db);
  const found = await c.deletedEntries.find({ _id: { $in: ids }, ownerId: userId }).toArray();
  if (found.length === 0) throw new HttpError(404, "Nada para desfazer");
  const entries: DiaryEntry[] = found.map(({ deletedAt: _d, ...e }) => e);
  const existing = new Set(
    (await c.diaryEntries.find({ _id: { $in: entries.map((e) => e._id) } }, { projection: { _id: 1 } }).toArray()).map(
      (e) => e._id,
    ),
  );
  const toInsert = entries.filter((e) => !existing.has(e._id));
  if (toInsert.length) await c.diaryEntries.insertMany(toInsert);
  await c.deletedEntries.deleteMany({ _id: { $in: entries.map((e) => e._id) }, ownerId: userId });
  return entries;
}

/** Move vários lançamentos para outro dia/refeição. */
export async function moveEntries(
  db: Db,
  userId: string,
  ids: string[],
  target: { date: string; mealSlotId: string },
): Promise<DiaryEntry[]> {
  await assertMealSlot(db, userId, target.mealSlotId);
  const c = collections(db).diaryEntries;
  const n = await c.countDocuments({ _id: { $in: ids }, ownerId: userId });
  if (n !== new Set(ids).size) throw new HttpError(404, "Lançamento não encontrado");
  await c.updateMany({ _id: { $in: ids }, ownerId: userId }, { $set: target });
  return c.find({ _id: { $in: ids }, ownerId: userId }).sort({ createdAt: 1 }).toArray();
}

/** Copia lançamentos (com o snapshot original) para outro dia/refeição. */
export async function copyEntries(
  db: Db,
  userId: string,
  ids: string[],
  target: { date: string; mealSlotId: string },
): Promise<DiaryEntry[]> {
  await assertMealSlot(db, userId, target.mealSlotId);
  const c = collections(db).diaryEntries;
  const originals = await c.find({ _id: { $in: ids }, ownerId: userId }).toArray();
  if (originals.length !== new Set(ids).size) throw new HttpError(404, "Lançamento não encontrado");
  const now = new Date().toISOString();
  const order = new Map(ids.map((id, i) => [id, i]));
  const copies = originals
    .sort((a, b) => order.get(a._id)! - order.get(b._id)!)
    .map((e) => ({ ...e, _id: randomUUID(), date: target.date, mealSlotId: target.mealSlotId, createdAt: now }));
  await c.insertMany(copies);
  return copies;
}

/**
 * Copia refeições inteiras de um dia para outro, mantendo cada item na
 * mesma refeição de origem.
 */
export async function copyMeals(
  db: Db,
  userId: string,
  input: { from: string; to: string; mealSlotIds: string[] },
): Promise<DiaryEntry[]> {
  const c = collections(db).diaryEntries;
  const originals = await c
    .find({ ownerId: userId, date: input.from, mealSlotId: { $in: input.mealSlotIds } })
    .sort({ createdAt: 1 })
    .toArray();
  if (originals.length === 0) return [];
  const now = new Date().toISOString();
  const copies = originals.map((e) => ({ ...e, _id: randomUUID(), date: input.to, createdAt: now }));
  await c.insertMany(copies);
  return copies;
}

const noteId = (userId: string, date: string) => `${userId}:${date}`;

export async function getNote(db: Db, userId: string, date: string): Promise<DayNote | null> {
  return collections(db).dayNotes.findOne({ _id: noteId(userId, date), ownerId: userId });
}

/** Grava a nota do dia; texto vazio apaga a nota. */
export async function saveNote(db: Db, userId: string, date: string, text: string): Promise<DayNote | null> {
  const c = collections(db).dayNotes;
  const _id = noteId(userId, date);
  const trimmed = text.trim();
  if (!trimmed) {
    await c.deleteOne({ _id, ownerId: userId });
    return null;
  }
  const note: DayNote = { _id, ownerId: userId, date, text: trimmed, updatedAt: new Date().toISOString() };
  await c.replaceOne({ _id }, note, { upsert: true });
  return note;
}
