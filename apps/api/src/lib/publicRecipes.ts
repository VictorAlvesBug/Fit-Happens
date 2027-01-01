import type { Db } from "mongodb";
import type { PublicRecipeSummary, ResolvedRecipe } from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";
import { getRecipe } from "./recipes.ts";

const NOT_AVAILABLE = "Este perfil não está disponível.";
export const PUBLIC_RECIPES_PAGE = 50;

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

function summary(r: ResolvedRecipe): PublicRecipeSummary {
  const f = r.servingGrams / 100;
  return {
    _id: r._id,
    name: r.name,
    servings: r.servings,
    servingGrams: round(r.servingGrams, 0),
    perServing: { kcal: round(r.per100g.kcal * f, 0), carbs: round(r.per100g.carbsTotal * f), fat: round(r.per100g.fat * f), protein: round(r.per100g.protein * f) },
    publishedAt: r.publishedAt!,
  };
}

/** Autor visível para quem está logado: perfil ligado (o próprio dono sempre vê). */
export async function visibleAuthor(db: Db, viewerId: string, filter: { handle: string } | { _id: string }) {
  const author = await collections(db).users.findOne(filter);
  if (!author || (!author.profile?.public && author._id !== viewerId)) throw new HttpError(404, NOT_AVAILABLE);
  return author;
}

/** Receitas publicadas de uma pessoa, da mais nova para a mais antiga, 50 por página (`offset` para carregar mais). */
export async function listPublicRecipes(db: Db, viewerId: string, handle: string, offset = 0): Promise<{ recipes: PublicRecipeSummary[]; total: number; hasMore: boolean }> {
  const author = await visibleAuthor(db, viewerId, { handle });
  const c = collections(db);
  const filter = { ownerId: author._id, publishedAt: { $exists: true }, takenDownAt: { $exists: false } };
  const [total, page] = await Promise.all([
    c.recipes.countDocuments(filter),
    c.recipes.find(filter).sort({ publishedAt: -1, _id: 1 }).skip(Math.max(0, offset)).limit(PUBLIC_RECIPES_PAGE).toArray(),
  ]);
  const recipes: PublicRecipeSummary[] = [];
  for (const r of page) recipes.push(summary(await getRecipe(db, author._id, r._id)));
  return { recipes, total, hasMore: offset + page.length < total };
}

/**
 * Uma receita publicada, só leitura, com os ingredientes já calculados a partir dos alimentos do autor.
 * Nada que identifique itens privados do autor sai daqui (sem ids de alimentos, sem dono).
 */
export async function getPublicRecipe(db: Db, viewerId: string, id: string) {
  const raw = await collections(db).recipes.findOne({ _id: id, publishedAt: { $exists: true }, takenDownAt: { $exists: false } });
  if (!raw) throw new HttpError(404, "Receita não encontrada");
  const author = await visibleAuthor(db, viewerId, { _id: raw.ownerId });
  const r = await getRecipe(db, author._id, id);
  const { ownerId: _o, copiedFrom: _c, fromDiary: _f, ...rest } = r;
  return {
    recipe: {
      ...rest,
      ingredients: r.ingredients.map(({ refId: _r, origin: _g, ...i }) => i),
    },
    author: { handle: author.handle!, name: author.profile?.displayName || author.name, ...(author.picture ? { picture: author.picture } : {}) },
    mine: author._id === viewerId,
  };
}
