import { useEffect, useMemo, useState } from "react";
import { MarkdownText } from "@/components/Markdown";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { BODY_EXAM_FIELDS, bodyDelta, customDelta, examLabel, posesWithPhotos, type BodyLog, type BodyMetric } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { kg, num, signed, useBodyLogs } from "@/body";
import { BodyPhoto } from "@/components/BodyPhoto";
import { brDate, shortDate } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { Button, Icon, useToast } from "@/ui";
import { NavPressable } from "@/components/NavPressable";

/** Registro corporal: fotos, valores com a variação desde o registro anterior, observação, editar e excluir. */

export default function BodyLogScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { call, user } = useAuth();
  const toast = useToast();
  const { logs, reload, upsert, remove } = useBodyLogs();
  const log = logs?.find((l) => l._id === id);
  const [viewing, setViewing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!logs) void reload();
  }, [logs, reload]);

  if (!log) {
    return (
      <SafeAreaView style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.surface, gap: 12 }}>
        {logs ? <Text style={{ color: c.textMuted }}>Registro não encontrado.</Text> : <ActivityIndicator color={c.primary} />}
        {logs && <Button kind="secondary" label="Voltar" onPress={() => router.back()} />}
      </SafeAreaView>
    );
  }

  const goal = user?.settings.profile?.goal;
  /** Variação "boa" em verde: BF caindo, massa magra subindo, peso no sentido do objetivo. */
  const isGood = (metric: BodyMetric, diff: number) => {
    if (diff === 0) return null;
    if (metric === "bodyFatPct" || metric === "fatMassKg" || metric === "visceralFat") return diff < 0;
    if (metric === "leanMassKg" || metric === "muscleMassKg") return diff > 0;
    if (metric === "weightKg") return goal === "lose" ? diff < 0 : goal === "gain" ? diff > 0 : null;
    return null;
  };

  const tiles: { key: string; label: string; value: string; delta?: string; good?: boolean | null }[] = [];
  const addTile = (key: BodyMetric, label: string, value: string, decimals: number, deltaUnit: string) => {
    const d = bodyDelta(logs!, log, key);
    tiles.push({ key, label, value, delta: d ? `${signed(d.diff, decimals)}${deltaUnit} desde ${brDate(d.since)}` : undefined, good: d ? isGood(key, d.diff) : null });
  };
  addTile("weightKg", "Peso", `${kg(log.weightKg)} kg`, 1, " kg");
  for (const f of BODY_EXAM_FIELDS[log.exam]) {
    const v = log[f.key];
    if (v == null) continue;
    const label = f.key === "bodyFatPct" ? "Gordura (BF)" : f.label;
    const value = f.unit === "%" ? `${num(v, f.decimals)}%` : f.unit === "nível" ? num(v, 0) : `${num(v, f.decimals)} ${f.unit}`;
    addTile(f.key, label, value, f.decimals || 0, f.unit === "%" ? "%" : f.unit === "nível" ? "" : ` ${f.unit}`);
  }

  for (const d of user?.settings.bodyMetrics ?? []) {
    const v = log.custom?.[d.id];
    if (v == null) continue;
    const dl = customDelta(logs!, log, d.id);
    const unit = d.unit ? ` ${d.unit}` : "";
    tiles.push({ key: `c:${d.id}`, label: d.label, value: `${num(v, 1)}${unit}`, delta: dl ? `${signed(dl.diff, 1)}${unit} desde ${brDate(dl.since)}` : undefined, good: null });
  }

  const del = async () => {
    setBusy(true);
    try {
      await call(`/api/body/${log._id}`, { method: "DELETE" });
      remove(log._id);
      router.back();
      toast({
        message: "Registro excluído",
        action: {
          label: "Desfazer",
          onPress: () =>
            void call<{ log: BodyLog }>("/api/body/restore", { body: { id: log._id } })
              .then((r) => upsert(r.log))
              .catch((e: unknown) => toast({ message: e instanceof Error ? e.message : "Não foi possível desfazer.", kind: "error" })),
        },
      });
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : "Não foi possível excluir.", kind: "error" });
      setBusy(false);
    }
  };

  const photos = posesWithPhotos(user?.settings.bodyPoses, logs).flatMap((p) => {
    const photo = log.photos.find((x) => x.pose === p.value);
    return photo ? [{ ...photo, label: p.label }] : [];
  });

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Voltar" style={s.back}>
          <Icon name="chevronLeft" size={24} color={c.textMuted} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.title} accessibilityRole="header">
            {shortDate(log.date)}
          </Text>
          <Text style={s.sub}>{examLabel(log.exam)}</Text>
        </View>
        <NavPressable
          href={{ pathname: "/body/new", params: { id: log._id } }}
          accessibilityRole="button"
          style={s.edit}
        >
          <Text style={{ fontSize: 14, fontWeight: "600", color: c.primary }}>Editar</Text>
        </NavPressable>
      </View>

      <ScrollView contentContainerStyle={s.body}>
        {photos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {photos.map((p) => (
              <Pressable key={p.id} onPress={() => setViewing(p.id)} accessibilityRole="imagebutton" accessibilityLabel={`Foto: ${p.label}`} style={s.photo}>
                <BodyPhoto id={p.id} style={StyleSheet.absoluteFill} />
                <Text style={s.photoTag}>{p.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
        <View style={s.grid}>
          {tiles.map((t) => (
            <View key={t.key} style={s.tile}>
              <Text style={s.tileLabel}>{t.label}</Text>
              <Text style={s.tileValue}>{t.value}</Text>
              {t.delta && <Text style={{ fontSize: 11, color: t.good ? c.positive : c.textMuted }}>{t.delta}</Text>}
            </View>
          ))}
        </View>
        {log.note && (
          <View style={{ gap: 4 }}>
            <Text style={s.tileLabel}>Observação</Text>
            <MarkdownText text={log.note} />
          </View>
        )}
      </ScrollView>

      <View style={s.footer}>
        {log.photos.length > 0 && (
          <Button kind="secondary" label="Comparar com outro registro" href={{ pathname: "/body/compare", params: { after: log._id } }} />
        )}
        <Pressable onPress={() => void del()} disabled={busy} accessibilityRole="button" style={s.delete}>
          {busy ? <ActivityIndicator color={c.negative} /> : <Text style={{ fontSize: 14, fontWeight: "600", color: c.negative }}>Excluir registro</Text>}
        </Pressable>
      </View>

      <Modal visible={viewing != null} transparent animationType="fade" onRequestClose={() => setViewing(null)} statusBarTranslucent>
        <Pressable style={{ flex: 1, backgroundColor: "#000000" }} onPress={() => setViewing(null)} accessibilityLabel="Fechar foto">
          {viewing && <BodyPhoto id={viewing} style={{ flex: 1 }} contain />}
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8 },
    back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    title: { fontSize: 17, fontWeight: "700", color: c.text },
    sub: { fontSize: 12, color: c.textMuted },
    edit: { minHeight: 44, paddingHorizontal: 8, justifyContent: "center" },
    body: { paddingHorizontal: 16, paddingVertical: 4, gap: 14 },
    photo: { width: 104, height: 150, borderRadius: 12, overflow: "hidden", backgroundColor: c.surfaceAlt },
    photoTag: { position: "absolute", bottom: 6, alignSelf: "center", fontSize: 11, color: "#FFFFFF", backgroundColor: "rgba(0,0,0,0.45)", paddingHorizontal: 6, borderRadius: 6, overflow: "hidden" },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    tile: { width: "48.5%", backgroundColor: c.surfaceAlt, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, gap: 1 },
    tileLabel: { fontSize: 11, color: c.textMuted },
    tileValue: { fontSize: 17, fontWeight: "700", color: c.text },
    delete: { minHeight: 44, alignItems: "center", justifyContent: "center" },
    footer: { gap: 8, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, borderTopWidth: 1, borderTopColor: c.border },
  });
