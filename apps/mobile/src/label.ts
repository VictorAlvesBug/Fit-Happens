import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

/**
 * Leitura da tabela nutricional (entrega 8): a câmera envia a foto para
 * POST /api/foods/label e guarda aqui o resultado para a tela "Confira os valores lidos".
 */

/** Nutrientes que a leitura devolve (valores da porção da tabela; null = não está na tabela). */
export type LabelNutrient =
  | "kcal" | "carbsTotal" | "fat" | "protein" | "fiber" | "sugars" | "addedSugars" | "saturatedFat" | "transFat"
  | "monounsaturatedFat" | "polyunsaturatedFat" | "cholesterolMg" | "sodiumMg" | "potassiumMg" | "calciumMg" | "ironMg";

export interface LabelReading {
  name: string | null;
  servingAmount: number;
  servingUnit: "g" | "ml";
  servingName: string | null;
  values: Record<LabelNutrient, number | null>;
  uncertain: LabelNutrient[];
}

/** O que a tela de conferência recebe: a leitura (null = preencher à mão) e a foto. */
export interface LabelDraft {
  reading: LabelReading | null;
  photoUri: string | null;
  /** Por que não houve leitura (mensagem para quem vai preencher à mão). */
  error?: string;
}

let draft: LabelDraft | null = null;
export const setLabelDraft = (d: LabelDraft) => {
  draft = d;
};
export const takeLabelDraft = (): LabelDraft => {
  const d = draft ?? { reading: null, photoUri: null };
  draft = null;
  return d;
};

/** Maior lado da foto enviada: legível para a tabela e leve para a rede. */
const MAX_SIDE = 1600;

/** Reduz a foto para ~1600 px e devolve o JPEG em base64. */
export async function preparePhoto(uri: string, width: number, height: number): Promise<{ uri: string; base64: string }> {
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_SIDE) ctx.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  if (!saved.base64) throw new Error("Não foi possível preparar a foto.");
  return { uri: saved.uri, base64: saved.base64 };
}

/** Só no APK do teste ponta a ponta: foto pequena enviada no lugar da câmera (a API de teste usa um leitor falso). */
export const E2E_SAMPLE_JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAgADADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDs4o72/wBS1MDV7u2jt7hYo44UhIA8mN/4o2Ocue9WP7Lvf+hg1L/v3bf/ABqqVrZXFxq2tPDql3aKLxBshWIgn7PDz86Mc/jjirv9l3v/AEMGpf8Afu2/+NUAH9l3v/Qwal/37tv/AI1R/Zd7/wBDBqX/AH7tv/jVH9l3v/Qwal/37tv/AI1R/Zd7/wBDBqX/AH7tv/jVAB/Zd7/0MGpf9+7b/wCNVXljvbDUtMB1e7uY7i4aKSOZIQCPJkf+GNTnKDvVj+y73/oYNS/7923/AMaqldWVxb6torzapd3am8cbJliAB+zzc/IinP445oAu6T/yEdb/AOv1f/SeGtOsSKS9sNS1MjSLu5juLhZY5IXhAI8mNP4pFOcoe1WP7Uvf+hf1L/v5bf8Ax2gDTorM/tS9/wChf1L/AL+W3/x2j+1L3/oX9S/7+W3/AMdoA06zNW/5COif9frf+k81H9qXv/Qv6l/38tv/AI7VeWS9v9S0wnSLu2jt7hpZJJnhIA8mRP4ZGOcuO1AH/9k=";
