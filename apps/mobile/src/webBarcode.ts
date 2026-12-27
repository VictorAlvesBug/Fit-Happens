/**
 * Leitura de código de barras na web: o `onBarcodeScanned` do expo-camera não é confiável nos navegadores,
 * então a tela tira fotos em sequência e esta função procura o código com a API BarcodeDetector
 * (Chrome, Edge e Android). Onde ela não existe, sobra digitar o código.
 */
type Detector = { detect: (img: ImageBitmapSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (o: { formats: string[] }) => Detector;

export const barcodeDetectorAvailable = (): boolean =>
  typeof globalThis !== "undefined" && "BarcodeDetector" in globalThis;

let detector: Detector | null = null;

/** Código lido na imagem (uri de foto da câmera), ou null. */
export async function detectBarcode(uri: string): Promise<string | null> {
  if (!barcodeDetectorAvailable()) return null;
  detector ??= new (globalThis as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector({
    formats: ["ean_13", "ean_8", "upc_a", "upc_e"],
  });
  const blob = await (await fetch(uri)).blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const found = await detector.detect(bitmap);
    return found[0]?.rawValue ?? null;
  } finally {
    bitmap.close();
  }
}
