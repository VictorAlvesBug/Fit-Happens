import type { Db } from "mongodb";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";

/**
 * Nomes de alimentos e receitas do usuário vivem numa lista só: não pode haver dois itens com o
 * mesmo nome, nem uma receita com o nome de um alimento dele. Vale o texto idêntico
 * (maiúsculas e minúsculas contam). Outras pessoas podem usar o mesmo nome.
 */
export const DUPLICATE_NAME_MESSAGE = "Você já tem um alimento ou receita com esse nome. Use outro nome.";

/** O nome já é de outro item do usuário? `exceptId` é o item que está sendo editado. */
export async function nameTaken(db: Db, userId: string, name: string, exceptId?: string): Promise<boolean> {
  const c = collections(db);
  const [food, recipe] = await Promise.all([
    c.foods.findOne({ ownerId: userId, name, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }, { projection: { _id: 1 } }),
    c.recipes.findOne({ ownerId: userId, name, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }, { projection: { _id: 1 } }),
  ]);
  return !!food || !!recipe;
}

/** Erro 409 se o nome já está em uso (criar, renomear). */
export async function assertNameFree(db: Db, userId: string, name: string, exceptId?: string): Promise<void> {
  if (await nameTaken(db, userId, name, exceptId)) throw new HttpError(409, DUPLICATE_NAME_MESSAGE);
}

/** "Arroz (cópia)", "Arroz (cópia 2)", "Arroz (cópia 3)"...: o primeiro livre, como o Windows faz. */
export async function copyName(db: Db, userId: string, base: string, exceptId?: string): Promise<string> {
  const stem = base.replace(/ \(cópia( \d+)?\)$/, "");
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? `${stem} (cópia)` : `${stem} (cópia ${n})`;
    if (!(await nameTaken(db, userId, candidate, exceptId))) return candidate;
  }
  throw new HttpError(409, DUPLICATE_NAME_MESSAGE);
}

/** Nome livre para itens criados pelo sistema (cópias, importação, receita feita do Diário): ajusta em vez de falhar. */
export async function freeName(db: Db, userId: string, name: string): Promise<string> {
  return (await nameTaken(db, userId, name)) ? copyName(db, userId, name) : name;
}

/**
 * Nomes que já estavam repetidos antes da regra: o item mais antigo fica como está e os mais novos
 * ganham "(cópia 2)", "(cópia 3)"... Nada é apagado. Idempotente (sem repetidos, não faz nada).
 */
export async function dedupeNames(db: Db): Promise<number> {
  const c = collections(db);
  const [foods, recipes] = await Promise.all([
    c.foods.find({ ownerId: { $ne: null }, source: "user" }, { projection: { ownerId: 1, name: 1, brand: 1, createdAt: 1 } }).toArray(),
    c.recipes.find({}, { projection: { ownerId: 1, name: 1, createdAt: 1 } }).toArray(),
  ]);
  type Item = { id: string; ownerId: string; name: string; brand?: string; createdAt: string; kind: "food" | "recipe" };
  const items: Item[] = [
    ...foods.map((f) => ({ id: f._id, ownerId: f.ownerId as string, name: f.name, brand: f.brand, createdAt: f.createdAt, kind: "food" as const })),
    ...recipes.map((r) => ({ id: r._id, ownerId: r.ownerId, name: r.name, createdAt: r.createdAt, kind: "recipe" as const })),
  ].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const seen = new Set<string>();
  let renamed = 0;
  for (const item of items) {
    const key = `${item.ownerId}\u0000${item.name}`;
    if (!seen.has(key)) {
      seen.add(key);
      continue;
    }
    const name = await copyName(db, item.ownerId, item.name, item.id);
    seen.add(`${item.ownerId}\u0000${name}`);
    if (item.kind === "food") {
      await c.foods.updateOne({ _id: item.id }, { $set: { name, updatedAt: new Date().toISOString() } });
      await c.diaryEntries.updateMany({ ownerId: item.ownerId, type: "food", refId: item.id }, { $set: { "snapshot.name": item.brand ? `${name} (${item.brand})` : name } });
    } else {
      await c.recipes.updateOne({ _id: item.id }, { $set: { name, updatedAt: new Date().toISOString() } });
      await c.diaryEntries.updateMany({ ownerId: item.ownerId, type: "recipe", refId: item.id }, { $set: { "snapshot.name": name } });
    }
    renamed++;
  }
  return renamed;
}
