import type { Db } from "mongodb";
import { deleteAllBodyData } from "./body.ts";
import { deleteAllFeedback } from "./feedback.ts";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";

/** Texto que o usuário digita para confirmar a exclusão da conta. */
export const DELETE_CONFIRMATION = "EXCLUIR";

/**
 * Exclui a conta: todos os dados do usuário e o próprio usuário.
 *
 * Apaga, de toda coleção do banco, os documentos com `ownerId` do usuário:
 * lançamentos (e os guardados para o "Desfazer"), notas do dia, alimentos
 * próprios, receitas, itens excluídos guardados, registros corporais e qualquer
 * coleção nova com `ownerId`, sem precisar mudar aqui.
 */
export async function deleteAccount(db: Db, userId: string): Promise<{ deleted: Record<string, number> }> {
  const c = collections(db);
  if (!(await c.users.findOne({ _id: userId }, { projection: { _id: 1 } }))) throw new HttpError(404, "Conta não encontrada");

  // Fotos do Corpo primeiro: os arquivos ficam fora dos documentos (Vercel Blob)
  // e só são achados pelos registros de foto, que somem logo abaixo.
  await deleteAllBodyData(db, userId);
  await deleteAllFeedback(db, userId);

  const deleted: Record<string, number> = {};
  const names = (await db.listCollections({ type: "collection" }, { nameOnly: true }).toArray())
    .map((info) => info.name)
    .filter((name) => name !== "users" && !name.startsWith("system."));
  for (const name of names) {
    const { deletedCount } = await db.collection<{ ownerId?: string }>(name).deleteMany({ ownerId: userId });
    if (deletedCount) deleted[name] = deletedCount;
  }
  await c.users.deleteOne({ _id: userId });
  return { deleted };
}
