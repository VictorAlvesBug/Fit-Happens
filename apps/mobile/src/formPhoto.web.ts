/** Versão web de formPhoto.ts: o navegador só envia arquivos de verdade (Blob). */
export async function appendPhoto(form: FormData, field: string, uri: string): Promise<void> {
  const blob = await (await fetch(uri)).blob();
  form.append(field, new File([blob], "foto.jpg", { type: blob.type || "image/jpeg" }));
}
