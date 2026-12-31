import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { getTester, newTester, removeTester, saveTester } from "@/lib/testers";

export const dynamic = "force-dynamic";

/** GET /api/testers: o convite da própria conta (ou null). */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  return Response.json({ tester: await getTester(await getDb(), userId) });
});

/** PUT /api/testers { email, whatsapp, consent: true }: entra (ou atualiza) na lista de testadores. */
export const PUT = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, newTester);
  return Response.json({ tester: await saveTester(await getDb(), userId, input) });
});

/** DELETE /api/testers: sai da lista e apaga e-mail e WhatsApp. */
export const DELETE = handle(async (req: Request) => {
  const userId = await requireUser(req);
  await removeTester(await getDb(), userId);
  return Response.json({ ok: true });
});
