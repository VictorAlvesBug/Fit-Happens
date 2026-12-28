import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { QUICK_ADD_NAME, byEntryOrder, placeKeys, quickNutrients, type DayNote, type DiaryEntry, type QuickMacros } from "@fit-happens/shared";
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
  const list = await collections(db).diaryEntries.find({ ownerId: userId, date }).sort({ createdAt: 1 }).toArray();
  return list.sort(byEntryOrder);
}

type PlateIngredient = { type: "food" | "recipe"; refId: string; grams: number };

export interface NewFoodEntry {
  /** Id gerado no aparelho (uuid), para lançar sem conexão e reenviar sem duplicar. */
  clientId?: string;
  date: string;
  mealSlotId: string;
  type: "food" | "recipe";
  refId: string;
  grams: number;
  serving?: { name: string; quantity: number };
  /** Só receitas: composição ajustada só neste lançamento (quantidades no prato). */
  ingredients?: PlateIngredient[];
}

export interface NewQuickEntry {
  clientId?: string;
  date: string;
  mealSlotId: string;
  type: "quick";
  name?: string;
  carbs: number;
  fat: number;
  protein: number;
  alcohol?: number;
}

export type NewEntry = NewFoodEntry | NewQuickEntry;

/** Snapshot e campos fixos de uma adição rápida (grams = 100, per100g = totais). */
export function quickFields(name: string | undefined, macros: QuickMacros) {
  return {
    type: "quick" as const,
    refId: "quick",
    grams: 100,
    quick: macros,
    snapshot: { name: name?.trim() || QUICK_ADD_NAME, per100g: quickNutrients(macros) },
  };
}

/** Nome e nutrientes (e, nas receitas, a composição) congelados no lançamento. */
async function snapshotFor(db: Db, userId: string, input: NewFoodEntry): Promise<DiaryEntry["snapshot"]> {
  if (input.type === "recipe") {
    const snap = await recipeSnapshot(db, userId, input.refId);
    if (!input.ingredients) return snap;
    return (await customizeSnapshot(db, userId, snap, input.ingredients)).snapshot;
  }
  if (input.ingredients) throw new HttpError(400, "Só receitas têm ingredientes");
  const food = await getVisibleFood(db, userId, input.refId);
  if (!food) throw new HttpError(404, "Alimento não encontrado");
  return { name: food.brand ? `${food.name} (${food.brand})` : food.name, per100g: food.per100g };
}

/** Lança um alimento, uma receita ou uma adição rápida. Nome e nutrientes são congelados no snapshot. */
export async function createEntry(db: Db, userId: string, input: NewEntry): Promise<DiaryEntry> {
  // Reenvio de um lançamento feito sem conexão: o id veio do aparelho; se já existe, devolve o mesmo.
  if (input.clientId) {
    const existing = await collections(db).diaryEntries.findOne({ _id: input.clientId });
    if (existing) {
      if (existing.ownerId !== userId) throw new HttpError(409, "Id já usado");
      return existing;
    }
  }
  await assertMealSlot(db, userId, input.mealSlotId);
  if (input.type === "quick") {
    const macros = { carbs: input.carbs, fat: input.fat, protein: input.protein, alcohol: input.alcohol ?? 0 };
    const entry: DiaryEntry = {
      _id: input.clientId ?? randomUUID(),
      ownerId: userId,
      date: input.date,
      mealSlotId: input.mealSlotId,
      ...quickFields(input.name, macros),
      createdAt: new Date().toISOString(),
    };
    await collections(db).diaryEntries.insertOne(entry);
    return entry;
  }
  const snapshot = await snapshotFor(db, userId, input);
  // Receita com a composição ajustada: o lançamento é o prato (1 porção do peso dele).
  const plate = snapshot.recipe?.customized ? snapshot.recipe.totalWeightG : null;
  const entry: DiaryEntry = {
    _id: input.clientId ?? randomUUID(),
    ownerId: userId,
    date: input.date,
    mealSlotId: input.mealSlotId,
    type: input.type,
    refId: input.refId,
    grams: plate ?? input.grams,
    ...(plate ? { serving: { name: "porção", quantity: 1 } } : input.serving ? { serving: input.serving } : {}),
    snapshot,
    createdAt: new Date().toISOString(),
  };
  await collections(db).diaryEntries.insertOne(entry);
  return entry;
}

/**
 * O prato tem os mesmos ingredientes da receita, todos na mesma proporção? A tolerância é de 1% ou de
 * 0,06 g por ingrediente (o que for maior): os pesos do prato têm uma casa decimal, e em quantidades
 * pequenas (3,0 g de ômega 3) esse arredondamento sozinho passa de 1%.
 */
export function samePlateAsRecipe(recipe: { type: string; refId: string; grams: number }[], plate: PlateIngredient[]): boolean {
  if (recipe.length === 0 || recipe.length !== plate.length) return false;
  const byKey = new Map(plate.map((p) => [`${p.type}:${p.refId}`, p.grams]));
  if (byKey.size !== plate.length) return false;
  let recipeSum = 0;
  let plateSum = 0;
  for (const r of recipe) {
    const g = byKey.get(`${r.type}:${r.refId}`);
    if (g === undefined || !(r.grams > 0) || !(g > 0)) return false;
    recipeSum += r.grams;
    plateSum += g;
  }
  const scale = plateSum / recipeSum;
  return recipe.every((r) => {
    const g = byKey.get(`${r.type}:${r.refId}`)!;
    return Math.abs(g - r.grams * scale) <= Math.max(0.06, g * 0.01);
  });
}

export interface EntryPatch {
  grams?: number;
  /** null remove a porção (quantidade passa a ser só em gramas). */
  serving?: { name: string; quantity: number } | null;
  date?: string;
  mealSlotId?: string;
  /** Só adição rápida: descrição e macros (as calorias são recalculadas). */
  name?: string;
  carbs?: number;
  fat?: number;
  protein?: number;
  alcohol?: number;
  /** Só receitas: ajusta os ingredientes só neste lançamento (quantidades no prato). */
  ingredients?: PlateIngredient[];
}

const QUICK_KEYS = ["name", "carbs", "fat", "protein", "alcohol"] as const;

/** Edita quantidade (ou os macros da adição rápida) e/ou move para outro dia/refeição. */
export async function updateEntry(db: Db, userId: string, id: string, patch: EntryPatch): Promise<DiaryEntry> {
  if (patch.mealSlotId) await assertMealSlot(db, userId, patch.mealSlotId);
  const { serving, name, carbs, fat, protein, alcohol, ingredients, ...rest } = patch;
  const update: { $set: Partial<DiaryEntry>; $unset?: { serving: "" } } = { $set: rest };
  const changedAt = new Date().toISOString();

  const touchesQuick = QUICK_KEYS.some((k) => patch[k] !== undefined);
  const touchesQuantity = patch.grams !== undefined || serving !== undefined;
  if (touchesQuick || touchesQuantity || ingredients) {
    const current = await collections(db).diaryEntries.findOne({ _id: id, ownerId: userId });
    if (!current) throw new HttpError(404, "Lançamento não encontrado");
    const isQuick = current.type === "quick";
    if (touchesQuick && !isQuick) throw new HttpError(400, "Só a adição rápida tem macros editáveis");
    if (touchesQuantity && isQuick) throw new HttpError(400, "Adição rápida não tem quantidade: edite os macros");
    if (touchesQuick) {
      const old = current.quick ?? { carbs: 0, fat: 0, protein: 0, alcohol: 0 };
      const macros = {
        carbs: carbs ?? old.carbs,
        fat: fat ?? old.fat,
        protein: protein ?? old.protein,
        alcohol: alcohol ?? old.alcohol,
      };
      if (macros.carbs + macros.fat + macros.protein + macros.alcohol <= 0) {
        throw new HttpError(400, "Informe pelo menos um macro");
      }
      const fields = quickFields(name !== undefined ? name : current.snapshot.name, macros);
      update.$set.quick = fields.quick;
      update.$set.snapshot = fields.snapshot;
    }
    if (ingredients) {
      if (current.type !== "recipe" || !current.snapshot.recipe) throw new HttpError(400, "Só receitas têm ingredientes");
      const snap = { name: current.snapshot.name, recipe: current.snapshot.recipe };
      // O lançamento passa a ser o prato: peso = soma do prato (ajustada pelo peso pronto), 1 porção.
      const custom = await customizeSnapshot(db, userId, snap, ingredients);
      // Voltou à composição da receita (mesmos ingredientes, mesma proporção): religa o lançamento
      // à receita, sem "personalizado" nem "desatualizado".
      const fresh = await recipeSnapshot(db, userId, current.refId).catch(() => null);
      const relink = fresh && samePlateAsRecipe(fresh.recipe!.ingredients, ingredients);
      if (relink) {
        const f = fresh.recipe!;
        const plateRaw = ingredients.reduce((t, i) => t + i.grams, 0);
        const rawBase = f.ingredients.reduce((t, i) => t + i.grams, 0);
        const grams = Math.round(plateRaw * (rawBase > 0 && f.totalWeightG > 0 ? f.totalWeightG / rawBase : 1) * 10) / 10;
        update.$set.snapshot = fresh;
        update.$set.grams = grams;
        update.$set.serving = { name: "porção", quantity: f.servingGrams > 0 ? Math.round((grams / f.servingGrams) * 100) / 100 : 1 };
      } else {
        update.$set.snapshot = custom.snapshot;
        update.$set.grams = custom.grams;
        update.$set.serving = { name: "porção", quantity: 1 };
      }
    }
  }
  if (ingredients) {
    // Já definido acima (o prato vira 1 porção).
  } else if (serving === null) update.$unset = { serving: "" };
  else if (serving) update.$set.serving = serving;
  if (Object.keys(update.$set).length === 0 && !update.$unset) throw new HttpError(400, "Nada para alterar");
  update.$set.updatedAt = changedAt;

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

/**
 * "Explodir" uma receita lançada: troca o lançamento por um lançamento para cada ingrediente,
 * na mesma refeição e dia, com as quantidades que couberam no prato. Ingredientes cujo
 * alimento/receita não existe mais são ignorados. O lançamento original vai para a lixeira
 * (dá para desfazer com /restore, apagando antes os criados).
 */
export async function explodeEntry(
  db: Db,
  userId: string,
  id: string,
): Promise<{ created: DiaryEntry[]; removed: DiaryEntry; skipped: string[] }> {
  const entry = await collections(db).diaryEntries.findOne({ _id: id, ownerId: userId });
  if (!entry) throw new HttpError(404, "Lançamento não encontrado");
  const recipe = entry.type === "recipe" ? entry.snapshot.recipe : undefined;
  if (!recipe) throw new HttpError(400, "Só receitas lançadas podem ser explodidas");
  const share = recipe.totalWeightG > 0 ? entry.grams / recipe.totalWeightG : 0;
  const skipped: string[] = [];
  const parts = recipe.ingredients.filter((i) => {
    if (i.missing) skipped.push(i.name);
    return !i.missing;
  });
  if (parts.length === 0) throw new HttpError(400, "A receita lançada não tem ingredientes disponíveis");
  const created: DiaryEntry[] = [];
  try {
    for (const i of parts) {
      const grams = Math.round(i.grams * share * 10) / 10;
      if (!(grams > 0)) continue;
      created.push(
        await createEntry(db, userId, { date: entry.date, mealSlotId: entry.mealSlotId, type: i.type, refId: i.refId, grams }),
      );
    }
  } catch (e) {
    if (created.length) await collections(db).diaryEntries.deleteMany({ _id: { $in: created.map((c) => c._id) }, ownerId: userId });
    throw e;
  }
  if (created.length === 0) throw new HttpError(400, "Nenhum ingrediente com quantidade neste prato");
  const [removed] = await deleteEntries(db, userId, [id]);
  return { created, removed: removed!, skipped };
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
  /** Os itens entram antes deste; sem ele (ou nulo) vão para o fim da refeição. */
  beforeId?: string | null,
): Promise<DiaryEntry[]> {
  await assertMealSlot(db, userId, target.mealSlotId);
  const c = collections(db).diaryEntries;
  const n = await c.countDocuments({ _id: { $in: ids }, ownerId: userId });
  if (n !== new Set(ids).size) throw new HttpError(404, "Lançamento não encontrado");
  const moving = new Set(ids);
  const siblings = (await c.find({ ownerId: userId, date: target.date, mealSlotId: target.mealSlotId }).toArray()).filter((e) => !moving.has(e._id));
  const keys = placeKeys(siblings, ids.length, beforeId);
  // Cada item recebe a sua posição, na ordem em que foram enviados.
  await Promise.all(ids.map((id, i) => c.updateOne({ _id: id, ownerId: userId }, { $set: { ...target, sortKey: keys[i]!, updatedAt: new Date().toISOString() } })));
  return (await c.find({ _id: { $in: ids }, ownerId: userId }).toArray()).sort(byEntryOrder);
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
    .map(({ sortKey: _k, ...e }, i) => ({ ...e, _id: randomUUID(), date: target.date, mealSlotId: target.mealSlotId, createdAt: now, sortKey: Date.parse(now) + i }));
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
  const copies = originals.sort(byEntryOrder).map(({ sortKey: _k, ...e }, i) => ({ ...e, _id: randomUUID(), date: input.to, createdAt: now, sortKey: Date.parse(now) + i }));
  await c.insertMany(copies);
  return copies;
}

export const noteId = (userId: string, date: string) => `${userId}:${date}`;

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
