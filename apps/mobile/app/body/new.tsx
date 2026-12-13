import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { TextInput as RNTextInput } from "react-native";
import { TextInput } from "@/components/TextInput";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  BODY_EXAMS,
  BODY_EXAM_FIELDS,
  BODY_POSES,
  WEIGHT_MAX,
  WEIGHT_MIN,
  bodyValuesError,
  type BodyComposition,
  type BodyExam,
  type BodyLog,
  type BodyPose,
} from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { kg, parseNumber, pickPhoto, uploadPhoto, useBodyLogs } from "@/body";
import { BodyPhoto } from "@/components/BodyPhoto";
import { CalendarSheet } from "@/components/DiarySheets";
import { WeightWheel } from "@/components/WeightWheel";
import { brDate, todayISO } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { Button, Chip, Icon, InfoTip, Sheet, KeyboardSpacer, useToast } from "@/ui";

/**
 * Novo registro corporal (ou edição, com ?id=). O caminho mais comum é rápido:
 * a roleta já abre no último peso, e é só ajustar e salvar. Fotos e exame são opcionais.
 */

interface PhotoSlot {
  id?: string;
  localUri?: string;
  uploading?: boolean;
}

const POSE_A11Y: Record<BodyPose, string> = { front: "Foto de frente", side: "Foto de lado", back: "Foto de costas" };

export default function NewBodyLogScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { call, token, user } = useAuth();
  const toast = useToast();
  const { logs, upsert } = useBodyLogs();
  const editing = id ? logs?.find((l) => l._id === id) : undefined;
  const lastWeight = logs?.find((l) => l._id !== id)?.weightKg ?? user?.settings.profile?.weightKg ?? 70;

  const [date, setDate] = useState(editing?.date ?? todayISO());
  const [weight, setWeight] = useState(editing?.weightKg ?? Math.round(lastWeight * 10) / 10);
  const [typing, setTyping] = useState(false);
  const [weightText, setWeightText] = useState("");
  const [exam, setExam] = useState<BodyExam>(editing?.exam ?? "weight");
  const [values, setValues] = useState<Partial<Record<keyof BodyComposition, string>>>(() => {
    const v: Partial<Record<keyof BodyComposition, string>> = {};
    if (editing) {
      for (const f of BODY_EXAM_FIELDS[editing.exam]) {
        const n = editing[f.key];
        if (n != null) v[f.key] = String(n).replace(".", ",");
      }
    }
    return v;
  });
  const [photos, setPhotos] = useState<Partial<Record<BodyPose, PhotoSlot>>>(() =>
    Object.fromEntries((editing?.photos ?? []).map((p) => [p.pose, { id: p.id }])),
  );
  const [note, setNote] = useState(editing?.note ?? "");
  const [calendar, setCalendar] = useState(false);
  const [photoMenu, setPhotoMenu] = useState<BodyPose | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const weightInput = useRef<RNTextInput>(null);

  // Abriu a edição antes da lista carregar: preenche quando chegar.
  const filled = useRef(!!editing || !id);
  useEffect(() => {
    if (filled.current || !editing) return;
    filled.current = true;
    setDate(editing.date);
    setWeight(editing.weightKg);
    setExam(editing.exam);
    setNote(editing.note ?? "");
    setPhotos(Object.fromEntries(editing.photos.map((p) => [p.pose, { id: p.id }])));
    const v: Partial<Record<keyof BodyComposition, string>> = {};
    for (const f of BODY_EXAM_FIELDS[editing.exam]) {
      const n = editing[f.key];
      if (n != null) v[f.key] = String(n).replace(".", ",");
    }
    setValues(v);
  }, [editing]);

  const taken = logs?.find((l) => l.date === date && l._id !== id);

  /** Peso digitado: a roleta acompanha a cada número válido. */
  const typeWeight = (text: string) => {
    setWeightText(text);
    const n = parseNumber(text);
    if (n != null && n >= WEIGHT_MIN && n < WEIGHT_MAX) setWeight(Math.round(n * 10) / 10);
  };

  const choosePhoto = async (pose: BodyPose, source: "camera" | "library") => {
    setPhotoMenu(null);
    // Deixa o painel fechar antes de abrir a câmera ou a galeria.
    await new Promise((r) => setTimeout(r, 300));
    try {
      const uri = await pickPhoto(source);
      if (!uri) return;
      setPhotos((p) => ({ ...p, [pose]: { localUri: uri, uploading: true } }));
      const photoId = await uploadPhoto(uri, token);
      setPhotos((p) => (p[pose]?.localUri === uri ? { ...p, [pose]: { id: photoId, localUri: uri } } : p));
    } catch (e) {
      setPhotos((p) => ({ ...p, [pose]: undefined }));
      toast({ message: e instanceof Error ? e.message : "Não foi possível usar a foto." });
    }
  };

  const fields = BODY_EXAM_FIELDS[exam];
  const uploading = Object.values(photos).some((p) => p?.uploading);

  const save = async () => {
    setError(null);
    if (taken) return setError(`Já existe um registro em ${brDate(date)}. Abra o registro para editar.`);
    const composition: BodyComposition = {};
    for (const f of fields) {
      const text = values[f.key];
      if (!text?.trim()) continue;
      const n = parseNumber(text);
      if (n == null) return setError(`${f.label}: número inválido`);
      composition[f.key] = n;
    }
    const valuesError = bodyValuesError(exam, composition);
    if (valuesError) return setError(valuesError);
    const body = {
      date,
      weightKg: weight,
      exam,
      ...composition,
      photos: BODY_POSES.flatMap((p) => (photos[p.value]?.id ? [{ id: photos[p.value]!.id!, pose: p.value }] : [])),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    setBusy(true);
    try {
      const r = id
        ? await call<{ log: BodyLog }>(`/api/body/${id}`, { method: "PUT", body })
        : await call<{ log: BodyLog }>("/api/body", { body });
      upsert(r.log);
      toast({ message: id ? "Registro atualizado" : "Registro salvo" });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  };

  if (id && !editing) {
    return (
      <SafeAreaView style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.background }}>
        <ActivityIndicator color={c.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Voltar" style={s.back}>
          <Icon name="chevronLeft" size={24} color={c.textMuted} />
        </Pressable>
        <Text style={s.title} accessibilityRole="header">
          {id ? "Editar registro" : "Novo registro"}
        </Text>
        <Pressable onPress={() => setCalendar(true)} accessibilityRole="button" accessibilityLabel={`Data do registro: ${brDate(date)}`} style={s.dateBtn}>
          <Text style={{ fontSize: 14, color: c.text }}>{brDate(date)} ▾</Text>
        </Pressable>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
        {taken && (
          <Pressable onPress={() => router.replace({ pathname: "/body/[id]", params: { id: taken._id } })} style={s.warning} accessibilityRole="button">
            <Text style={{ color: c.warning, fontSize: 13 }}>Já existe um registro em {brDate(date)}. Toque para abrir.</Text>
          </Pressable>
        )}

        <View style={s.card}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={s.label}>Peso</Text>
            {typing ? (
              <TextInput
                ref={weightInput}
                value={weightText}
                onChangeText={typeWeight}
                onBlur={() => setTyping(false)}
                onSubmitEditing={() => setTyping(false)}
                keyboardType="decimal-pad"
                autoFocus
                placeholder={kg(weight)}
                placeholderTextColor={c.textSubtle}
                accessibilityLabel="Campo de peso"
                style={s.weightInput}
              />
            ) : (
              <Pressable
                onPress={() => {
                  setWeightText("");
                  setTyping(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Digitar peso"
                style={s.typeBtn}
              >
                <Text style={{ color: c.primary, fontSize: 14, fontWeight: "600" }}>Digitar</Text>
              </Pressable>
            )}
          </View>
          <WeightWheel value={weight} onChange={setWeight} />
        </View>

        <View style={s.card}>
          <Text style={s.label}>Fotos (opcional)</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {BODY_POSES.map((p) => {
              const slot = photos[p.value];
              return (
                <Pressable
                  key={p.value}
                  onPress={() => setPhotoMenu(p.value)}
                  accessibilityRole="button"
                  accessibilityLabel={POSE_A11Y[p.value]}
                  style={[s.slot, !slot && s.slotEmpty]}
                >
                  {slot ? (
                    <>
                      <BodyPhoto id={slot.id} localUri={slot.localUri} style={StyleSheet.absoluteFill} />
                      {slot.uploading && <ActivityIndicator color={c.onPrimary} style={StyleSheet.absoluteFill} />}
                      <Text style={s.slotTag}>{p.label}</Text>
                    </>
                  ) : (
                    <Text style={{ fontSize: 12, color: c.textMuted }}>+ {p.label}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
          <Text style={s.hint}>Fotos ficam privadas, só na sua conta.</Text>
        </View>

        <View style={s.card}>
          <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>Exame de composição (opcional)</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {BODY_EXAMS.map((e) => (
              <Chip key={e.value} label={e.label} selected={exam === e.value} onPress={() => setExam(e.value)} />
            ))}
          </View>
          {fields.length > 0 && (
            <View style={s.grid}>
              {fields.map((f) => (
                <View key={f.key} style={s.field}>
                  <View style={{ flexDirection: "row", alignItems: "center", minHeight: 28 }}>
                    <Text style={s.fieldLabel}>{f.label}</Text>
                    {f.info && <InfoTip label={`Sobre ${f.label.toLowerCase()}`} text={f.info} />}
                  </View>
                  <View style={s.fieldBox}>
                    <TextInput
                      value={values[f.key] ?? ""}
                      onChangeText={(t) => setValues((v) => ({ ...v, [f.key]: t }))}
                      keyboardType={f.integer ? "number-pad" : "decimal-pad"}
                      selectTextOnFocus
                      placeholder="—"
                      placeholderTextColor={c.textSubtle}
                      accessibilityLabel={`Campo: ${f.label}`}
                      style={s.fieldInput}
                    />
                    <Text style={{ color: c.textMuted, fontSize: 13 }}>{f.unit}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}
          <Text style={s.hint}>
            {exam === "weight" ? "Fez bioimpedância ou DEXA? Escolha o exame para anotar BF, massa magra e outros valores." : "Preencha só o que o laudo trouxer."}
          </Text>
        </View>

        <View style={s.card}>
          <Text style={s.label}>Observação (opcional)</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={2000}
            placeholder="Ex.: medido em jejum, de manhã."
            placeholderTextColor={c.textSubtle}
            accessibilityLabel="Campo de observação"
            style={s.note}
          />
        </View>
        {error && <Text style={{ color: c.negative, fontSize: 14 }}>{error}</Text>}
        <KeyboardSpacer />
      </ScrollView>

      <View style={s.footer}>
        <Button label={uploading ? "Enviando foto…" : "Salvar registro"} onPress={() => void save()} busy={busy} disabled={uploading} />
      </View>

      <CalendarSheet
        visible={calendar}
        value={date}
        title="Data do registro"
        confirmLabel="Usar esta data"
        onClose={() => setCalendar(false)}
        onPick={(d) => {
          setDate(d);
          setCalendar(false);
        }}
      />
      <Sheet visible={photoMenu != null} onClose={() => setPhotoMenu(null)} title={photoMenu ? POSE_A11Y[photoMenu] : undefined}>
        <Button kind="secondary" label="Tirar foto" onPress={() => photoMenu && void choosePhoto(photoMenu, "camera")} />
        <View style={{ height: 8 }} />
        <Button kind="secondary" label="Escolher da galeria" onPress={() => photoMenu && void choosePhoto(photoMenu, "library")} />
        {photoMenu && photos[photoMenu] && (
          <>
            <View style={{ height: 8 }} />
            <Button
              kind="danger"
              label="Remover foto"
              onPress={() => {
                setPhotos((p) => ({ ...p, [photoMenu]: undefined }));
                setPhotoMenu(null);
              }}
            />
          </>
        )}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, backgroundColor: c.surface },
    back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    title: { flex: 1, fontSize: 17, fontWeight: "700", color: c.text },
    dateBtn: { minHeight: 44, paddingHorizontal: 8, justifyContent: "center" },
    body: { padding: 12, gap: 10 },
    warning: { backgroundColor: c.warningSoft, borderRadius: 12, padding: 12 },
    card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 14, gap: 10 },
    label: { fontSize: 12, fontWeight: "600", color: c.textMuted },
    typeBtn: { minHeight: 44, minWidth: 44, paddingHorizontal: 8, justifyContent: "center", alignItems: "flex-end" },
    weightInput: { minWidth: 110, minHeight: 44, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, fontSize: 18, color: c.text, textAlign: "right" },
    slot: { flex: 1, aspectRatio: 1, borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceAlt },
    slotEmpty: { borderWidth: 1, borderStyle: "dashed", borderColor: c.borderStrong },
    slotTag: { position: "absolute", bottom: 4, fontSize: 11, color: "#FFFFFF", backgroundColor: "rgba(0,0,0,0.45)", paddingHorizontal: 6, borderRadius: 6, overflow: "hidden" },
    hint: { fontSize: 12, lineHeight: 18, color: c.textMuted },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    field: { width: "48%", gap: 2 },
    fieldLabel: { fontSize: 11, color: c.textMuted, flexShrink: 1 },
    fieldBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, minHeight: 44, paddingHorizontal: 10, gap: 4 },
    fieldInput: { flex: 1, fontSize: 15, color: c.text, paddingVertical: 8 },
    note: { minHeight: 72, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, padding: 10, fontSize: 14, color: c.text, textAlignVertical: "top" },
    footer: { padding: 12, paddingHorizontal: 16, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border },
  });
