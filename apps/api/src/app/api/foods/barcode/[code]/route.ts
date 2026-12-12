import { requireUser } from "@/lib/auth";
import { handle, HttpError } from "@/lib/http";
import { collections, getDb } from "@/lib/mongodb";
import { fetchOffProduct } from "@/lib/openfoodfacts";

export const dynamic = "force-dynamic";

/**
 * GET /api/foods/barcode/:code (requer login)
 * 1. Procura o código primeiro nos alimentos do próprio usuário (o mais
 *    recente) e, se não houver, no cache do sistema.
 * 2. Se não houver, consulta o Open Food Facts e guarda o resultado (id "off:<código>").
 * 3. Se nem o OFF tiver, responde 404 para o app abrir o cadastro manual.
 */
export const GET = handle(async (req: Request, { params }: { params: Promise<{ code: string }> }) => {
  const userId = await requireUser(req);
  const { code } = await params;
  if (!/^\d{8,14}$/.test(code)) throw new HttpError(400, "Código de barras inválido");

  const foods = collections(await getDb()).foods;
  const mine = await foods.findOne({ barcode: code, ownerId: userId }, { sort: { updatedAt: -1 } });
  if (mine) return Response.json({ food: mine, from: "mine" });
  const cached = await foods.findOne({
    barcode: code,
    $or: [{ ownerId: null }, { visibility: "public", verified: true }],
  });
  if (cached) return Response.json({ food: cached, from: "cache" });

  const draft = await fetchOffProduct(code);
  if (!draft) throw new HttpError(404, "Produto não encontrado");

  const now = new Date().toISOString();
  const food = { _id: `off:${code}`, ...draft, createdAt: now, updatedAt: now };
  // Outro pedido pode ter salvo o mesmo produto ao mesmo tempo: upsert evita a duplicata.
  await foods.updateOne({ _id: food._id }, { $setOnInsert: food }, { upsert: true });
  return Response.json({ food, from: "openfoodfacts" });
});
