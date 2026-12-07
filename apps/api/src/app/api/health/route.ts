import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** GET /api/health: confirma que a API está no ar e alcança o MongoDB. */
export async function GET() {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return Response.json({ ok: true, db: "up" });
  } catch (error) {
    return Response.json(
      { ok: false, db: "down", error: error instanceof Error ? error.message : String(error) },
      { status: 503 },
    );
  }
}
