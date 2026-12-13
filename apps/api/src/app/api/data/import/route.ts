import { requireUser } from "@/lib/auth";
import { importCsv } from "@/lib/dataImport";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { dataImport } from "@/lib/schemas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/data/import { kind: "foods" | "recipes" | "entries" | "body", csv, dryRun = true, choices? }
 * Com dryRun → { preview }: o que a importação entendeu de cada linha (prontas,
 * com aviso, com erro), os avisos que pedem decisão e o CSV das linhas com erro.
 * Sem dryRun → { preview, result }: grava as linhas sem erro, com as `choices` dadas.
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, dataImport);
  return Response.json(await importCsv(await getDb(), userId, input));
});
