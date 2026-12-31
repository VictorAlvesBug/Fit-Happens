import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { daysBetweenDates, posesWithPhotos, type BodyLog, type BodyPose } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { kg, num, photoUrl, signed, useBodyLogs } from "@/body";
import { BodyPhoto } from "@/components/BodyPhoto";
import { EnlargeablePhoto } from "@/components/PhotoViewer";
import { brDate } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { anchorFromEvent, Chip, Icon, Radio, Sheet, type Anchor } from "@/ui";

/** Comparar fotos: escolhe a pose e duas datas, lado a lado, com o resumo da mudança. */

const POSE_NAME: Record<string, string> = { front: "de frente", side: "de lado", back: "de costas" };

export default function CompareScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const params = useLocalSearchParams<{ after?: string }>();
  const { logs, reload } = useBodyLogs();
  const { user } = useAuth();
  const poses = useMemo(() => posesWithPhotos(user?.settings.bodyPoses, logs), [user?.settings.bodyPoses, logs]);
  const initial = logs?.find((l) => l._id === params.after);
  const [pose, setPose] = useState<BodyPose>(initial?.photos[0]?.pose ?? "front");
  const poseLabel = poses.find((p) => p.value === pose)?.label ?? "";
  const [beforeId, setBeforeId] = useState<string | null>(null);
  const [afterId, setAfterId] = useState<string | null>(params.after ?? null);
  const [picking, setPicking] = useState<"before" | "after" | null>(null);
  const [pickAnchor, setPickAnchor] = useState<Anchor | null>(null);

  useEffect(() => {
    if (!logs) void reload();
  }, [logs, reload]);

  /** Registros com foto desta pose, do mais antigo ao mais recente. */
  const withPose = useMemo(() => [...(logs ?? [])].filter((l) => l.photos.some((p) => p.pose === pose)).reverse(), [logs, pose]);
  const after = withPose.find((l) => l._id === afterId) ?? withPose[withPose.length - 1];
  const before = withPose.find((l) => l._id === beforeId && l._id !== after?._id) ?? withPose.find((l) => l._id !== after?._id);
  const [older, newer] = before && after && before.date > after.date ? [after, before] : [before, after];

  const photoOf = (l: BodyLog) => l.photos.find((p) => p.pose === pose)!.id;
  const caption = (l: BodyLog) => (
    <Text style={{ fontSize: 13, color: c.text, textAlign: "center" }}>
      <Text style={{ fontWeight: "700" }}>{kg(l.weightKg)} kg</Text>
      {l.bodyFatPct != null ? ` · BF ${num(l.bodyFatPct, 1)}%` : ""}
    </Text>
  );

  let summary: React.ReactNode = null;
  if (older && newer) {
    const days = daysBetweenDates(older.date, newer.date);
    const bf = older.bodyFatPct != null && newer.bodyFatPct != null ? newer.bodyFatPct - older.bodyFatPct : null;
    summary = (
      <Text style={{ fontSize: 14, color: c.text, textAlign: "center" }}>
        <Text style={{ fontWeight: "700" }}>{signed(newer.weightKg - older.weightKg)} kg</Text>
        {bf != null && (
          <>
            {" e "}
            <Text style={{ fontWeight: "700" }}>{signed(bf)}% de BF</Text>
          </>
        )}
        {` em ${days} ${days === 1 ? "dia" : "dias"}`}
      </Text>
    );
  }

  const side = (which: "before" | "after", log: BodyLog) => (
    <View style={{ flex: 1, gap: 6 }}>
      <Pressable
        onPress={(e) => {
          setPickAnchor(anchorFromEvent(e));
          setPicking(which);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${which === "before" ? "Data da foto antes" : "Data da foto depois"}: ${brDate(log.date)}`}
        style={s.dateBtn}
      >
        <Text style={{ fontSize: 13, fontWeight: "600", color: c.text }}>{brDate(log.date)} ▾</Text>
      </Pressable>
      <EnlargeablePhoto uri={photoUrl(photoOf(log))} isPrivate label={`Foto de ${brDate(log.date)}`}>
        <View style={s.photo}>
          <BodyPhoto id={photoOf(log)} style={StyleSheet.absoluteFill} />
        </View>
      </EnlargeablePhoto>
      {caption(log)}
    </View>
  );

  const current = picking === "before" ? before : after;
  const other = picking === "before" ? after : before;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Voltar" style={s.back}>
          <Icon name="chevronLeft" size={24} color={c.textMuted} />
        </Pressable>
        <Text style={s.title} accessibilityRole="header">
          Comparar fotos
        </Text>
      </View>
      <ScrollView contentContainerStyle={s.body}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {poses.map((p) => {
            const count = (logs ?? []).filter((l) => l.photos.some((x) => x.pose === p.value)).length;
            return <Chip key={p.value} label={`${p.label} · ${count}`} selected={pose === p.value} onPress={() => setPose(p.value)} />;
          })}
        </ScrollView>
        {!logs ? (
          <ActivityIndicator color={c.primary} />
        ) : before && after ? (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {side("before", before)}
              {side("after", after)}
            </View>
            <View style={s.summary}>{summary}</View>
            <Text style={s.hint}>Só aparecem datas que têm foto desta pose.</Text>
          </>
        ) : (
          <Text style={s.hint}>Para comparar, registre fotos {POSE_NAME[pose] ?? `de ${poseLabel.toLowerCase()}`} em pelo menos duas datas.</Text>
        )}
      </ScrollView>

      <Sheet visible={picking != null} onClose={() => setPicking(null)} anchor={pickAnchor} title={picking === "before" ? "Foto antes" : "Foto depois"}>
        {[...withPose].reverse().map((l) => (
          <Radio
            key={l._id}
            label={brDate(l.date)}
            hint={`${kg(l.weightKg)} kg${l.bodyFatPct != null ? ` · BF ${num(l.bodyFatPct, 1)}%` : ""}`}
            selected={l._id === current?._id}
            onPress={() => {
              if (l._id === other?._id) {
                // Escolheu a data do outro lado: troca os dois.
                if (picking === "before") {
                  setAfterId(before?._id ?? null);
                  setBeforeId(l._id);
                } else {
                  setBeforeId(after?._id ?? null);
                  setAfterId(l._id);
                }
              } else if (picking === "before") setBeforeId(l._id);
              else setAfterId(l._id);
              setPicking(null);
            }}
          />
        ))}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8 },
    back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    title: { fontSize: 17, fontWeight: "700", color: c.text },
    body: { paddingHorizontal: 16, paddingVertical: 4, gap: 12 },
    dateBtn: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center" },
    photo: { height: 330, borderRadius: 12, overflow: "hidden", backgroundColor: c.surfaceAlt },
    summary: { backgroundColor: c.surfaceAlt, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
    hint: { fontSize: 12, lineHeight: 18, color: c.textMuted },
  });
