/** Zoom da câmera na web: o expo-camera ignora `zoom` no navegador, então a prévia é ampliada por CSS (1× a 3×)
 *  e a foto é recortada no centro na mesma proporção, para sair como se vê na tela. */
export const WEB_ZOOM_MAX = 3;

/** Ampliação da prévia para o valor do controle (0 a 1). */
export const webZoomScale = (zoom: number): number => 1 + zoom * (WEB_ZOOM_MAX - 1);

export async function cropToZoom(photo: { uri: string; width: number; height: number }, zoom: number): Promise<{ uri: string; width: number; height: number }> {
  const scale = webZoomScale(zoom);
  if (scale <= 1.001) return photo;
  const img = new Image();
  img.src = photo.uri;
  await img.decode();
  const w = Math.round(img.naturalWidth / scale);
  const h = Math.round(img.naturalHeight / scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return photo;
  ctx.drawImage(img, Math.round((img.naturalWidth - w) / 2), Math.round((img.naturalHeight - h) / 2), w, h, 0, 0, w, h);
  return { uri: canvas.toDataURL("image/jpeg", 0.9), width: w, height: h };
}
