import { getDb } from "@/lib/mongodb";
import { fetchOffProduct } from "@/lib/openfoodfacts";

/**
 * GET /api/foods/barcode/:code
 * 1. Procura o produto no nosso cache (coleção foods).
 * 2. Se não houver, consulta o Open Food Facts e guarda o resultado.
 * 3. Se nem o OFF tiver, responde 404 para o app abrir o cadastro manual.
 *
 * TODO (etapa 1): exigir autenticação e incluir alimentos privados do usuário.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^\d{8,14}$/.test(code)) {
    return Response.json({ error: "Código de barras inválido" }, { status: 400 });
  }

  const foods = (await getDb()).collection("foods");
  const cached = await foods.findOne({ barcode: code });
  if (cached) return Response.json({ food: cached, from: "cache" });

  const draft = await fetchOffProduct(code);
  if (!draft) return Response.json({ error: "Produto não encontrado" }, { status: 404 });

  const now = new Date().toISOString();
  const doc = { ...draft, createdAt: now, updatedAt: now };
  const { insertedId } = await foods.insertOne(doc);
  return Response.json({ food: { _id: insertedId, ...doc }, from: "openfoodfacts" });
}
