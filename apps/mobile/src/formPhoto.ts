/** Anexa uma foto local ao formulário. O React Native aceita { uri, name, type } como arquivo; na web vale formPhoto.web.ts. */
export async function appendPhoto(form: FormData, field: string, uri: string): Promise<void> {
  form.append(field, { uri, name: "foto.jpg", type: "image/jpeg" } as unknown as Blob);
}
