import type { Db, Filter } from "mongodb";
import { HttpError } from "./http.ts";
import type { Food } from "@fit-happens/shared";
import { collections } from "./mongodb.ts";
import { copyStem } from "@fit-happens/shared";

/**
 * Nomes de alimentos e receitas do usuário: um alimento não repete outro com o mesmo nome E a mesma
 * marca (duas marcas do mesmo alimento podem coexistir); receitas não repetem receitas, e receita e
 * alimento não repetem o nome (aí a marca não conta). Vale o texto idêntico (maiúsculas e minúsculas
 * contam). Outras pessoas podem usar o mesmo nome.
 */
export const DUPLICATE_NAME_MESSAGE = "Você já tem um alimento ou receita com esse nome. Use outro nome.";
export const DUPLICATE_FOOD_MESSAGE = "Você já tem esse alimento com essa marca. Use outro nome ou outra marca.";

/** O item que está sendo criado ou renomeado. */
export interface NameCandidate {
  kind: "food" | "recipe";
  name: string;
  brand?: string | null;
}

/** O nome (e a marca, se for alimento) já é de outro item do usuário? `exceptId` é o item que está sendo editado. */
export async function nameTaken(db: Db, userId: string, item: NameCandidate, exceptId?: string): Promise<boolean> {
  const c = collections(db);
  const except = exceptId ? { _id: { $ne: exceptId } } : {};
  const brand = item.brand?.trim() ?? "";
  // Alimento x alimento: nome e marca juntos. Se o novo é receita, qualquer alimento com o nome conta.
  const foodFilter = (item.kind === "food" ? { name: item.name, brand: brand ? brand : { $in: ["", null] } } : { name: item.name }) as Filter<Food>;
  const [food, recipe] = await Promise.all([
    c.foods.findOne({ ownerId: userId, ...foodFilter, ...except }, { projection: { _id: 1 } }),
    c.recipes.findOne({ ownerId: userId, name: item.name, ...except }, { projection: { _id: 1 } }),
  ]);
  return !!food || !!recipe;
}

/** Erro 409 se o nome já está em uso (criar, renomear). */
export async function assertNameFree(db: Db, userId: string, item: NameCandidate, exceptId?: string): Promise<void> {
  if (await nameTaken(db, userId, item, exceptId)) throw new HttpError(409, item.kind === "food" ? DUPLICATE_FOOD_MESSAGE : DUPLICATE_NAME_MESSAGE);
}

/** "Arroz (cópia)", "Arroz (cópia 2)", "Arroz (cópia 3)"...: o primeiro livre, como o Windows faz. */
export async function copyName(db: Db, userId: string, item: NameCandidate, exceptId?: string): Promise<string> {
  const stem = copyStem(item.name);
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? `${stem} (cópia)` : `${stem} (cópia ${n})`;
    if (!(await nameTaken(db, userId, { ...item, name: candidate }, exceptId))) return candidate;
  }
  throw new HttpError(409, DUPLICATE_NAME_MESSAGE);
}

/** Nome livre para itens criados pelo sistema (cópias, importação, receita feita do Diário): ajusta em vez de falhar. */
export async function freeName(db: Db, userId: string, item: NameCandidate): Promise<string> {
  return (await nameTaken(db, userId, item)) ? copyName(db, userId, item) : item.name;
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
  // Conflitos: alimento x alimento = nome + marca; receita x receita e receita x alimento = só o nome.
  const foodKeys = new Set<string>();
  const nameKeys = new Set<string>(); // nomes de alimentos (qualquer marca) e de receitas
  const recipeKeys = new Set<string>();
  let renamed = 0;
  for (const item of items) {
    const fk = `${item.ownerId}\u0000${item.name}\u0000${item.brand ?? ""}`;
    const nk = `${item.ownerId}\u0000${item.name}`;
    const clash = item.kind === "food" ? foodKeys.has(fk) || recipeKeys.has(nk) : recipeKeys.has(nk) || nameKeys.has(nk);
    if (!clash) {
      if (item.kind === "food") foodKeys.add(fk);
      else recipeKeys.add(nk);
      nameKeys.add(nk);
      continue;
    }
    const name = await copyName(db, item.ownerId, { kind: item.kind, name: item.name, brand: item.brand }, item.id);
    if (item.kind === "food") foodKeys.add(`${item.ownerId}\u0000${name}\u0000${item.brand ?? ""}`);
    else recipeKeys.add(`${item.ownerId}\u0000${name}`);
    nameKeys.add(`${item.ownerId}\u0000${name}`);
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
