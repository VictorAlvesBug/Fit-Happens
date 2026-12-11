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
  per100g: Nutrients;
  /** Alimentos publicados por usuários só aparecem para todos após verificação. */
  verified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeIngredient {
  foodId: Id;
  grams: number;
  /** Observação livre, ex.: "picado fino", "pode trocar por ricota". */
  note?: string;
}

/** Grupo de ingredientes, ex.: "Massa" e "Cobertura". */
export interface RecipeGroup {
  name: string;
  ingredients: RecipeIngredient[];
}

export interface Recipe {
  _id: Id;
  ownerId: Id;
  name: string;
  /** Modo de preparo em texto livre. */
  instructions?: string;
  groups: RecipeGroup[];
  /**
   * Peso da receita pronta. Se omitido, usa a soma dos ingredientes crus.
   * Permite lançar "comi 180 g" mesmo quando o cozimento muda o peso.
   */
  cookedWeightG?: number;
  /** Quantas porções a receita rende (opcional). */
  yieldServings?: number;
  /** Nome da porção, ex.: "fatia", "pedaço". */
  servingName?: string;
  createdAt: string;
  updatedAt: string;
}

export type ItemType = "food" | "recipe";

/** Refeição salva: um conjunto de itens lançados juntos com frequência. */
export interface SavedMeal {
  _id: Id;
  ownerId: Id;
  name: string;
  items: { type: ItemType; refId: Id; grams: number }[];
  createdAt: string;
  updatedAt: string;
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

export interface UserSettings {
  carbDisplay: CarbDisplay;
  theme: ThemePreference;
  locale: Locale;
  /**
   * Refeições do diário. Metas por refeição são "todas ou nenhuma": ou toda
   * refeição tem `goals` completo (e a soma fecha a meta do dia), ou nenhuma tem.
   */
  mealSlots: MealSlot[];
  goals: GoalsConfig;
  /** Perfil informado no primeiro acesso (opcional). */
  profile?: BodyProfile;
  /**
   * `false` só para usuários criados depois da entrega 5 que ainda não passaram
   * pelo primeiro acesso. Ausente (usuários antigos) conta como concluído.
   */
  onboardingDone?: boolean;
}

export interface User {
  _id: Id;
  googleId: string;
  email: string;
  name: string;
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
 */
export interface DiaryEntry {
  _id: Id;
  ownerId: Id;
  date: string;
  mealSlotId: Id;
  type: ItemType;
  refId: Id;
  grams: number;
  /** Como o usuário informou a quantidade (para reexibir igual). */
  serving?: { name: string; quantity: number };
  snapshot: { name: string; per100g: Nutrients };
  createdAt: string;
}

export interface BodyLog {
  _id: Id;
  ownerId: Id;
  date: string;
  weightKg?: number;
  measurementsCm?: Partial<Record<"waist" | "hip" | "chest" | "arm" | "thigh" | "neck", number>>;
}
