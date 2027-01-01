import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { REPORTS_TO_TAKE_DOWN, type AdminReportedRecipe, type ReportReason } from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";
import { visibleAuthor } from "./publicRecipes.ts";

/**
 * Denuncia uma receita publicada. Uma denúncia por pessoa por receita (repetir não conta de novo).
 * Com 3 pessoas diferentes, a receita sai do ar; só a administração devolve. Conta só o que veio depois
 * da última decisão da administração sobre ela.
 */
export async function reportRecipe(db: Db, reporterId: string, recipeId: string, input: { reason: ReportReason; note?: string }): Promise<{ reported: true; alreadyReported: boolean }> {
  const c = collections(db);
  const recipe = await c.recipes.findOne({ _id: recipeId, publishedAt: { $exists: true }, takenDownAt: { $exists: false } });
  if (!recipe) throw new HttpError(404, "Receita não encontrada");
  await visibleAuthor(db, reporterId, { _id: recipe.ownerId });
  if (recipe.ownerId === reporterId) throw new HttpError(400, "Você não pode denunciar a sua própria receita.");
  const note = input.note?.trim();
  const since = recipe.moderatedAt ?? "";
  const res = await c.recipeReports.updateOne(
    { recipeId, reporterId, at: { $gt: since } },
    { $setOnInsert: { _id: randomUUID(), recipeId, reporterId, reason: input.reason, ...(note ? { note } : {}), at: new Date().toISOString() } },
    { upsert: true },
  );
  const distinct = (await c.recipeReports.distinct("reporterId", { recipeId, at: { $gt: since } })).length;
  if (distinct >= REPORTS_TO_TAKE_DOWN) {
    await c.recipes.updateOne({ _id: recipeId, takenDownAt: { $exists: false } }, { $set: { takenDownAt: new Date().toISOString() } });
  }
  return { reported: true, alreadyReported: res.upsertedCount === 0 };
}

/** Receitas com denúncias desde a última decisão: as que saíram do ar primeiro, depois as em observação. */
export async function listReportedRecipes(db: Db): Promise<AdminReportedRecipe[]> {
  const c = collections(db);
  const recipes = await c.recipes.find({ publishedAt: { $exists: true } }).toArray();
  const ids = recipes.map((r) => r._id);
  if (!ids.length) return [];
  const reports = await c.recipeReports.find({ recipeId: { $in: ids } }).sort({ at: -1 }).toArray();
  const out: AdminReportedRecipe[] = [];
  for (const r of recipes) {
    const mine = reports.filter((x) => x.recipeId === r._id && x.at > (r.moderatedAt ?? ""));
    if (!mine.length) continue;
    const author = await c.users.findOne({ _id: r.ownerId }, { projection: { handle: 1, name: 1, profile: 1 } });
    const reasons: AdminReportedRecipe["reasons"] = {};
    for (const x of mine) reasons[x.reason] = (reasons[x.reason] ?? 0) + 1;
    out.push({
      recipeId: r._id,
      name: r.name,
      author: { handle: author?.handle ?? "", name: author?.profile?.displayName || author?.name || "" },
      reports: mine.length,
      reasons,
      notes: mine.flatMap((x) => (x.note ? [x.note] : [])).slice(0, 5),
      ...(r.takenDownAt ? { takenDownAt: r.takenDownAt } : {}),
    });
  }
  return out.sort((a, b) => Number(!!b.takenDownAt) - Number(!!a.takenDownAt) || b.reports - a.reports);
}

/** Decisão da administração: devolver ao ar, ou tirar de vez do perfil (a pessoa pode publicar de novo). */
export async function decideReport(db: Db, recipeId: string, decision: "restore" | "remove"): Promise<void> {
  const c = collections(db).recipes;
  const now = new Date().toISOString();
  const res = await c.updateOne(
    { _id: recipeId, publishedAt: { $exists: true } },
    decision === "remove" ? { $set: { moderatedAt: now }, $unset: { takenDownAt: "", publishedAt: "" } } : { $set: { moderatedAt: now }, $unset: { takenDownAt: "" } },
  );
  if (res.matchedCount === 0) throw new HttpError(404, "Receita não encontrada");
}
