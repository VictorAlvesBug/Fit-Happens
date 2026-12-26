/**
 * Desfaz os "(cópia N)" que o db:setup colocou em alimentos que, pela regra nova
 * (nome + marca), não eram repetidos. Só mexe em alimentos renomeados na janela
 * da execução do db:setup (updatedAt entre WINDOW_FROM e WINDOW_TO) cujo nome
 * original (sem o sufixo) está livre para o mesmo dono e a mesma marca.
 * Receitas ficam como estão: para elas a regra (só o nome) não mudou.
 *
 *   MONGODB_URI=... WINDOW_FROM=... WINDOW_TO=... npm run db:restore-names -w @fit-happens/api          (só mostra)
 *   MONGODB_URI=... ... APPLY=1 npm run db:restore-names -w @fit-happens/api                            (aplica)
 */
import { closeDb, collections, getDb } from "../src/lib/mongodb.ts";
import { nameTaken } from "../src/lib/names.ts";

const FROM = process.env.WINDOW_FROM ?? "2026-12-26T12:14:00Z";
const TO = process.env.WINDOW_TO ?? "2026-12-26T12:18:00Z";
const apply = process.env.APPLY === "1";

async function main() {
  try {
    const db = await getDb();
    const c = collections(db);
    const foods = await c.foods
      .find({ ownerId: { $ne: null }, source: "user", updatedAt: { $gte: FROM, $lte: TO } })
      .sort({ createdAt: 1 })
      .toArray();
    let restored = 0;
    let kept = 0;
    for (const f of foods) {
      const m = /^(.*) \(cópia(?: \d+)?\)$/.exec(f.name);
      if (!m) continue;
      const stem = m[1]!;
      const brand = f.brand?.trim() ?? "";
      const label = `"${f.name}"${brand ? ` (marca: ${brand})` : " (sem marca)"}`;
      if (await nameTaken(db, f.ownerId as string, { kind: "food", name: stem, brand }, f._id)) {
        console.log(`MANTÉM    ${label}: já existe "${stem}" com a mesma marca (ou uma receita com esse nome).`);
        kept++;
        continue;
      }
      console.log(`${apply ? "RESTAURA " : "RESTAURARIA"} ${label} -> "${stem}"`);
      if (apply) {
        await c.foods.updateOne({ _id: f._id }, { $set: { name: stem, updatedAt: new Date().toISOString() } });
        await c.diaryEntries.updateMany({ ownerId: f.ownerId as string, type: "food", refId: f._id }, { $set: { "snapshot.name": brand ? `${stem} (${brand})` : stem } });
      }
      restored++;
    }
    console.log(`${apply ? "Restaurados" : "Seriam restaurados"}: ${restored}. Mantidos: ${kept}. Alimentos na janela ${FROM} a ${TO}: ${foods.length}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

void main();
