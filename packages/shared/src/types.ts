import type { UserProfile } from "./profile.ts";
/**
 * Tipos de domínio do Fit Happens.
 *
 * Convenções:
 * - Todos os valores nutricionais são guardados por 100 g (`Nutrients`).
 * - `carbsTotal` INCLUI as fibras. Carboidrato líquido = carbsTotal - fiber,
 *   calculado na exibição (ver nutrition.ts), nunca armazenado.
 * - `null` significa "não informado" (diferente de 0).
 * - Datas do diário são strings locais no formato YYYY-MM-DD.
 */

export type Id = string;

/** Nutrientes por 100 g. Massas em gramas, exceto onde o nome indica mg ou µg. */
export interface Nutrients {
  kcal: number;
  carbsTotal: number;
  fiber: number | null;
  fat: number;
  protein: number;
  sugars?: number | null;
  addedSugars?: number | null;
  saturatedFat?: number | null;
  transFat?: number | null;
  monounsaturatedFat?: number | null;
  polyunsaturatedFat?: number | null;
  cholesterolMg?: number | null;
  sodiumMg?: number | null;
  potassiumMg?: number | null;
  calciumMg?: number | null;
  ironMg?: number | null;
  vitaminAMcg?: number | null;
  vitaminCMg?: number | null;
  vitaminDMcg?: number | null;
}

/** Porção nomeada de um alimento ou receita, ex.: "docinho" = 20 g. */
export interface Serving {
  name: string;
  grams: number;
}

export type FoodSource = "taco" | "tbca" | "off" | "user" | "mfp-import";
export type Visibility = "private" | "public" | "system";

/** Categorias de alimento usadas para sugerir a qualidade (ver quality.ts). */
export type FoodCategory =
  | "cereais"
  | "leguminosas"
  | "carnes"
  | "frutos_mar"
  | "ovos"
  | "laticinios"
  | "soja"
  | "nozes"
  | "frutas"
  | "hortalicas"
  | "oleos"
  | "doces"
  | "bebidas"
  | "outros";

/** Qualidade da proteína: completa (todos os aminoácidos essenciais), média ou incompleta. */
export type ProteinQuality = "complete" | "medium" | "incomplete";
/** Velocidade de absorção do carboidrato. */
export type CarbSpeed = "fast" | "moderate" | "slow";
/** Qualidade da gordura (proporção saturada/mono/poli/trans). */
export type FatQuality = "good" | "mixed" | "bad";

/**
 * Qualidade escolhida pelo usuário. Campo ausente = estimado pela categoria e
 * pelos nutrientes (sempre uma estimativa).
 */
/**
 * Qualidade escolhida pelo usuário. Campo ausente = sem escolha (vale a
 * sugestão); null = "Não se aplica", escolhido de propósito.
 */
export interface FoodQuality {
  category?: FoodCategory;
  protein?: ProteinQuality | null;
  carbSpeed?: CarbSpeed | null;
  fat?: FatQuality | null;
}

export interface Food {
  _id: Id;
  /** null para alimentos do sistema (TACO, Open Food Facts em cache). */
  ownerId: Id | null;
  visibility: Visibility;
  source: FoodSource;
  /** Identificador na base de origem (ex.: número do item na TACO). */
  sourceRef?: string;
  barcode?: string;
  name: string;
  brand?: string;
  servings: Serving[];
  /** Porção que vem selecionada ao lançar (nome de uma das `servings`). */
  defaultServing?: string;
  per100g: Nutrients;
  /** Porção em que o usuário digitou a tabela (ex.: 30 g); os valores ficam guardados por 100 g. */
  referenceGrams?: number;
  quality?: FoodQuality;
  /** Alimento de origem, quando criado com "Criar cópia". */
  copiedFrom?: Id;
  /** Veio da importação de planilha (CSV) no app: conta como "Importado" nos filtros, não como "Criado por mim". */
  imported?: true;
  /** Criado ao copiar receita de outra pessoa: só existe como ingrediente, não aparece em Meus Alimentos nem na busca. */
  hidden?: true;
  /** Alimentos publicados por usuários só aparecem para todos após verificação. */
  verified: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ItemType = "food" | "recipe";

/** Ingrediente de receita: um alimento ou outra receita (pronta), em gramas. */
export interface RecipeIngredient {
  type: ItemType;
  refId: Id;
  grams: number;
  /** Como o usuário informou a quantidade (para reexibir igual). */
  serving?: { name: string; quantity: number };
}

export interface Recipe {
  _id: Id;
  ownerId: Id;
  name: string;
  /** Texto livre: ingredientes, modo de preparo, observações. */
  description?: string;
  ingredients: RecipeIngredient[];
  /** Quantas porções a receita rende. */
  servings: number;
  /**
   * Peso da receita INTEIRA pronta. Se omitido, usa a soma dos ingredientes.
   * Os nutrientes por 100 g são a soma dos ingredientes ÷ este peso.
   */
  cookedWeightG?: number;
  /** Receita criada a partir de itens do Diário ("Agrupar como receita"). */
  fromDiary?: boolean;
  /** Receita de origem, quando criada com "Criar cópia". */
  copiedFrom?: Id;
  /** Quando foi publicada no perfil do criador (ISO). Sem o campo, a receita é só do dono. */
  publishedAt?: string;
  /** Saiu do ar por denúncias (3 pessoas diferentes). Só a administração devolve. */
  takenDownAt?: string;
  /** Última decisão da administração; só denúncias feitas depois dela contam. */
  moderatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** Tipo de lançamento: alimento, receita ou adição rápida (só macros, sem item de origem). */
export type EntryType = ItemType | "quick";

/** Macros informados numa adição rápida, em gramas. */
export interface QuickMacros {
  carbs: number;
  fat: number;
  protein: number;
  /** Álcool (7 kcal/g); 0 quando não informado. */
  alcohol: number;
}

/** Ingrediente com nome e nutrientes já resolvidos (respostas da API e snapshots). */
/** De onde vem um alimento (para a linha "origem | marca" das listas); a API preenche, o app escolhe os textos. */
export interface ItemOrigin {
  source?: FoodSource;
  ownerId?: Id | null;
  brand?: string;
}

export interface ResolvedIngredient extends RecipeIngredient {
  name: string;
  /** Só em alimentos: origem e marca (o `name` traz a marca entre parênteses). */
  origin?: ItemOrigin;
  per100g: Nutrients;
  /** Pontuação da proteína (1 completa, 0,5 média, 0 incompleta), para a qualidade da receita. */
  proteinScore?: number | null;
  category?: FoodCategory;
  /** O alimento/receita de origem não existe mais (contribui com zero). */
  missing?: boolean;
}

/** Receita com os valores calculados (o que a API devolve). */
export interface ResolvedRecipe extends Omit<Recipe, "ingredients"> {
  ingredients: ResolvedIngredient[];
  /** Soma dos ingredientes (crus). */
  totalRawG: number;
  /** Peso pronto usado no cálculo (cookedWeightG ou a soma dos ingredientes). */
  totalWeightG: number;
  /** Peso de 1 porção. */
  servingGrams: number;
  /** Nutrientes por 100 g da receita pronta. */
  per100g: Nutrients;
  quality: RecipeQuality;
}

export interface RecipeQuality {
  protein: ProteinQuality | null;
  /** Explicação curta (ex.: "cereal e leguminosa se completam"). */
  proteinNote?: string;
  /** 0 a 1, ponderada pela proteína de cada ingrediente. */
  proteinScore: number | null;
  carbSpeed: CarbSpeed | null;
  fat: FatQuality | null;
}

/** Metas de calorias e macros. */
export interface MacroGoals {
  kcal: number;
  carbs: number;
  fat: number;
  protein: number;
}

/** 0 = domingo ... 6 = sábado (igual a Date#getDay). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Refeição configurável do diário (nome, ordem e meta próprios). */
export interface MealSlot {
  id: Id;
  name: string;
  order: number;
  goals?: Partial<MacroGoals>;
}

export interface GoalsConfig {
  /** Meta padrão de todos os dias. */
  daily: MacroGoals;
  /** Sobrescreve a meta padrão em dias específicos (ex.: dia de treino). */
  byWeekday?: Partial<Record<Weekday, MacroGoals>>;
}

export type CarbDisplay = "total" | "net";
/** Como os macros aparecem nos resumos: o que resta/excedeu da meta, ou o consumido sobre a meta (40 g / 48 g). */
export type MacroView = "remaining" | "portion";
export type ThemePreference = "dark" | "light" | "system";
export type Locale = "pt-BR" | "en";

/** Objetivo escolhido no primeiro acesso. */
export type GoalType = "lose" | "maintain" | "gain";
export type Sex = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "veryActive";

/** Dados do primeiro acesso, usados para sugerir a meta (ver goals.ts). */
export interface BodyProfile {
  goal: GoalType;
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: ActivityLevel;
}

/**
 * Metas que valeram de `from` a `to` (inclusive, AAAA-MM-DD). Guardado quando
 * as metas ou as metas por refeição mudam, para os dias antigos continuarem
 * sendo avaliados pela meta que valia na época.
 */
export interface GoalBlock {
  from: string;
  to: string;
  goals: GoalsConfig;
  /** Meta de cada refeição (id da refeição → meta), se havia meta por refeição. */
  mealGoals?: Record<string, Partial<MacroGoals>>;
  /** Ids das refeições na ordem em que valia no período. Ausente: usa a ordem atual. */
  mealOrder?: string[];
}

export interface UserSettings {
  carbDisplay: CarbDisplay;
  /** Visão dos macros nos resumos do Diário, das refeições e do Progresso. Ausente: "remaining". */
  macroView?: MacroView;
  /** Visão das refeições do Diário (vale para todas juntas); sem valor, segue macroView. */
  mealMacroView?: MacroView;
  /** Visão da média no Progresso; sem valor, segue macroView. */
  progressMacroView?: MacroView;
  theme: ThemePreference;
  locale: Locale;
  /**
   * Refeições do diário. Metas por refeição são "todas ou nenhuma": ou toda
   * refeição tem `goals` completo (e a soma fecha a meta do dia), ou nenhuma tem.
   */
  mealSlots: MealSlot[];
  goals: GoalsConfig;
  /** Metas anteriores, cada uma com o período em que valeu (da mais antiga à mais recente). */
  goalHistory?: GoalBlock[];
  /** Desde que dia as metas atuais valem. Ausente: desde sempre (ou desde o início do histórico). */
  goalsSince?: string;
  /** Perfil informado no primeiro acesso (opcional). */
  profile?: BodyProfile;
  /** Medidas do Corpo criadas pelo usuário (até 12). */
  bodyMetrics?: BodyMetricDef[];
  /** Poses de foto do Corpo criadas pelo usuário, além de Frente, Lado e Costas (até 8 ativas). */
  bodyPoses?: BodyPoseDef[];
  /**
   * `false` só para usuários criados depois da entrega 5 que ainda não passaram
   * pelo primeiro acesso. Ausente (usuários antigos) conta como concluído.
   */
  onboardingDone?: boolean;
  /** Mostra calorias e macros nas linhas do Diário e dos ingredientes de receita. Ausente: mostra. Desligado: só as calorias. */
  showItemMacros?: boolean;
  /** Ids de alimentos e receitas favoritos (estrelinha), para achar de novo com facilidade. */
  favorites?: string[];
  /** Refeições favoritas: itens e quantidades salvos para lançar de novo com um toque (até 100). */
  favoriteMeals?: FavoriteMeal[];
}

/** Item de uma refeição favorita: alimento ou receita com a quantidade salva. */
export interface FavoriteMealItem {
  type: "food" | "recipe";
  refId: Id;
  /** Nome na hora de salvar (para mostrar mesmo se o item for excluído depois). */
  name: string;
  grams: number;
  serving?: { name: string; quantity: number };
  /** Calorias na hora de salvar, só para mostrar na lista. */
  kcal: number;
  /** Macros (g) na hora de salvar, para a linha "kcal · C · G · P". Favoritas antigas não têm. */
  carbs?: number;
  fat?: number;
  protein?: number;
  /** Só receitas lançadas com a composição ajustada: o prato salvo (ingredientes e gramas), para lançar igual. */
  ingredients?: { type: "food" | "recipe"; refId: Id; grams: number }[];
}

/** Refeição favorita: os itens salvos de uma refeição. Lançar cria itens soltos, sem vínculo com ela. */
export interface FavoriteMeal {
  id: string;
  name: string;
  items: FavoriteMealItem[];
  /** Refeições (ids) a que ela se aplica; vazio ou ausente = qualquer refeição. */
  mealIds?: string[];
}

export interface User {
  _id: Id;
  googleId: string;
  email: string;
  name: string;
  /** Foto da conta Google (endereço https do Google), atualizada a cada login; sem ela o app mostra as iniciais. */
  picture?: string;
  /** "Seu nome de usuário" (único, editável); aparece como @nome nos itens. Usuários antigos ganham um no primeiro acesso depois da atualização. */
  handle?: string;
  /** Perfil público (nome, sobre e links). Sem ele o perfil está desligado. */
  profile?: UserProfile;
  /** Criador aprovado pela administração: só ele pode publicar receitas. Quando foi aprovado (ISO). */
  creatorSince?: string;
  /** Quando a pessoa abriu a aba Avisos pela última vez (avisos publicados depois contam como não lidos). */
  noticesReadAt?: string;
  /** Último acesso pelo app Android e de onde veio a instalação (Play Store ou APK). */
  androidAccess?: { source: "play" | "apk"; lastAt: string; /** Build do app na última abertura (ausente em versões sem o aviso de atualização). */ build?: number };
  settings: UserSettings;
  createdAt: string;
}

/** Anotação livre de um dia do diário (ex.: "almocei fora, macros aproximados"). */
export interface DayNote {
  _id: Id;
  ownerId: Id;
  date: string;
  text: string;
  updatedAt: string;
}

/**
 * Lançamento do diário.
 * `snapshot` congela nome e nutrientes no momento do lançamento, para o histórico
 * não mudar se o alimento for editado depois; `refId` permite abrir a origem.
 *
 * Adição rápida (`type: "quick"`): não há origem (`refId` = "quick"); `grams` é
 * sempre 100 e `snapshot.per100g` guarda os totais, assim os cálculos por
 * gramas valem sem caso especial. `quick` guarda o que foi digitado.
 */
export interface DiaryEntry {
  _id: Id;
  ownerId: Id;
  date: string;
  mealSlotId: Id;
  type: EntryType;
  refId: Id;
  grams: number;
  /** Como o usuário informou a quantidade (para reexibir igual). */
  serving?: { name: string; quantity: number };
  snapshot: { name: string; per100g: Nutrients; recipe?: RecipeSnapshot };
  /** Só na adição rápida: macros digitados (inclui o álcool, que não está em Nutrients). */
  quick?: QuickMacros;
  /**
   * Só nas respostas da API, para receitas: "custom" (Personalizado) quando a composição do
   * lançamento difere da receita salva (ajustada ao lançar, ajustada depois, ou a receita mudou
   * depois do lançamento); "deleted" quando a receita foi excluída.
   */
  recipeStatus?: "custom" | "deleted";
  /** Só nas respostas da API: a receita salva mudou desde o lançamento (o lançamento tem os valores da época). */
  recipeChanged?: boolean;
  /** Idem para alimentos do próprio usuário: valores mudaram depois do lançamento, ou o alimento foi excluído. */
  foodStatus?: "outdated" | "deleted";
  /** Só nas respostas da API, para alimentos: origem e marca do alimento lançado. */
  origin?: ItemOrigin;
  /** Posição escolhida dentro da refeição (arrastar para reordenar); sem ela vale a hora do lançamento. */
  sortKey?: number;
  createdAt: string;
  /** Última alteração (quantidade, dia, refeição). Lançamentos antigos não têm. */
  updatedAt?: string;
}

/**
 * Composição congelada de uma receita lançada. `ingredients` está na escala da
 * receita inteira (soma = totalRawG); a parte do prato é grams × entry.grams / totalWeightG.
 * Ajustes "só neste lançamento" mudam só este snapshot (e `customized` fica true).
 */
export interface RecipeSnapshot {
  servings: number;
  totalWeightG: number;
  servingGrams: number;
  ingredients: ResolvedIngredient[];
  customized?: boolean;
  /** Descritivo da receita (acompanha a receita original). */
  description?: string;
  /**
   * Impressão digital dos valores da receita original no momento do lançamento
   * (ingredientes, quantidades, rendimento, peso pronto e nutrientes). Se a
   * receita original mudar, o lançamento fica "desatualizado".
   */
  sourceHash?: string;
  /**
   * Impressão digital só da composição por 100 g (macros e micronutrientes arredondados) da receita
   * original no momento do lançamento. É o que decide "desatualizado": ordem dos ingredientes ou
   * rendimento que não mudam a composição não contam.
   */
  compositionHash?: string;
}

/** Tipo do registro corporal: só a balança, bioimpedância ou densitometria (DEXA). */
export type BodyExam = "weight" | "bioimpedance" | "dexa";

/** Pose da foto de progresso: "front", "side", "back" ou o id de uma pose criada pelo usuário (`BodyPoseDef.id`). */
export type BodyPose = string;

/** Pose de foto criada pelo usuário (ex.: Bíceps). Vale para qualquer registro. */
export interface BodyPoseDef {
  /** Identificador estável; é o `pose` das fotos. Renomear não muda o id. */
  id: string;
  label: string;
  /** Pose excluída que ainda tem fotos: some dos novos registros, mas continua em Comparar e no detalhe. */
  archived?: boolean;
}

/** Foto ligada a um registro. A imagem fica no armazenamento privado e só sai pela API (GET /api/body/photos/:id). */
export interface BodyLogPhoto {
  id: Id;
  pose: BodyPose;
}

/** Valores de composição corporal (todos opcionais; quais aparecem depende do exame). */
export interface BodyComposition {
  /** Gordura corporal (BF), em %. */
  bodyFatPct?: number;
  leanMassKg?: number;
  fatMassKg?: number;
  /** Massa muscular esquelética (bioimpedância). */
  muscleMassKg?: number;
  /** Massa óssea (DEXA). */
  boneMassKg?: number;
  /**
   * Gordura visceral: na bioimpedância é o índice da balança (1 a 59);
   * no DEXA, a massa de tecido adiposo visceral em gramas.
   */
  visceralFat?: number;
  /** Água corporal, em %. */
  waterPct?: number;
}

/** Medida criada pelo usuário (ex.: circunferência do abdômen). Vale para qualquer registro. */
export interface BodyMetricDef {
  /** Identificador estável; é a chave dos valores em `BodyLog.custom`. */
  id: string;
  label: string;
  /** "cm", "kg", "%"... pode ficar vazia. */
  unit: string;
}

/** Registro corporal: um por dia. */
export interface BodyLog extends BodyComposition {
  _id: Id;
  ownerId: Id;
  /** "AAAA-MM-DD". */
  date: string;
  weightKg: number;
  exam: BodyExam;
  photos: BodyLogPhoto[];
  /** Valores das medidas personalizadas, por `BodyMetricDef.id`. */
  custom?: Record<string, number>;
  note?: string;
  createdAt: string;
  updatedAt: string;
}
