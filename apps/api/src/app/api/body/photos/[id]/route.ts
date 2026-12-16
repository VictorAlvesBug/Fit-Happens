import { requireUser } from "@/lib/auth";
import { readPhoto } from "@/lib/body";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/body/photos/:id: a imagem, só para o dono (a API lê do armazenamento
 * privado e repassa; o app nunca recebe a URL do blob). Cada id é uma foto que
 * não muda, então o app pode guardar em cache.
 */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const photo = await readPhoto(await getDb(), userId, id);
  return new Response(photo.body as BodyInit, {
    headers: {
      "content-type": photo.contentType,
      "cache-control": "private, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
});
