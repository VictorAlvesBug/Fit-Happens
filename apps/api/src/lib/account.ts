import type { Db } from "mongodb";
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
 * coleção nova com `ownerId` (ex.: as fotos da entrega 7), sem precisar mudar aqui.
 */
export async function deleteAccount(db: Db, userId: string): Promise<{ deleted: Record<string, number> }> {
  const c = collections(db);
  if (!(await c.users.findOne({ _id: userId }, { projection: { _id: 1 } }))) throw new HttpError(404, "Conta não encontrada");

  // FOTOS (entrega 7): os arquivos guardados fora do MongoDB (ex.: Vercel Blob)
  // precisam ser apagados AQUI, antes de remover os documentos que guardam os
  // endereços deles; depois disso não há mais como achá-los.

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
