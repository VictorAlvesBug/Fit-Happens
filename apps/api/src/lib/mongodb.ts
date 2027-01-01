import { MongoClient, type Db } from "mongodb";
import type { PhotoStorageKind } from "./photoStore.ts";
import type { AppVersionConfig, BodyLog, DayNote, DiaryEntry, Food, Recipe, ReportReason, User } from "@fit-happens/shared";

/**
 * Cliente único reaproveitado entre requisições. Em funções serverless (Vercel)
 * isso evita abrir uma conexão nova a cada chamada e estourar o limite do Atlas M0.
 */
const globalForMongo = globalThis as unknown as { _mongoClient?: Promise<MongoClient> };

function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI não configurada (veja apps/api/.env.example).");
  globalForMongo._mongoClient ??= new MongoClient(uri, { maxPoolSize: 5 }).connect();
  return globalForMongo._mongoClient;
}

export async function getDb(): Promise<Db> {
  return (await getClient()).db(process.env.MONGODB_DB ?? "fit_happens");
}

/** Fecha a conexão (scripts e testes). */
export async function closeDb(): Promise<void> {
  const client = globalForMongo._mongoClient;
  globalForMongo._mongoClient = undefined;
  if (client) await (await client).close();
}

/** Alimento ou receita excluído (`kind` diz qual é o `doc`). */
export interface DeletedItem {
  _id: string;
  ownerId: string;
  kind: "food" | "recipe";
  doc: Food | Recipe;
  deletedAt: Date;
}

/**
 * Foto de um registro corporal (metadados; os bytes ficam no PhotoStore).
 * `logId` null = enviada mas ainda não salva num registro (apagada depois de 1 dia).
 */
export interface BodyPhoto {
  _id: string;
  ownerId: string;
  logId: string | null;
  storage: PhotoStorageKind;
  /** Chave no armazenamento ("body/<dono>/<id>"). */
  key: string;
  contentType: string;
  size: number;
  createdAt: string;
}

/** Feedback enviado pelo usuário (os bytes das fotos ficam no PhotoStore, em "feedback/<dono>/<id>/<n>"). */
export interface Feedback {
  _id: string;
  ownerId: string;
  type: "suggestion" | "bug" | "opinion";
  text: string;
  appVersion: string;
  device: string;
  photos: { key: string; storage: PhotoStorageKind; contentType: string; size: number }[];
  createdAt: string;
  /** Quando a administração abriu a mensagem pela primeira vez. */
  seenAt?: string;
  /** Quando a administração marcou como tratada (ou respondeu). */
  handledAt?: string;
  /** Resposta em particular da equipe; `readAt` = quando a pessoa a abriu. */
  reply?: { text: string; createdAt: string; readAt?: string };
}

/** Pessoa que quer ser testadora do app Android (um registro por conta). */
export interface Tester {
  _id: string;
  /** _id da conta. */
  ownerId: string;
  name: string;
  /** E-mail da conta Google do celular Android (pode ser diferente do e-mail do login). */
  email: string;
  /** Só dígitos, com DDI. */
  whatsapp: string;
  status: "waiting" | "added" | "left";
  consentText: string;
  consentVersion: string;
  createdAt: string;
}

/** Chave de acesso para assistente (só leitura). Guarda só o hash; a chave em si aparece uma única vez, ao ser criada. */
export interface AssistantKey {
  _id: string;
  ownerId: string;
  name: string;
  /** SHA-256 (hex) da chave. */
  hash: string;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  includeBody: boolean;
  /** Chaves antigas não têm o campo: valem como só leitura. */
  allowWrite?: boolean;
}

/** Aviso da equipe para todos os usuários. Rascunho só a administração vê; publicado todos veem. */
export interface Notice {
  _id: string;
  title: string;
  text: string;
  status: "draft" | "published";
  createdAt: string;
  publishedAt?: string;
}

/** Contador de leituras de tabela de um usuário num dia (_id "<usuário>:<AAAA-MM-DD>"). */
export interface LabelReads {
  _id: string;
  count: number;
  createdAt: Date;
}

export interface AchievementDoc {
  _id: string;
  ownerId: string;
  key: string;
  earnedAt: string;
  seen: boolean;
}

export interface RecipeReport {
  _id: string;
  recipeId: string;
  reporterId: string;
  reason: ReportReason;
  note?: string;
  at: string;
}

/** Coleções tipadas. Todos os _id são strings (UUID ou ids determinísticos como "taco:1"). */
export function collections(db: Db) {
  return {
    users: db.collection<User>("users"),
    foods: db.collection<Food>("foods"),
    recipes: db.collection<Recipe>("recipes"),
    /** Denúncias de receitas publicadas: uma por pessoa por receita. */
    recipeReports: db.collection<RecipeReport>("recipeReports"),
    diaryEntries: db.collection<DiaryEntry>("diaryEntries"),
    /** Lançamentos excluídos, guardados por 7 dias para o "Desfazer". */
    deletedEntries: db.collection<DiaryEntry & { deletedAt: Date }>("deletedEntries"),
    /** Alimentos e receitas excluídos, guardados por 7 dias para o "Desfazer". */
    deletedItems: db.collection<DeletedItem>("deletedItems"),
    dayNotes: db.collection<DayNote>("dayNotes"),
    bodyLogs: db.collection<BodyLog>("bodyLogs"),
    /** Registros corporais excluídos, guardados por pouco tempo para o "Desfazer" (depois as fotos são apagadas). */
    deletedBodyLogs: db.collection<BodyLog & { deletedAt: Date }>("deletedBodyLogs"),
    bodyPhotos: db.collection<BodyPhoto>("bodyPhotos"),
    feedback: db.collection<Feedback>("feedback"),
    notices: db.collection<Notice>("notices"),
    /** Leituras de tabela nutricional por usuário e dia (limite de uso; apagadas após 2 dias). */
    labelReads: db.collection<LabelReads>("labelReads"),
    assistantKeys: db.collection<AssistantKey>("assistantKeys"),
    testers: db.collection<Tester>("testers"),
    /** Configuração do aviso de atualização do app (um só documento, _id "appVersion"). */
    appConfig: db.collection<AppVersionConfig & { _id: string }>("appConfig"),
    /** Conquistas ganhas (nunca se perdem, mesmo se a sequência quebrar). _id = "userId:chave". */
    achievements: db.collection<AchievementDoc>("achievements"),
  };
}

/** Índices da v1. Idempotente: rode a cada deploy/ambiente (npm run db:setup). */
export async function ensureIndexes(db: Db): Promise<void> {
  const c = collections(db);
  await Promise.all([
    c.users.createIndex({ googleId: 1 }, { unique: true }),
    // Nome de usuário único pelo texto exato; usuários sem nome (ainda não atualizados) ficam de fora do índice.
    c.users.createIndex({ handle: 1 }, { unique: true, partialFilterExpression: { handle: { $type: "string" } } }),
    // Código de barras é único entre os alimentos do sistema (cache do OFF); um usuário
    // pode ter o próprio cadastro do mesmo produto.
    c.foods.createIndex(
      { barcode: 1 },
      { name: "barcode_system_unique", unique: true, partialFilterExpression: { visibility: "system", barcode: { $exists: true } } },
    ),
    c.foods.createIndex({ barcode: 1, ownerId: 1 }, { sparse: true }),
    c.foods.createIndex({ ownerId: 1, name: 1 }),
    c.foods.createIndex({ name: "text", brand: "text" }, { default_language: "portuguese" }),
    c.recipes.createIndex({ ownerId: 1, name: 1 }),
    // Para achar as receitas que usam um alimento/receita antes de excluí-lo.
    c.recipes.createIndex({ ownerId: 1, "ingredients.refId": 1 }),
    c.deletedItems.createIndex({ deletedAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 }),
    c.diaryEntries.createIndex({ ownerId: 1, date: 1 }),
    c.diaryEntries.createIndex({ ownerId: 1, createdAt: -1 }),
    c.deletedEntries.createIndex({ deletedAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 }),
    c.deletedEntries.createIndex({ ownerId: 1 }),
    c.dayNotes.createIndex({ ownerId: 1, date: 1 }, { unique: true }),
    c.bodyLogs.createIndex({ ownerId: 1, date: 1 }, { unique: true }),
    c.deletedBodyLogs.createIndex({ ownerId: 1, deletedAt: 1 }),
    c.bodyPhotos.createIndex({ ownerId: 1, logId: 1 }),
    c.feedback.createIndex({ ownerId: 1, createdAt: -1 }),
    c.notices.createIndex({ status: 1, publishedAt: -1 }),
    c.labelReads.createIndex({ createdAt: 1 }, { expireAfterSeconds: 2 * 24 * 3600 }),
    c.assistantKeys.createIndex({ hash: 1 }, { unique: true }),
    c.assistantKeys.createIndex({ ownerId: 1, createdAt: -1 }),
    c.testers.createIndex({ ownerId: 1 }, { unique: true }),
    c.achievements.createIndex({ ownerId: 1, earnedAt: 1 }),
  ]);
}
