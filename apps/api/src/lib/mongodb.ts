import { MongoClient, type Db } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB ?? "fit_happens";

/**
 * Cliente único reaproveitado entre requisições. Em funções serverless (Vercel)
 * isso evita abrir uma conexão nova a cada chamada e estourar o limite do Atlas M0.
 */
const globalForMongo = globalThis as unknown as { _mongoClient?: Promise<MongoClient> };

function getClient(): Promise<MongoClient> {
  if (!uri) throw new Error("MONGODB_URI não configurada (veja apps/api/.env.example).");
  globalForMongo._mongoClient ??= new MongoClient(uri, { maxPoolSize: 5 }).connect();
  return globalForMongo._mongoClient;
}

export async function getDb(): Promise<Db> {
  return (await getClient()).db(dbName);
}

/** Índices da v1. Rode uma vez por ambiente (ver scripts/README). */
export async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("users").createIndex({ googleId: 1 }, { unique: true }),
    db.collection("foods").createIndex({ barcode: 1 }, { unique: true, sparse: true }),
    db.collection("foods").createIndex({ ownerId: 1, name: 1 }),
    db.collection("foods").createIndex({ name: "text", brand: "text" }, { default_language: "portuguese" }),
    db.collection("recipes").createIndex({ ownerId: 1, name: 1 }),
    db.collection("savedMeals").createIndex({ ownerId: 1, name: 1 }),
    db.collection("diaryEntries").createIndex({ ownerId: 1, date: 1 }),
    db.collection("bodyLogs").createIndex({ ownerId: 1, date: 1 }, { unique: true }),
  ]);
}
