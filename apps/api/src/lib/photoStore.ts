import { Binary, type Db } from "mongodb";
import { del, get, put } from "@vercel/blob";

/**
 * Armazenamento das fotos (bytes). Em produção, Vercel Blob com acesso
 * privado: o blob não tem URL pública e só a API, com o token do servidor,
 * consegue ler. Sem BLOB_READ_WRITE_TOKEN (CI, teste ponta a ponta, testes de
 * integração, desenvolvimento), os bytes ficam numa coleção do MongoDB
 * (`photoFiles`), atrás da mesma interface. O app nunca recebe a URL do blob:
 * as imagens passam pela API (GET /api/body/photos/:id), que confere o dono.
 */

export type PhotoStorageKind = "blob" | "mongo";

export interface StoredPhoto {
  body: ReadableStream<Uint8Array> | Uint8Array;
  contentType: string;
}

export interface PhotoStore {
  kind: PhotoStorageKind;
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<StoredPhoto | null>;
  delete(keys: string[]): Promise<void>;
}

interface PhotoFile {
  _id: string;
  data: Binary;
  contentType: string;
  createdAt: string;
}

export const photoFiles = (db: Db) => db.collection<PhotoFile>("photoFiles");

function mongoStore(db: Db): PhotoStore {
  return {
    kind: "mongo",
    async put(key, bytes, contentType) {
      await photoFiles(db).insertOne({ _id: key, data: new Binary(bytes), contentType, createdAt: new Date().toISOString() });
    },
    async get(key) {
      const doc = await photoFiles(db).findOne({ _id: key });
      return doc ? { body: doc.data.buffer.subarray(0, doc.data.position), contentType: doc.contentType } : null;
    },
    async delete(keys) {
      if (keys.length) await photoFiles(db).deleteMany({ _id: { $in: keys } });
    },
  };
}

function blobStore(token: string): PhotoStore {
  return {
    kind: "blob",
    async put(key, bytes, contentType) {
      await put(key, Buffer.from(bytes), { access: "private", contentType, addRandomSuffix: false, token });
    },
    async get(key) {
      const res = await get(key, { access: "private", token });
      if (!res || res.statusCode !== 200) return null;
      return { body: res.stream, contentType: res.blob.contentType };
    },
    async delete(keys) {
      if (keys.length) await del(keys, { token });
    },
  };
}

/** Armazenamento para gravar fotos novas. */
export function photoStore(db: Db): PhotoStore {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  return token ? blobStore(token) : mongoStore(db);
}

/** Armazenamento onde uma foto já gravada está (cada foto guarda o seu). */
export function photoStoreFor(db: Db, kind: PhotoStorageKind): PhotoStore {
  if (kind === "mongo") return mongoStore(db);
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) throw new Error("BLOB_READ_WRITE_TOKEN não configurado: a foto está no Vercel Blob.");
  return blobStore(token);
}

/** Tipo da imagem pelos primeiros bytes (não confia no que o cliente diz). */
export function sniffImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  const b = bytes;
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    return "image/png";
  }
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}
