import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { appAccessReport, recordAndroidAccess } from "@/lib/testers";

export const dynamic = "force-dynamic";

/** PUT /api/me/app-access { source: "play" | "apk" }: o app Android avisa que a conta abriu o app (e de onde veio a instalação). */
export const PUT = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { source, build } = await readJson(req, appAccessReport);
  await recordAndroidAccess(await getDb(), userId, source, build);
  return Response.json({ ok: true });
});
