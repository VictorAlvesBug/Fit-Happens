import { requireUser } from "@/lib/auth";
import { revokeAssistantKey } from "@/lib/assistantKeys";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** DELETE /api/assistant-keys/:id: revoga a chave (vale na hora). */
export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  await revokeAssistantKey(await getDb(), userId, (await params).id);
  return new Response(null, { status: 204 });
});
