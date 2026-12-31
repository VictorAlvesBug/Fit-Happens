import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { handle, HttpError, readJson } from "@/lib/http";
import { DAILY_LABEL_LIMIT, labelAllowed, MAX_IMAGE_BASE64, readLabel } from "@/lib/labelReader";
import { collections, getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
/** A leitura pelo modelo de visão leva alguns segundos. */
export const maxDuration = 60;

const body = z.object({ image: z.string().min(1).max(MAX_IMAGE_BASE64 + 100) }).strict();

/**
 * POST /api/foods/label { image: base64 JPEG } (requer login)
 * Lê a tabela nutricional da foto e devolve { label } com os valores da porção da tabela.
 * 403: recurso ainda restrito (gera gasto); 422: a foto não é uma tabela legível; 429: limite de leituras do dia.
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { image } = await readJson(req, body);
  const owner = await collections(await getDb()).users.findOne({ _id: userId }, { projection: { email: 1 } });
  if (!labelAllowed(owner?.email ?? "")) throw new HttpError(403, "A leitura de tabela por foto chega em breve na versão paga. Por enquanto, preencha à mão.");

  const reads = collections(await getDb()).labelReads;
  const _id = `${userId}:${new Date().toISOString().slice(0, 10)}`;
  const usage = await reads.findOneAndUpdate(
    { _id },
    { $inc: { count: 1 }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true, returnDocument: "after" },
  );
  if ((usage?.count ?? 0) > DAILY_LABEL_LIMIT) {
    await reads.updateOne({ _id }, { $inc: { count: -1 } });
    throw new HttpError(429, `Você já leu ${DAILY_LABEL_LIMIT} tabelas hoje. Amanhã libera de novo; por enquanto, preencha à mão.`);
  }

  try {
    return Response.json({ label: await readLabel(image) });
  } catch (error) {
    // Foto ruim conta como leitura (o modelo foi usado); falha nossa ou do serviço, não.
    const charged = error instanceof HttpError && error.status === 422;
    if (!charged) await reads.updateOne({ _id }, { $inc: { count: -1 } });
    throw error;
  }
});
