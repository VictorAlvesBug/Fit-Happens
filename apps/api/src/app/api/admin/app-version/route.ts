import { adminAppVersion, appVersionInput, saveAppVersionConfig } from "@/lib/appVersion";
import { requireAdmin } from "@/lib/admin";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** GET /api/admin/app-version: configuração do aviso de atualização e contas por build (só administração). */
export const GET = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "appVersion.get");
  return Response.json(await adminAppVersion(db));
});

/** PUT /api/admin/app-version { latestBuild, minBuild }: vale na hora para quem abrir o app. */
export const PUT = handle(async (req: Request) => {
  const db = await getDb();
  await requireAdmin(req, db, "appVersion.save");
  const input = await readJson(req, appVersionInput);
  await saveAppVersionConfig(db, input);
  return Response.json(await adminAppVersion(db));
});
