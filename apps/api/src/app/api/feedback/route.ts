import { requireUser } from "@/lib/auth";
import { createFeedback } from "@/lib/feedback";
import { HttpError, handle } from "@/lib/http";
import { listMyFeedback } from "@/lib/inbox";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/** GET /api/feedback: o que a pessoa enviou, com o status e a resposta da equipe ({ feedback }). Só os dela. */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  return Response.json({ feedback: await listMyFeedback(await getDb(), userId) });
});

/** A Vercel recusa corpos acima de 4,5 MB: o app reduz as fotos antes de enviar. */
const MAX_BODY_BYTES = 4.4 * 1024 * 1024;

/**
 * POST /api/feedback (multipart/form-data): campos type ("suggestion" | "bug" | "opinion"),
 * text (até 4.000 caracteres), appVersion, device e até 3 arquivos no campo photo (JPEG, PNG
 * ou WebP, até 2 MB cada). Devolve { feedback: { _id } }.
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) throw new HttpError(413, "As fotos estão grandes demais para enviar");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Envie como multipart/form-data");
  }
  const field = (name: string) => {
    const v = form.get(name);
    return typeof v === "string" ? v : "";
  };
  const files = form.getAll("photo");
  const photos: Uint8Array[] = [];
  for (const f of files) {
    if (typeof f === "string") throw new HttpError(400, "Envie as fotos no campo photo");
    photos.push(new Uint8Array(await f.arrayBuffer()));
  }
  const feedback = await createFeedback(await getDb(), userId, { type: field("type"), text: field("text"), appVersion: field("appVersion"), device: field("device") }, photos);
  return Response.json({ feedback }, { status: 201 });
});
