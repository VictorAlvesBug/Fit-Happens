import { requireUser } from "@/lib/auth";
import { saveNote } from "@/lib/diary";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { dayNote } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** PUT /api/diary/note { date, text }: grava a nota do dia (texto vazio apaga). */
export const PUT = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { date, text } = await readJson(req, dayNote);
  const note = await saveNote(await getDb(), userId, date, text);
  return Response.json({ note: note?.text ?? "" });
});
