import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { router, useLocalSearchParams } from "expo-router";
import { deliverScannedFood } from "@/items";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import type { Food } from "@fit-happens/shared";
import { ApiError } from "@/api";
import { useAuth } from "@/auth";
import { PlanInvite } from "@/components/PlanInvite";
import { isPaid } from "@/plan";
import { E2E_TOKEN } from "@/config";
import { errorMessage } from "@/diaryActions";
import { rememberFoods } from "@/foodCache";
import { E2E_SAMPLE_JPEG, preparePhoto, setLabelDraft, type LabelReading } from "@/label";
import { usePalette } from "@/theme";
import { barcodeDetectorAvailable, detectBarcode } from "@/webBarcode";
import { Button, Icon, Sheet } from "@/ui";

/** Cores fixas da câmera (fundo escuro nos dois temas, como no wireframe). */
const DARK = { bg: "#3F3F46", text: "#F4F4F5", muted: "#A1A1AA", link: "#BFDBFE", track: "#27272A" };

const validCode = (code: string) => /^\d{8,14}$/.test(code);

type Mode = "barcode" | "label";

/**
 * Câmera em dois modos:
 * - Código de barras: achou o produto, abre a Quantidade; não achou, oferece
 *   fotografar a tabela ou digitar os valores (o código fica ligado ao alimento).
 *   Também dá para digitar o código.
 * - Tabela nutricional: fotografa (ou escolhe da galeria), envia para leitura e
 *   abre "Confira os valores lidos" já preenchida.
 */
export default function ScanScreen() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  // Moldura alta da tabela, sem empurrar os botões para fora da tela (fora dela não recebem toque).
  const tallHeight = Math.max(160, Math.min(340, windowHeight - insets.top - insets.bottom - 400));
  const { call, user } = useAuth();
  const paid = isPaid(user);
  const [invite, setInvite] = useState(false);
  const params = useLocalSearchParams<{ date: string; meal: string; mode?: string; barcode?: string; pick?: string }>();
  const { date, meal, pick } = params;
  const [mode, setMode] = useState<Mode>(params.mode === "label" && paid ? "label" : "barcode");
  /** Código não encontrado que vai ficar ligado ao alimento criado pela tabela. */
  const [linkBarcode, setLinkBarcode] = useState<string | null>(params.barcode && validCode(params.barcode) ? params.barcode : null);
  const [reading, setReading] = useState(false);
  const [labelError, setLabelError] = useState<string | null>(null);
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  // A câmera repete a mesma leitura várias vezes por segundo: trava até terminar a consulta.
  const locked = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  const lookup = async (code: string) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    setNotFound(null);
    try {
      const { food } = await call<{ food: Food }>(`/api/foods/barcode/${code}`);
      rememberFoods([food]);
      if (pick === "1" && deliverScannedFood(food)) router.back();
      else router.replace({ pathname: "/quantity", params: { foodId: food._id, date, meal } });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) setNotFound(code);
      else setError(errorMessage(e));
      locked.current = false;
    } finally {
      setBusy(false);
    }
  };

  const onScanned = ({ data }: BarcodeScanningResult) => {
    const code = data.trim();
    if (!validCode(code) || code === notFound) return;
    void lookup(code);
  };

  // Web: o expo-camera não lê código de barras de forma confiável no navegador; tira fotos em sequência e
  // procura o código com a API BarcodeDetector. Sem ela (ex.: Firefox, Safari), vale digitar o código.
  const webScan = Platform.OS === "web" && !!permission?.granted && !cameraError && mode === "barcode" && !busy && !notFound;
  useEffect(() => {
    if (!webScan || !barcodeDetectorAvailable()) return;
    let stop = false;
    const tick = async () => {
      while (!stop) {
        try {
          const shot = await camera.current?.takePictureAsync({ quality: 0.5, skipProcessing: true });
          const code = shot ? await detectBarcode(shot.uri) : null;
          if (code && !stop) onScanned({ data: code } as BarcodeScanningResult);
        } catch {
          // câmera ainda abrindo: tenta de novo
        }
        await new Promise((r) => setTimeout(r, 600));
      }
    };
    void tick();
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webScan]);

  /** Abre a conferência (com a leitura, ou vazia para preencher à mão). */
  const openLabel = (label: LabelReading | null, photoUri: string | null, why?: string) => {
    setLabelDraft({ reading: label, photoUri, error: why });
    router.replace({ pathname: "/label", params: { date, meal, ...(linkBarcode ? { barcode: linkBarcode } : {}) } });
  };

  /** Reduz a foto, envia para a leitura e abre a conferência. */
  const readPhoto = async (photo: () => Promise<{ uri: string | null; base64: string } | null>) => {
    if (reading) return;
    setReading(true);
    setLabelError(null);
    let uri: string | null = null;
    try {
      const prepared = await photo();
      if (!prepared) return;
      uri = prepared.uri;
      const { label } = await call<{ label: LabelReading }>("/api/foods/label", { body: { image: prepared.base64 } });
      openLabel(label, uri);
    } catch (e) {
      setLabelError(errorMessage(e));
    } finally {
      setReading(false);
    }
  };

  const takePicture = () =>
    readPhoto(async () => {
      const shot = await camera.current?.takePictureAsync({ quality: 0.9 });
      if (!shot) throw new Error("Não foi possível fotografar. Tente de novo.");
      return preparePhoto(shot.uri, shot.width, shot.height);
    });

  const pickFromGallery = () =>
    readPhoto(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
      const asset = result.canceled ? null : result.assets[0];
      return asset ? preparePhoto(asset.uri, asset.width, asset.height) : null;
    });

  const switchMode = (next: Mode) => {
    // A leitura da tabela por IA é do plano pago: sem ele, tocar na aba abre o convite.
    if (next === "label" && !paid) {
      setInvite(true);
      return;
    }
    setMode(next);
    setLabelError(null);
    setError(null);
  };

  const isLabel = mode === "label";
  const denied = permission != null && !permission.granted && !permission.canAskAgain;
  const showCamera = permission?.granted && !cameraError;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: DARK.bg }}>
      <PlanInvite feature="label" visible={invite} onClose={() => setInvite(false)} />
      <View style={s.top}>
        <Pressable onPress={() => router.back()} style={s.round} accessibilityRole="button" accessibilityLabel="Fechar">
          <Icon name="close" size={24} color="#FFFFFF" />
        </Pressable>
        {showCamera && (
          <Pressable
            onPress={() => setTorch((t) => !t)}
            style={[s.round, s.torch, torch && { backgroundColor: "#FFFFFF" }]}
            accessibilityRole="button"
            accessibilityLabel="Lanterna"
            accessibilityState={{ selected: torch }}
          >
            <Text style={{ color: torch ? "#18181B" : "#FFFFFF", fontSize: 11 }}>Luz</Text>
          </Pressable>
        )}
      </View>

      <View style={s.middle}>
        {denied ? (
          <View style={s.message}>
            <Text style={s.title}>Sem acesso à câmera</Text>
            <Text style={s.body}>
              Para ler códigos de barras e tabelas, permita o uso da câmera nos ajustes do celular (Apps › Fit Happens › Permissões).
            </Text>
            {Platform.OS !== "web" && <Button label="Abrir ajustes" onPress={() => void Linking.openSettings()} style={{ alignSelf: "stretch" }} />}
          </View>
        ) : permission && !permission.granted ? (
          <View style={s.message}>
            <Text style={s.title}>Permitir a câmera</Text>
            <Text style={s.body}>O Fit Happens usa a câmera só para ler o código de barras e a tabela nutricional dos alimentos.</Text>
            <Button label="Permitir" onPress={() => void requestPermission()} style={{ alignSelf: "stretch" }} />
          </View>
        ) : (
          <View style={[s.frame, isLabel && { height: tallHeight, width: Math.min(260, Math.round(tallHeight * 0.8)) }]}>
            {showCamera ? (
              <CameraView
                ref={camera}
                style={StyleSheet.absoluteFill}
                facing="back"
                enableTorch={torch}
                barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"] }}
                onBarcodeScanned={isLabel || busy || notFound ? undefined : onScanned}
                onMountError={(e) => setCameraError(e.message || "Não foi possível abrir a câmera.")}
              />
            ) : (
              <Text style={{ color: DARK.muted, fontSize: 13, textAlign: "center", padding: 12 }}>
                {cameraError ?? "Abrindo a câmera…"}
              </Text>
            )}
            {(busy || reading) && (
              <View style={[StyleSheet.absoluteFill, s.center, { backgroundColor: "rgba(0,0,0,0.55)", gap: 12 }]}>
                <ActivityIndicator color="#FFFFFF" size="large" />
                {reading && <Text style={s.title}>Lendo a tabela…</Text>}
              </View>
            )}
          </View>
        )}
        {isLabel ? (
          <>
            {labelError ? (
              <View style={{ alignItems: "center", gap: 4, alignSelf: "stretch" }}>
                <Text style={[s.body, { color: "#FCA5A5" }]}>{labelError}</Text>
                <Pressable onPress={() => openLabel(null, null, labelError)} style={s.linkButton} accessibilityRole="button">
                  <Text style={s.link}>Preencher à mão</Text>
                </Pressable>
              </View>
            ) : (
              !denied && <Text style={s.body}>{reading ? " " : "Enquadre a tabela inteira, reta e com boa luz"}</Text>
            )}
            {linkBarcode && !reading && <Text style={[s.body, { color: DARK.muted, fontSize: 12 }]}>{`O código ${linkBarcode} fica ligado ao alimento`}</Text>}
            <View style={s.shutterRow}>
              <View style={{ flex: 1, alignItems: "flex-end" }}>
                <Pressable onPress={pickFromGallery} disabled={reading} style={s.linkButton} accessibilityRole="button">
                  <Text style={s.link}>Escolher da galeria</Text>
                </Pressable>
              </View>
              {showCamera && (
                <Pressable
                  onPress={() => void takePicture()}
                  disabled={reading}
                  style={({ pressed }) => [s.shutter, (pressed || reading) && { opacity: 0.6 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Fotografar a tabela"
                >
                  <View style={s.shutterInner} />
                </Pressable>
              )}
              <View style={{ flex: 1 }} />
            </View>
            {E2E_TOKEN ? (
              <Pressable
                onPress={() => void readPhoto(async () => ({ uri: null, base64: E2E_SAMPLE_JPEG }))}
                style={s.linkButton}
                accessibilityRole="button"
              >
                <Text style={s.link}>Usar foto de teste</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            {!denied && <Text style={s.body}>Aponte para o código de barras</Text>}
            {error && <Text style={[s.body, { color: "#FCA5A5" }]}>{error}</Text>}
            <Pressable onPress={() => setTyping(true)} style={s.linkButton} accessibilityRole="button">
              <Text style={s.link}>Digitar o código</Text>
            </Pressable>
          </>
        )}
      </View>

      <View style={[s.modes, { marginBottom: notFound ? 16 : 16 + insets.bottom }]} accessibilityRole="tablist">
        {(
          [
            ["barcode", "Código de barras"],
            ["label", "Tabela nutricional"],
          ] as const
        ).map(([m, text]) => (
          <Pressable
            key={m}
            onPress={() => switchMode(m)}
            disabled={reading}
            style={[s.mode, mode === m && { backgroundColor: "#FFFFFF" }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
          >
            <Text style={{ color: mode === m ? "#18181B" : DARK.text, fontSize: 13, fontWeight: mode === m ? "600" : "400" }}>{text}</Text>
          </Pressable>
        ))}
      </View>

      {notFound && !isLabel && (
        <View style={[s.panel, { backgroundColor: c.surface, paddingBottom: 20 + insets.bottom }]}>
          <View style={[s.grabber, { backgroundColor: c.border }]} />
          <Text style={{ color: c.text, fontSize: 17, fontWeight: "700" }}>Produto não encontrado</Text>
          <Text style={{ color: c.textMuted, fontSize: 15, fontFamily: "monospace", letterSpacing: 1 }} accessibilityLabel={`Código ${notFound}`}>
            {notFound}
          </Text>
          <Text style={{ color: c.textMuted, fontSize: 14, lineHeight: 21 }}>
            Fotografe a tabela nutricional: o app lê os valores e você só confere. O código fica ligado ao alimento para a
            próxima vez.
          </Text>
          <Button
            label="Fotografar a tabela"
            onPress={() => {
              setLinkBarcode(notFound);
              setNotFound(null);
              switchMode("label");
            }}
          />
          <Button
            label="Digitar os valores"
            kind="secondary"
            onPress={() => router.replace({ pathname: "/food/[id]", params: { id: "new", barcode: notFound } })}
          />
          <Button label="Ler outro código" kind="link" onPress={() => setNotFound(null)} />
        </View>
      )}

      <Sheet visible={typing} onClose={() => setTyping(false)} title="Digitar o código">
        <Text style={{ color: c.textMuted, fontSize: 13 }}>Os números embaixo das barras (8 a 14 dígitos).</Text>
        <TextInput
          value={typed}
          onChangeText={(t) => setTyped(t.replace(/\D/g, ""))}
          keyboardType="number-pad"
          maxLength={14}
          autoFocus
          placeholder="7891234567890"
          placeholderTextColor={c.textSubtle}
          accessibilityLabel="Código de barras"
          style={{
            borderWidth: 1,
            borderColor: c.borderStrong,
            borderRadius: 12,
            minHeight: 52,
            paddingHorizontal: 14,
            fontSize: 20,
            letterSpacing: 1,
            color: c.text,
            marginVertical: 8,
          }}
        />
        <Button
          label="Buscar"
          disabled={!validCode(typed)}
          onPress={() => {
            setTyping(false);
            void lookup(typed);
          }}
        />
      </Sheet>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 12 },
  round: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22 },
  torch: { borderWidth: 1, borderColor: DARK.muted },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 24 },
  frame: { width: 280, height: 170, borderWidth: 3, borderColor: "#FFFFFF", borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  center: { alignItems: "center", justifyContent: "center" },
  link: { color: DARK.link, fontSize: 14, fontWeight: "600" },
  linkButton: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8 },
  shutterRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16, alignSelf: "stretch" },
  shutter: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  shutterInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#FFFFFF" },
  message: { alignItems: "center", gap: 12, alignSelf: "stretch" },
  title: { color: "#FFFFFF", fontSize: 18, fontWeight: "700", textAlign: "center" },
  body: { color: DARK.text, fontSize: 14, lineHeight: 20, textAlign: "center" },
  modes: { flexDirection: "row", alignSelf: "center", width: 300, backgroundColor: DARK.track, borderRadius: 22, padding: 4 },
  mode: { flex: 1, minHeight: 40, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  panel: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, gap: 10 },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2 },
});
