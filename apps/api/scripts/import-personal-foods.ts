/**
 * Importa data/alimentos-pessoais.json como alimentos privados de um usuário.
 * O usuário precisa ter feito login no app pelo menos uma vez.
 *
 *   MONGODB_URI=... npm run db:import-personal -w @fit-happens/api -- voce@gmail.com
 */
import { readFile } from "node:fs/promises";
import { closeDb, collections, getDb } from "../src/lib/mongodb.ts";
import { importPersonalFoods, type PersonalFoodsFile } from "../src/lib/importers/personal.ts";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Informe o e-mail do usuário: npm run db:import-personal -w @fit-happens/api -- voce@gmail.com");
  process.exit(1);
}

const filePath = new URL("../../../data/alimentos-pessoais.json", import.meta.url);

async function main() {
  try {
    const db = await getDb();
    const user = await collections(db).users.findOne({ email });
    if (!user) throw new Error(`Nenhum usuário com o e-mail ${email}. Faça login no app primeiro.`);

    const file = JSON.parse(await readFile(filePath, "utf8")) as PersonalFoodsFile;
    const { inserted, updated } = await importPersonalFoods(db, file, user._id);
    console.log(`${file.alimentos.length} alimentos de ${email} (${inserted} novos, ${updated} atualizados).`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

void main();
