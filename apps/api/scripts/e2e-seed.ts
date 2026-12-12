/**
 * Só para o teste ponta a ponta do CI: cria um usuário de teste e imprime um
 * token de sessão dele (assinado com o JWT_SECRET do CI).
 *
 *   MONGODB_URI=... JWT_SECRET=... node --import tsx scripts/e2e-seed.ts
 *   JWT_SECRET=... node --import tsx scripts/e2e-seed.ts --token-only   (só o token, sem banco)
 *   MONGODB_URI=... JWT_SECRET=... node --import tsx scripts/e2e-seed.ts --user outro-id   (outro usuário, ex.: para excluir a conta)
 */
import { defaultUserSettings } from "@fit-happens/shared";
import { signSession } from "../src/lib/auth.ts";
import { closeDb, collections, getDb } from "../src/lib/mongodb.ts";

const userArg = process.argv.indexOf("--user");
const USER_ID = userArg > 0 && process.argv[userArg + 1] ? process.argv[userArg + 1]! : "e2e-user";

async function main() {
  if (process.argv.includes("--token-only")) {
    process.stdout.write(await signSession(USER_ID));
    return;
  }
  try {
    const users = collections(await getDb()).users;
    await users.updateOne(
      { _id: USER_ID },
      {
        $setOnInsert: {
          _id: USER_ID,
          googleId: USER_ID === "e2e-user" ? "e2e-google" : `${USER_ID}-google`,
          email: USER_ID === "e2e-user" ? "e2e@example.com" : `${USER_ID}@example.com`,
          name: "Teste E2E",
          // Primeiro acesso já concluído: o teste do onboarding desmarca pela API.
          settings: { ...defaultUserSettings(), onboardingDone: true },
          createdAt: new Date().toISOString(),
        },
      },
      { upsert: true },
    );
    process.stdout.write(await signSession(USER_ID));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

void main();
