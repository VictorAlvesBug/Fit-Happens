import { requireUser } from "@/lib/auth";
import { MAX_PHOTO_BYTES, uploadPhoto } from "@/lib/body";
import { HttpError, handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/**
 * POST /api/body/photos (multipart/form-data, campo "file"): guarda uma foto e
 * devolve { photo: { _id } }, para usar em photos do registro. Só JPEG, PNG ou
 * WebP (conferido pelos bytes), até 4 MB.
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_PHOTO_BYTES + 64 * 1024) throw new HttpError(413, "Foto grande demais (máximo de 4 MB)");
  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    throw new HttpError(400, "Envie a foto como multipart/form-data no campo file");
  }
  if (!file || typeof file === "string") throw new HttpError(400, "Envie a foto no campo file");
  if (file.size > MAX_PHOTO_BYTES) throw new HttpError(413, "Foto grande demais (máximo de 4 MB)");
  const bytes = new Uint8Array(await file.arrayBuffer());
  return Response.json({ photo: await uploadPhoto(await getDb(), userId, bytes) }, { status: 201 });
});
