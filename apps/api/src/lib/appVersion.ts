import { z } from "zod";
import type { AdminAppVersion, AppVersionConfig } from "@fit-happens/shared";
import type { Db } from "mongodb";
import { collections } from "./mongodb.ts";

const ID = "appVersion";
const build = z.number().int().min(0).max(10_000_000);
export const appVersionInput = z.object({ latestBuild: build, minBuild: build });

/** Configuração atual; sem nada guardado, 0 e 0 (o app não avisa). */
export async function getAppVersionConfig(db: Db): Promise<AppVersionConfig> {
  const doc = await collections(db).appConfig.findOne({ _id: ID });
  return { latestBuild: doc?.latestBuild ?? 0, minBuild: doc?.minBuild ?? 0 };
}

export async function saveAppVersionConfig(db: Db, input: AppVersionConfig): Promise<AppVersionConfig> {
  await collections(db).appConfig.updateOne({ _id: ID }, { $set: input }, { upsert: true });
  return input;
}

/** Configuração e quantas contas há em cada build (último build com que cada conta abriu o app Android). */
export async function adminAppVersion(db: Db): Promise<AdminAppVersion> {
  const rows = await collections(db)
    .users.aggregate<{ _id: number | null; users: number }>([
      { $match: { "androidAccess.source": { $exists: true } } },
      { $group: { _id: { $ifNull: ["$androidAccess.build", null] }, users: { $sum: 1 } } },
    ])
    .toArray();
  const usage = rows.map((r) => ({ build: r._id, users: r.users })).sort((a, b) => (b.build ?? -1) - (a.build ?? -1));
  return { ...(await getAppVersionConfig(db)), usage };
}
