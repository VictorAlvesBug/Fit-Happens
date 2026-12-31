import { requireUser } from "@/lib/auth";
import { parseChangeHints, resolveTextChange } from "@/lib/conflict";
import { getNote, saveNote } from "@/lib/diary";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { dayNote } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * PUT /api/diary/note { date, text }: grava a nota do dia (texto vazio apaga).
 * Com `X-Changed-At` e `X-Base` (texto que o aparelho tinha antes), confere se outro aparelho
 * mudou a nota no meio tempo: vale a mais recente e a resposta traz `conflict` { winner, theirsAt, theirs }.
 */
export const PUT = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { date, text } = await readJson(req, dayNote);
  const db = await getDb();
  const hints = parseChangeHints(req);
  if (hints && "text" in hints.base) {
    const current = await getNote(db, userId, date);
    const r = resolveTextChange(text.trim(), hints, current?.text ?? "", current?.updatedAt);
    if (r.conflicts.length) {
      const conflict = { winner: r.winner, theirsAt: current?.updatedAt ?? null, theirs: current?.text ?? "" };
      if (r.winner === "theirs") return Response.json({ note: current?.text ?? "", conflict });
      const note = await saveNote(db, userId, date, text);
      return Response.json({ note: note?.text ?? "", conflict });
    }
  }
  const note = await saveNote(db, userId, date, text);
  return Response.json({ note: note?.text ?? "" });
});
