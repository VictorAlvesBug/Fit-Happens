import { getAppVersionConfig } from "@/lib/appVersion";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** GET /api/app-version: build mais recente e build mínimo do app Android (sem dados pessoais, sem login). */
export const GET = handle(async () => Response.json(await getAppVersionConfig(await getDb())));
