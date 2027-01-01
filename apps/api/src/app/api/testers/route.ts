import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { getTester, newTester, removeTester, requireTesterInvite, saveTester, testerInviteEnabled } from "@/lib/testers";

export const dynamic = "force-dynamic";

/** GET /api/testers: se o convite está ligado e o convite da própria conta (ou null). Desligado: PUT e DELETE dão 404. */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  if (!testerInviteEnabled()) return Response.json({ enabled: false, tester: null });
  return Response.json({ enabled: true, tester: await getTester(await getDb(), userId) });
});

/** PUT /api/testers { email, whatsapp, consent: true }: entra (ou atualiza) na lista de testadores. */
export const PUT = handle(async (req: Request) => {
  const userId = await requireUser(req);
  requireTesterInvite();
  const input = await readJson(req, newTester);
  return Response.json({ tester: await saveTester(await getDb(), userId, input) });
});

/** DELETE /api/testers: sai da lista e apaga e-mail e WhatsApp. */
export const DELETE = handle(async (req: Request) => {
  const userId = await requireUser(req);
  requireTesterInvite();
  await removeTester(await getDb(), userId);
  return Response.json({ ok: true });
});
