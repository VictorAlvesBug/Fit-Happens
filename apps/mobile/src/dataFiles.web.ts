/** Versão web de dataFiles.ts: baixar CSV pelo navegador e escolher o arquivo com um seletor comum. */

function download(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareCsv(filename: string, csv: string, _dialogTitle?: string): Promise<void> {
  download(filename, csv);
}

/** Na web cada arquivo é baixado (o navegador decide a pasta). */
export async function saveCsvsToFolder(files: { filename: string; csv: string }[]): Promise<boolean> {
  for (const f of files) {
    download(f.filename, f.csv);
    await new Promise((r) => setTimeout(r, 250)); // alguns navegadores bloqueiam downloads em rajada
  }
  return true;
}

export function pickCsv(): Promise<{ filename: string; csv: string } | null> {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement("input"), { type: "file", accept: ".csv,text/csv,text/plain" });
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      file.text().then((csv) => resolve({ filename: file.name, csv }), () => resolve(null));
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

export { getImportDraft, setImportDraft, type ImportDraft } from "./importDraft";
