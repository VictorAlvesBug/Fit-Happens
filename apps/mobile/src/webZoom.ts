/** Zoom da câmera só na web (o expo-camera ignora `zoom` lá). No Android o zoom é o da própria câmera. */
export const WEB_ZOOM_MAX = 3;
export const webZoomScale = (_zoom: number): number => 1;
export async function cropToZoom(photo: { uri: string; width: number; height: number }, _zoom: number): Promise<{ uri: string; width: number; height: number }> {
  return photo;
}
