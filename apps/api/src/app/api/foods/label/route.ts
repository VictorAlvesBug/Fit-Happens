import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { billingEnabled, hasPaidPlan } from "@/lib/billing";
import { handle, HttpError, readJson } from "@/lib/http";
import { DAILY_LABEL_LIMIT, MAX_IMAGE_BASE64, readLabel } from "@/lib/labelReader";
import { collections, getDb } from "@/lib/mongodb";
import { getUser } from "@/lib/users";

export const dynamic = "force-dynamic";
/** A leitura pelo modelo de visão leva alguns segundos. */
export const maxDuration = 60;

const body = z.object({ image: z.string().min(1).max(MAX_IMAGE_BASE64 + 100) }).strict();

/**
 * POST /api/foods/label { image: base64 JPEG } (requer login)
 * Lê a tabela nutricional da foto e devolve { label } com os valores da porção da tabela.
 * 402: a leitura por IA é do plano pago (só com a cobrança ligada); 422: a foto não é uma tabela
 * legível; 429: limite de leituras do dia.
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { image } = await readJson(req, body);

  // A leitura por IA custa a cada foto: só o plano pago (toda conta, enquanto a cobrança estiver desligada).
  if (billingEnabled()) {
    const user = await getUser(await getDb(), userId);
    if (!user || !hasPaidPlan(user)) throw new HttpError(402, "A leitura da tabela por IA faz parte do plano pago. Sem o plano, preencha à mão.");
  }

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
