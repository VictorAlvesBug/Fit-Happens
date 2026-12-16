import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { CsvKind } from "@fit-happens/shared";

/**
 * Arquivos CSV no aparelho: gravar e abrir o compartilhamento do Android,
 * salvar numa pasta escolhida pelo usuário e escolher um arquivo para importar.
 */

/** Grava o CSV no cache do app e abre o compartilhamento (salvar, enviar por e-mail, Drive...). */
export async function shareCsv(filename: string, csv: string, dialogTitle = filename): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error("O compartilhamento não está disponível neste aparelho.");
  const uri = `${FileSystem.cacheDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, csv, { encoding: FileSystem.EncodingType.UTF8 });
  await Sharing.shareAsync(uri, { mimeType: "text/csv", dialogTitle, UTI: "public.comma-separated-values-text" });
}

/**
 * Salva vários CSV numa pasta que o usuário escolhe (Downloads, Drive...).
 * Devolve false se ele cancelar a escolha da pasta.
 */
export async function saveCsvsToFolder(files: { filename: string; csv: string }[]): Promise<boolean> {
  const saf = FileSystem.StorageAccessFramework;
  const permission = await saf.requestDirectoryPermissionsAsync();
  if (!permission.granted) return false;
  for (const f of files) {
    const uri = await saf.createFileAsync(permission.directoryUri, f.filename.replace(/\.csv$/, ""), "text/csv");
    await FileSystem.writeAsStringAsync(uri, f.csv, { encoding: FileSystem.EncodingType.UTF8 });
  }
  return true;
}

/** Abre o seletor de arquivos e lê o CSV escolhido (null se cancelar). */
export async function pickCsv(): Promise<{ filename: string; csv: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["text/csv", "text/comma-separated-values", "text/plain", "application/csv", "application/vnd.ms-excel", "application/octet-stream"],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const csv = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });
  return { filename: asset.name ?? "arquivo.csv", csv };
}

/** Arquivo escolhido para importar, à espera da tela "Conferir importação". */
export interface ImportDraft {
  kind: CsvKind;
  filename: string;
  csv: string;
}

let draft: ImportDraft | null = null;
export const setImportDraft = (d: ImportDraft | null) => {
  draft = d;
};
export const getImportDraft = () => draft;
