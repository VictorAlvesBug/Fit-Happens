import type { Food, Nutrients } from "@fit-happens/shared";

/**
 * Integração com a API do Open Food Facts (v2).
 * Docs: https://openfoodfacts.github.io/openfoodfacts-server/api/
 * A API pede um User-Agent identificando o app e um contato.
 */
const OFF_BASE = "https://world.openfoodfacts.org/api/v2";

const FIELDS = [
  "code",
  "product_name",
  "product_name_pt",
  "brands",
  "serving_size",
  "serving_quantity",
  "nutriments",
].join(",");

type OffNutriments = Record<string, number | string | undefined>;

interface OffProduct {
  code: string;
  product_name?: string;
  product_name_pt?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: OffNutriments;
}

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** Converte os "nutriments" do OFF (por 100 g) para o nosso formato. */
export function mapOffNutriments(n: OffNutriments): Nutrients | null {
  let kcal = num(n["energy-kcal_100g"]);
  // Alguns produtos só têm kJ.
  if (kcal == null) {
    const kj = num(n["energy_100g"]);
    if (kj != null) kcal = kj / 4.184;
  }
  const carbs = num(n["carbohydrates_100g"]);
  const fat = num(n["fat_100g"]);
  const protein = num(n["proteins_100g"]);
  if (kcal == null || carbs == null || fat == null || protein == null) return null;

  const fiber = num(n["fiber_100g"]);
  const sodiumG = num(n["sodium_100g"]);
  const saltG = num(n["salt_100g"]);

  return {
    kcal: Math.round(kcal * 10) / 10,
    // ATENÇÃO: o OFF segue o padrão europeu (carboidrato SEM fibra). Nossa
    // convenção é carbsTotal COM fibra, então somamos a fibra quando conhecida.
    carbsTotal: carbs + (fiber ?? 0),
    fiber,
    fat,
    protein,
    sugars: num(n["sugars_100g"]),
    saturatedFat: num(n["saturated-fat_100g"]),
    transFat: num(n["trans-fat_100g"]),
    sodiumMg: sodiumG != null ? sodiumG * 1000 : saltG != null ? (saltG / 2.5) * 1000 : null,
  };
}

export type OffFoodDraft = Omit<Food, "_id" | "createdAt" | "updatedAt">;

/** Busca um produto pelo código de barras. Retorna null se não existir ou estiver incompleto. */
export async function fetchOffProduct(barcode: string): Promise<OffFoodDraft | null> {
  const res = await fetch(`${OFF_BASE}/product/${encodeURIComponent(barcode)}?fields=${FIELDS}`, {
    headers: { "User-Agent": process.env.OFF_USER_AGENT ?? "FitHappens/0.1" },
    next: { revalidate: 60 * 60 * 24 },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Food Facts respondeu ${res.status}`);

  const body = (await res.json()) as { status: number; product?: OffProduct };
  if (body.status !== 1 || !body.product) return null;

  const p = body.product;
  const per100g = p.nutriments ? mapOffNutriments(p.nutriments) : null;
  if (!per100g) return null;

  const servingGrams = num(p.serving_quantity);
  return {
    ownerId: null,
    visibility: "system",
    source: "off",
    sourceRef: p.code,
    barcode: p.code,
    name: p.product_name_pt || p.product_name || `Produto ${p.code}`,
    brand: p.brands?.split(",")[0]?.trim() || undefined,
    servings: [
      { name: "100 g", grams: 100 },
      ...(servingGrams ? [{ name: p.serving_size ?? "porção", grams: servingGrams }] : []),
    ],
    per100g,
    verified: false,
  };
}
