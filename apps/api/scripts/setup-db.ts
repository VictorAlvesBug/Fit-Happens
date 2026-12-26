/**
 * Prepara o banco: cria os índices e importa/atualiza a TACO.
 * Idempotente: pode rodar quantas vezes quiser.
 *
 *   MONGODB_URI=... npm run db:setup -w @fit-happens/api
 */
import { readFile } from "node:fs/promises";
import { closeDb, ensureIndexes, getDb } from "../src/lib/mongodb.ts";
import { dedupeNames } from "../src/lib/names.ts";
import { importTaco, type TacoFile } from "../src/lib/importers/taco.ts";

const tacoPath = new URL("../../../data/taco.json", import.meta.url);

async function main() {
  try {
    const db = await getDb();
    await ensureIndexes(db);
    console.log("Índices criados.");
    const renamed = await dedupeNames(db);
    if (renamed) console.log(`Nomes repetidos: ${renamed} item(ns) renomeado(s) com (cópia N).`);

    const taco = JSON.parse(await readFile(tacoPath, "utf8")) as TacoFile;
    const { inserted, updated } = await importTaco(db, taco);
    console.log(`TACO: ${taco.alimentos.length} alimentos (${inserted} novos, ${updated} atualizados).`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

void main();
