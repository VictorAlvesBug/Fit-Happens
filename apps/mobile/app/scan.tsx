import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { router, useLocalSearchParams } from "expo-router";
import { deliverScannedFood } from "@/items";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import type { Food } from "@fit-happens/shared";
import { ApiError } from "@/api";
import { useAuth } from "@/auth";
import { errorMessage } from "@/diaryActions";
import { rememberFoods } from "@/foodCache";
import { usePalette } from "@/theme";
import { Button, Icon, Sheet } from "@/ui";

/** Cores fixas da câmera (fundo escuro nos dois temas, como no wireframe). */
const DARK = { bg: "#3F3F46", text: "#F4F4F5", muted: "#A1A1AA", link: "#BFDBFE", track: "#27272A" };

const validCode = (code: string) => /^\d{8,14}$/.test(code);

/**
 * Câmera para ler o código de barras. Achou o produto: abre a Quantidade.
 * Não achou: mostra o código e as opções (que chegam nas entregas 4 e 8).
 * Também dá para digitar o código.
 */
export default function ScanScreen() {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { call } = useAuth();
  const { date, meal, pick } = useLocalSearchParams<{ date: string; meal: string; pick?: string }>();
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

  const denied = permission != null && !permission.granted && !permission.canAskAgain;
  const showCamera = permission?.granted && !cameraError;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: DARK.bg }}>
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
              Para ler códigos de barras, permita o uso da câmera nos ajustes do celular (Apps › Fit Happens › Permissões).
            </Text>
            <Button label="Abrir ajustes" onPress={() => void Linking.openSettings()} style={{ alignSelf: "stretch" }} />
          </View>
        ) : permission && !permission.granted ? (
          <View style={s.message}>
            <Text style={s.title}>Permitir a câmera</Text>
            <Text style={s.body}>O Fit Happens usa a câmera só para ler o código de barras dos alimentos.</Text>
            <Button label="Permitir" onPress={() => void requestPermission()} style={{ alignSelf: "stretch" }} />
          </View>
        ) : (
          <View style={s.frame}>
            {showCamera ? (
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                enableTorch={torch}
                barcodeScannerSettings={{ barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"] }}
                onBarcodeScanned={busy || notFound ? undefined : onScanned}
                onMountError={(e) => setCameraError(e.message || "Não foi possível abrir a câmera.")}
              />
            ) : (
              <Text style={{ color: DARK.muted, fontSize: 13, textAlign: "center", padding: 12 }}>
                {cameraError ?? "Abrindo a câmera…"}
              </Text>
            )}
            {busy && (
              <View style={[StyleSheet.absoluteFill, s.center, { backgroundColor: "rgba(0,0,0,0.4)" }]}>
                <ActivityIndicator color="#FFFFFF" size="large" />
              </View>
            )}
          </View>
        )}
        {!denied && <Text style={s.body}>Aponte para o código de barras</Text>}
        {error && <Text style={[s.body, { color: "#FCA5A5" }]}>{error}</Text>}
        <Pressable onPress={() => setTyping(true)} style={{ minHeight: 44, justifyContent: "center" }} accessibilityRole="button">
          <Text style={{ color: DARK.link, fontSize: 14, fontWeight: "600" }}>Digitar o código</Text>
        </Pressable>
      </View>

      <View style={[s.modes, { marginBottom: notFound ? 16 : 16 + insets.bottom }]}>
        <View style={[s.mode, { backgroundColor: "#FFFFFF" }]}>
          <Text style={{ color: "#18181B", fontSize: 13, fontWeight: "600" }}>Código de barras</Text>
        </View>
        <View style={[s.mode, { opacity: 0.5 }]} accessibilityState={{ disabled: true }} accessibilityHint="Chega na entrega 8">
          <Text style={{ color: DARK.text, fontSize: 13 }}>Tabela nutricional</Text>
        </View>
      </View>

      {notFound && (
        <View style={[s.panel, { backgroundColor: c.surface, paddingBottom: 20 + insets.bottom }]}>
          <View style={[s.grabber, { backgroundColor: c.border }]} />
          <Text style={{ color: c.text, fontSize: 17, fontWeight: "700" }}>Produto não encontrado</Text>
          <Text style={{ color: c.textMuted, fontSize: 15, fontFamily: "monospace", letterSpacing: 1 }} accessibilityLabel={`Código ${notFound}`}>
            {notFound}
          </Text>
          <Text style={{ color: c.textMuted, fontSize: 14, lineHeight: 21 }}>
            Ainda não está nos seus alimentos nem no Open Food Facts. Digite os valores da tabela e o código fica ligado ao
            alimento para a próxima vez. Fotografar a tabela chega na entrega 8.
          </Text>
          <Button label="Fotografar a tabela (entrega 8)" onPress={() => {}} disabled />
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
  message: { alignItems: "center", gap: 12, alignSelf: "stretch" },
  title: { color: "#FFFFFF", fontSize: 18, fontWeight: "700", textAlign: "center" },
  body: { color: DARK.text, fontSize: 14, lineHeight: 20, textAlign: "center" },
  modes: { flexDirection: "row", alignSelf: "center", width: 300, backgroundColor: DARK.track, borderRadius: 22, padding: 4 },
  mode: { flex: 1, minHeight: 40, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  panel: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, paddingTop: 10, gap: 10 },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2 },
});
