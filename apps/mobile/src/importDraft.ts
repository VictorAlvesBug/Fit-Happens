import type { CsvKind } from "@fit-happens/shared";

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
