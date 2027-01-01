import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, LayoutChangeEvent, PanResponder, Platform, Pressable, StyleSheet, Switch, Text, useWindowDimensions, View } from "react-native";
import { cropToZoom, webZoomScale } from "@/webZoom";
import { router, useLocalSearchParams } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { poseName, type BodyPose } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { photoUrl, useBodyLogs } from "@/body";
import { finishCamera, getFacing, getRefOn, getTimer, setFacing as saveFacing, setTimerPref, getRefPick, refPhotosFor, setRefOn, setRefPick, type RefPhoto } from "@/cameraRef";
import { PrivateImage } from "@/components/PrivateImage";
import { usePalette } from "@/theme";
import { Button, Icon, Sheet, webSwitch } from "@/ui";

const brDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const isFixed = (p: string) => p === "front" || p === "side" || p === "back";
const TIMER_STEPS = [0, 3, 5, 10] as const;

/**
 * Câmera do app para a foto do registro do Corpo: a foto de referência da mesma pose (a primeira, por padrão)
 * aparece transparente por cima da imagem, com botão para ligar/desligar, escolher outra e ajustar a transparência;
 * timer em ciclo (desligado, 3, 5 e 10 s) com contagem na tela; a última câmera e o último timer ficam guardados no aparelho. Na frontal a foto salva sai espelhada, igual à prévia. A prévia mostra o quadro inteiro (3:4).
 */
export default function CameraScreen() {
  const insets = useSafeAreaInsets();
  const { token, user } = useAuth();
  const { pose: poseParam } = useLocalSearchParams<{ pose?: string }>();
  const poseDefs = user?.settings.bodyPoses;
  const pose: BodyPose = poseParam && poseName(poseDefs, poseParam) ? poseParam : "front";
  const poseLabel = poseName(poseDefs, pose);
  const [permission, requestPermission] = useCameraPermissions();
  const { logs } = useBodyLogs();
  const cameraRef = useRef<CameraView>(null);
  const delivered = useRef(false);

  const [facing, setFacing] = useState<"back" | "front">("back");
  const [refOn, setRefOnState] = useState(true);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [opacity, setOpacity] = useState(0.4);
  const [zoom, setZoom] = useState(0);
  const { width: screenW } = useWindowDimensions();
  // Quadro inteiro da foto (3:4), sem cortar as laterais; os controles ficam nas faixas pretas.
  const frameTop = insets.top + 56;
  const frameH = Math.round((screenW * 4) / 3);
  const [timer, setTimer] = useState<(typeof TIMER_STEPS)[number]>(0);
  const [count, setCount] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getRefOn().then(setRefOnState);
    void getFacing().then(setFacing);
    void getTimer().then((t) => setTimer((TIMER_STEPS as readonly number[]).includes(t) ? (t as (typeof TIMER_STEPS)[number]) : 0));
    void getRefPick(pose).then(setPickedId);
  }, [pose]);
  // Fechar sem tirar foto (✕ ou Voltar do Android) devolve "cancelado" a quem pediu a câmera.
  useEffect(
    () => () => {
      if (!delivered.current) finishCamera(null);
    },
    [],
  );

  const refs = refPhotosFor(logs, pose);
  const ref: RefPhoto | undefined = refs.find((r) => r.id === pickedId) ?? refs[0];
  const isFirst = ref != null && ref.id === refs[0]?.id;

  const close = () => router.back();
  const capture = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const taken = await cameraRef.current?.takePictureAsync({ quality: 0.9 });
      // Na web o zoom é da prévia (CSS): a foto é recortada na mesma proporção.
      const photo = taken && Platform.OS === "web" ? await cropToZoom(taken, zoom) : taken;
      if (photo) {
        delivered.current = true;
        finishCamera({ uri: photo.uri, width: photo.width, height: photo.height });
        router.back();
        return;
      }
    } catch {
      // cai no "tentar de novo" abaixo
    }
    setBusy(false);
  };

  // Contagem do timer: 3, 2, 1 e tira a foto. Tocar no botão durante a contagem cancela.
  useEffect(() => {
    if (count == null) return;
    if (count === 0) {
      setCount(null);
      void capture();
      return;
    }
    const t = setTimeout(() => setCount((n) => (n == null ? null : n - 1)), 1000);
    return () => clearTimeout(t);
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps

  const onShutter = () => {
    if (count != null) return setCount(null);
    if (timer > 0) return setCount(timer);
    void capture();
  };
  const cycleTimer = () => {
    const next = TIMER_STEPS[(TIMER_STEPS.indexOf(timer) + 1) % TIMER_STEPS.length]!;
    setTimer(next);
    void setTimerPref(next);
  };
  const flipCamera = () => {
    const next = facing === "back" ? "front" : "back";
    setFacing(next);
    void saveFacing(next);
  };
  const toggleRef = (on: boolean) => {
    setRefOnState(on);
    void setRefOn(on);
  };

  if (!permission) return <View style={{ flex: 1, backgroundColor: "#000" }} />;
  if (!permission.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: "#18181B", alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
        <Text style={{ color: "#F4F4F5", fontSize: 16, textAlign: "center" }}>Permita o uso da câmera para tirar a foto.</Text>
        <Button label="Permitir câmera" onPress={() => void requestPermission()} />
        <Button label="Voltar" kind="secondary" onPress={close} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <View style={{ position: "absolute", top: frameTop, left: 0, width: screenW, height: frameH }}>
        {/* Na web o zoom é feito ampliando a prévia (o expo-camera ignora `zoom` no navegador). */}
        <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
          <View style={[StyleSheet.absoluteFill, Platform.OS === "web" && { transform: [{ scale: webZoomScale(zoom) }] }]}>
            <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing={facing} mirror={facing === "front"} ratio="4:3" zoom={Platform.OS === "web" ? 0 : zoom} />
          </View>
        </View>
        {ref && refOn && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <PrivateImage uri={photoUrl(ref.id)} token={token} style={[StyleSheet.absoluteFill, { opacity }]} resizeMode="cover" accessibilityIgnoresInvertColors />
          </View>
        )}
      </View>

      <View style={[styles.top, { paddingTop: insets.top + 10 }]}>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Fechar câmera" hitSlop={12}>
          <Icon name="close" size={24} color="#fff" />
        </Pressable>
        <Text style={styles.pose}>{poseLabel}</Text>
        <Pressable onPress={flipCamera} accessibilityRole="button" accessibilityLabel="Trocar câmera" hitSlop={12}>
          <Icon name="refresh" size={22} color="#fff" />
        </Pressable>
      </View>

      <View style={[styles.refTagWrap, { top: frameTop + 8 }]} pointerEvents="box-none">
        <View style={styles.refTag}>
          {ref ? (
            <>
              <Pressable onPress={() => setPickerOpen(true)} accessibilityRole="button" accessibilityLabel="Trocar a foto de referência">
                <Text style={styles.refText}>{refOn ? `Referência: ${brDate(ref.date)}${isFirst ? " (primeira)" : ""} ▾` : "Referência desligada"}</Text>
              </Pressable>
              <Switch value={refOn} onValueChange={toggleRef} accessibilityLabel="Mostrar foto de referência" trackColor={{ false: "#71717A", true: "#2563EB" }} thumbColor="#fff" {...webSwitch} />
            </>
          ) : (
            <Text style={styles.refText}>{poseParam && pose !== "front" && !isFixed(pose) ? `Primeira foto de ${poseLabel}: ela será a referência das próximas` : "Sem foto de referência para esta pose"}</Text>
          )}
        </View>
      </View>

      {count != null && (
        <View style={styles.countWrap} pointerEvents="none">
          <Text style={styles.countText}>{count}</Text>
        </View>
      )}

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 22 }]}>
        {ref && refOn && <OpacitySlider label="Transparência" value={opacity} onChange={setOpacity} />}
        <OpacitySlider label="Zoom" value={zoom} onChange={setZoom} />
        <View style={styles.row}>
          <View style={{ width: 90, flexDirection: "row" }}>
            <Pressable onPress={cycleTimer} accessibilityRole="button" accessibilityLabel={timer ? `Timer de ${timer} segundos` : "Timer desligado"} style={styles.timerChip}>
              {/* Dois ícones parecidos: relógio (timer ligado) e relógio riscado (desligado). */}
              <Icon name={timer > 0 ? "timer" : "timerOff"} size={20} color="#fff" />
              {timer > 0 && <Text style={styles.timerText}>{timer} s</Text>}
            </Pressable>
          </View>
          <Pressable onPress={onShutter} accessibilityRole="button" accessibilityLabel={count != null ? "Cancelar contagem" : "Tirar foto"} style={styles.shutterOuter}>
            {busy ? <ActivityIndicator color="#000" /> : <View style={styles.shutterInner} />}
          </Pressable>
          <View style={{ width: 90 }} />
        </View>
      </View>

      <Sheet visible={pickerOpen} onClose={() => setPickerOpen(false)} title="Foto de referência">
        <ReferencePicker
          refs={refs}
          current={ref?.id}
          poseLabel={poseLabel}
          token={token}
          onUse={(id, always) => {
            setPickedId(id);
            void setRefPick(pose, always ? id : null);
            setPickerOpen(false);
          }}
          onFirst={() => {
            setPickedId(null);
            void setRefPick(pose, null);
            setPickerOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}

function ReferencePicker({ refs, current, poseLabel, token, onUse, onFirst }: { refs: RefPhoto[]; current?: string; poseLabel: string; token: string | null; onUse: (id: string, always: boolean) => void; onFirst: () => void }) {
  const c = usePalette();
  const [sel, setSel] = useState<string | undefined>(current);
  const [always, setAlways] = useState(false);
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontSize: 12, color: c.textMuted }}>Fotos de {poseLabel.toLowerCase()} dos seus registros. A escolhida aparece transparente na câmera.</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {refs.map((r, i) => (
          <Pressable key={r.id} onPress={() => setSel(r.id)} accessibilityRole="button" accessibilityState={{ selected: sel === r.id }} accessibilityLabel={`Foto de ${brDate(r.date)}`} style={{ alignItems: "center", gap: 4 }}>
            <PrivateImage uri={photoUrl(r.id)} token={token} style={{ width: 92, height: 120, borderRadius: 10, borderWidth: sel === r.id ? 3 : 1, borderColor: sel === r.id ? c.primary : c.border, backgroundColor: c.surfaceAlt }} accessibilityIgnoresInvertColors />
            <Text style={{ fontSize: 12, color: c.text, fontWeight: sel === r.id ? "700" : "400" }}>{brDate(r.date)}</Text>
            {i === 0 && <Text style={{ fontSize: 11, color: c.textMuted }}>primeira (padrão)</Text>}
          </Pressable>
        ))}
      </View>
      <Pressable onPress={() => setAlways((a) => !a)} accessibilityRole="checkbox" accessibilityState={{ checked: always }} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: always ? c.primary : c.borderStrong, backgroundColor: always ? c.primary : "transparent", alignItems: "center", justifyContent: "center" }}>
          {always && <Icon name="check" size={14} color="#fff" strokeWidth={3} />}
        </View>
        <Text style={{ fontSize: 14, color: c.text }}>Usar sempre esta para a pose {poseLabel}</Text>
      </Pressable>
      <Button label="Usar esta referência" onPress={() => sel && onUse(sel, always)} disabled={!sel} />
      <Pressable onPress={onFirst} accessibilityRole="button" style={{ alignItems: "center", padding: 4 }}>
        <Text style={{ fontSize: 14, color: c.primary }}>Voltar para a primeira foto</Text>
      </Pressable>
    </View>
  );
}

/** Controle deslizante de 0 a 100% (transparência da referência e zoom). */
function OpacitySlider({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const width = useRef(1);
  const left = useRef(0);
  const set = (pageX: number) => onChange(Math.round(Math.min(1, Math.max(0, (pageX - left.current) / width.current)) * 100) / 100);
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => set(e.nativeEvent.pageX),
      onPanResponderMove: (e) => set(e.nativeEvent.pageX),
    }),
  ).current;
  const track = useRef<View>(null);
  const onLayout = (_e: LayoutChangeEvent) => {
    track.current?.measureInWindow((x, _y, w) => {
      left.current = x;
      width.current = Math.max(1, w);
    });
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Text style={{ color: "#fff", fontSize: 12, width: 84 }}>{label}</Text>
      <View ref={track} onLayout={onLayout} {...pan.panHandlers} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }} style={{ flex: 1, height: 36, justifyContent: "center" }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: "#FFFFFF55" }}>
          <View style={{ width: `${value * 100}%`, height: 4, borderRadius: 2, backgroundColor: "#fff" }} />
        </View>
        <View style={{ position: "absolute", left: `${value * 100}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: "#fff" }} />
      </View>
      <Text style={{ color: "#fff", fontSize: 12, width: 34, textAlign: "right" }}>{Math.round(value * 100)}%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 16, paddingBottom: 10, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#00000055" },
  pose: { color: "#fff", fontSize: 16, fontWeight: "700" },
  refTagWrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  refTag: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#00000099", borderRadius: 16, paddingLeft: 12, paddingRight: 6, paddingVertical: 2 },
  refText: { color: "#fff", fontSize: 12 },
  countWrap: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  countText: { color: "#fff", fontSize: 120, fontWeight: "800", textShadowColor: "#00000088", textShadowRadius: 12 },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, gap: 14, backgroundColor: "#00000066" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  timerChip: { borderWidth: 1, borderColor: "#FFFFFF88", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, flexDirection: "row", alignItems: "center", gap: 6 },
  timerText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  shutterOuter: { width: 68, height: 68, borderRadius: 34, borderWidth: 4, borderColor: "#fff", alignItems: "center", justifyContent: "center" },
  shutterInner: { width: 54, height: 54, borderRadius: 27, backgroundColor: "#fff" },
});
