import { confirmDiscard, useDiscardGuard } from "@/useDiscardGuard";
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
  CUSTOM_METRIC_MAX,
  CUSTOM_POSE_MAX,
  POSE_LABEL_MAX,
  activePoses,
  poseName,
  CUSTOM_VALUE_MAX,
  CUSTOM_VALUE_MIN,
  WEIGHT_MAX,
  WEIGHT_MIN,
  bodyValuesError,
  type BodyComposition,
  type BodyExam,
  type BodyLog,
  type BodyMetricDef,
  type BodyPose,
  type BodyPoseDef,
} from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { kg, parseNumber, pickPhoto, photoUrl, shrinkPhoto, uploadPhoto, useBodyLogs } from "@/body";
import { takePhotoInApp } from "@/cameraRef";
import { PhotoViewer } from "@/components/PhotoViewer";
import { BodyPhoto } from "@/components/BodyPhoto";
import { CalendarSheet } from "@/components/DiarySheets";
import { LongText } from "@/components/ItemForm";
import { WeightWheel } from "@/components/WeightWheel";
import { brDate, todayISO } from "@/format";
import { useUpdateSettings } from "@/settings";
import { usePalette, type Palette } from "@/theme";
import { anchorFromEvent, Button, Chip, Icon, InfoTip, Sheet, KeyboardSpacer, useToast, type Anchor } from "@/ui";

/**
 * Novo registro corporal (ou edição, com ?id=). O caminho mais comum é rápido:
 * a roleta já abre no último peso, e é só ajustar e salvar. Fotos e exame são opcionais.
 */

interface PhotoSlot {
  id?: string;
  localUri?: string;
  uploading?: boolean;
}

const FIXED_A11Y: Record<string, string> = { front: "Foto de frente", side: "Foto de lado", back: "Foto de costas" };
const poseA11y = (pose: BodyPose, label: string) => FIXED_A11Y[pose] ?? `Foto de ${label.toLowerCase()}`;

export default function NewBodyLogScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { call, token, user } = useAuth();
  const toast = useToast();
  const { logs, upsert } = useBodyLogs();
  const updateSettings = useUpdateSettings();
  const defs: BodyMetricDef[] = user?.settings.bodyMetrics ?? [];
  const editing = id ? logs?.find((l) => l._id === id) : undefined;
  const poseDefs: BodyPoseDef[] = user?.settings.bodyPoses ?? [];
  // As 3 fixas, as criadas e, ao editar, as excluídas que ainda têm foto neste registro.
  const poseList = [
    ...activePoses(poseDefs),
    ...poseDefs.filter((d) => d.archived && editing?.photos?.some((p) => p.pose === d.id)).map((d) => ({ value: d.id, label: d.label, custom: true })),
  ];
  const poseLabelOf = (pose: BodyPose) => poseName(poseDefs, pose) || "Pose";
  const activeCount = poseDefs.filter((d) => !d.archived).length;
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
  const customText = (log?: BodyLog) => Object.fromEntries(Object.entries(log?.custom ?? {}).map(([k, v]) => [k, String(v).replace(".", ",")]));
  const [custom, setCustom] = useState<Record<string, string>>(() => customText(editing));
  // null: painel fechado; { def: undefined }: nova medida; { def }: editar medida.
  const [metricSheet, setMetricSheet] = useState<{ def?: BodyMetricDef } | null>(null);
  const [metricName, setMetricName] = useState("");
  const [metricUnit, setMetricUnit] = useState("");
  const [metricValue, setMetricValue] = useState("");
  const [metricError, setMetricError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Partial<Record<BodyPose, PhotoSlot>>>(() =>
    Object.fromEntries((editing?.photos ?? []).map((p) => [p.pose, { id: p.id }])),
  );
  const [note, setNote] = useState(editing?.note ?? "");
  const [calendar, setCalendar] = useState(false);
  const [photoMenu, setPhotoMenu] = useState<BodyPose | null>(null);
  const [bigPhoto, setBigPhoto] = useState<{ uri: string; isPrivate: boolean } | null>(null);
  const [photoAnchor, setPhotoAnchor] = useState<Anchor | null>(null);
  // null: fechado; { def: undefined }: nova pose; { def }: renomear.
  const [poseSheet, setPoseSheet] = useState<{ def?: BodyPoseDef } | null>(null);
  const [poseText, setPoseText] = useState("");
  const [poseError, setPoseError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const weightInput = useRef<RNTextInput>(null);

  // Alterações não salvas: compara o formulário com o registro aberto (ou com o registro vazio).
  const formKey = (f: { date: string; weight: number; exam: string; values: Record<string, string | undefined>; custom: Record<string, string>; photos: (string | undefined)[]; note: string }) => {
    const clean = (o: Record<string, string | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v.trim() !== "").sort(([a], [b]) => a.localeCompare(b)));
    return JSON.stringify({ ...f, values: clean(f.values), custom: clean(f.custom), note: f.note.trim() });
  };
  const textOf = (n: number | undefined) => (n == null ? undefined : String(n).replace(".", ","));
  const baselineKey = editing
    ? formKey({
        date: editing.date,
        weight: editing.weightKg,
        exam: editing.exam,
        values: Object.fromEntries(BODY_EXAM_FIELDS[editing.exam].map((f) => [f.key, textOf(editing[f.key] as number | undefined)])),
        custom: customText(editing),
        photos: poseList.map((p) => editing.photos?.find((x) => x.pose === p.value)?.id),
        note: editing.note ?? "",
      })
    : formKey({ date: todayISO(), weight: Math.round(lastWeight * 10) / 10, exam: "weight", values: {}, custom: {}, photos: poseList.map(() => undefined), note: "" });
  const currentKey = formKey({
    date,
    weight,
    exam,
    values: values as Record<string, string | undefined>,
    custom,
    photos: poseList.map((p) => photos[p.value]?.id ?? photos[p.value]?.localUri),
    note,
  });
  const metricDef = metricSheet?.def;
  const metricDirty = metricSheet
    ? metricDef
      ? metricName.trim() !== metricDef.label || metricUnit.trim() !== (metricDef.unit ?? "") || metricValue.trim() !== ""
      : !!(metricName.trim() || metricUnit.trim() || metricValue.trim())
    : false;
  const closeMetricSheet = () => (metricDirty ? confirmDiscard(() => setMetricSheet(null)) : setMetricSheet(null));
  const loaded = !id || !!editing;
  const allowLeaving = useDiscardGuard(loaded && currentKey !== baselineKey);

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
    setCustom(customText(editing));
  }, [editing]);

  // Novo registro aberto antes da lista carregar: o peso acompanha o último registro enquanto não foi mexido.
  const appliedWeight = useRef(weight);
  useEffect(() => {
    if (id) return;
    const next = Math.round(lastWeight * 10) / 10;
    if (weight === appliedWeight.current && weight !== next) setWeight(next);
    appliedWeight.current = next;
  }, [id, lastWeight, weight]);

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
      let uri: string | null;
      if (source === "camera") {
        // Câmera do app, com a foto de referência da mesma pose por cima.
        const raw = await takePhotoInApp(pose);
        uri = raw ? await shrinkPhoto(raw.uri, raw.width, raw.height) : null;
      } else {
        uri = await pickPhoto(source);
      }
      if (!uri) return;
      setPhotos((p) => ({ ...p, [pose]: { localUri: uri, uploading: true } }));
      const photoId = await uploadPhoto(uri, token);
      setPhotos((p) => (p[pose]?.localUri === uri ? { ...p, [pose]: { id: photoId, localUri: uri } } : p));
    } catch (e) {
      setPhotos((p) => ({ ...p, [pose]: undefined }));
      toast({ message: e instanceof Error ? e.message : "Não foi possível usar a foto.", kind: "error" });
    }
  };

  const openPose = (def?: BodyPoseDef) => {
    setPoseText(def?.label ?? "");
    setPoseError(null);
    setPoseSheet({ def });
  };

  /** Cria (ou renomeia) a pose. Ao criar, `thenShoot` já abre a câmera nela. */
  const savePose = async (thenShoot: boolean) => {
    const label = poseText.trim();
    const editingDef = poseSheet?.def;
    if (!label) return setPoseError("Dê um nome para a pose.");
    const taken = [...BODY_POSES.map((p) => p.label), ...poseDefs.filter((d) => !d.archived && d.id !== editingDef?.id).map((d) => d.label)];
    if (taken.some((n) => n.toLowerCase() === label.toLowerCase())) return setPoseError("Já existe uma pose com esse nome.");
    if (!editingDef && activeCount >= CUSTOM_POSE_MAX) return setPoseError(`Você já tem ${CUSTOM_POSE_MAX} poses criadas.`);
    const newId = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const next = editingDef ? poseDefs.map((d) => (d.id === editingDef.id ? { ...d, label } : d)) : [...poseDefs, { id: newId, label }];
    try {
      await updateSettings({ bodyPoses: next });
      setPoseSheet(null);
      if (!editingDef && thenShoot) void choosePhoto(newId, "camera");
    } catch (e) {
      setPoseError(e instanceof Error ? e.message : "Não foi possível salvar a pose.");
    }
  };

  /** Exclui a pose; se já tem foto em algum registro, ela fica guardada (some só dos novos registros). */
  const removePose = async (def: BodyPoseDef) => {
    const hasPhotos = (logs ?? []).some((l) => l.photos?.some((p) => p.pose === def.id));
    try {
      await updateSettings({ bodyPoses: hasPhotos ? poseDefs.map((d) => (d.id === def.id ? { ...d, archived: true } : d)) : poseDefs.filter((d) => d.id !== def.id) });
      setPhotos((p) => ({ ...p, [def.id]: undefined }));
      setPoseSheet(null);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Não foi possível excluir a pose.";
      setPoseError(message);
      toast({ message });
    }
  };

  const openMetric = (def?: BodyMetricDef) => {
    setMetricName(def?.label ?? "");
    setMetricUnit(def?.unit ?? "");
    setMetricValue("");
    setMetricError(null);
    setMetricSheet({ def });
  };

  const saveMetric = async () => {
    const label = metricName.trim();
    const unit = metricUnit.trim();
    if (!label) return setMetricError("Dê um nome para a medida.");
    const editingDef = metricSheet?.def;
    if (defs.some((d) => d.id !== editingDef?.id && d.label.toLowerCase() === label.toLowerCase())) return setMetricError("Já existe uma medida com esse nome.");
    // Medida nova: o valor deste registro vai junto (nome, valor e unidade opcional de uma vez).
    const newId = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    let value: number | null = null;
    if (!editingDef && metricValue.trim()) {
      value = parseNumber(metricValue);
      if (value == null || value < CUSTOM_VALUE_MIN || value > CUSTOM_VALUE_MAX) return setMetricError(`Valor: use um número de ${CUSTOM_VALUE_MIN} a ${CUSTOM_VALUE_MAX}.`);
    }
    const next = editingDef
      ? defs.map((d) => (d.id === editingDef.id ? { ...d, label, unit } : d))
      : [...defs, { id: newId, label, unit }];
    try {
      await updateSettings({ bodyMetrics: next });
      if (!editingDef && value != null) setCustom((v) => ({ ...v, [newId]: metricValue.trim() }));
      setMetricSheet(null);
    } catch (e) {
      setMetricError(e instanceof Error ? e.message : "Não foi possível salvar a medida.");
    }
  };

  const removeMetric = async () => {
    const editingDef = metricSheet?.def;
    if (!editingDef) return;
    try {
      await updateSettings({ bodyMetrics: defs.filter((d) => d.id !== editingDef.id) });
      setCustom((v) => Object.fromEntries(Object.entries(v).filter(([k]) => k !== editingDef.id)));
      setMetricSheet(null);
    } catch (e) {
      setMetricError(e instanceof Error ? e.message : "Não foi possível remover a medida.");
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
    const customValues: Record<string, number> = {};
    for (const d of defs) {
      const text = custom[d.id];
      if (!text?.trim()) continue;
      const n = parseNumber(text);
      if (n == null || n < CUSTOM_VALUE_MIN || n > CUSTOM_VALUE_MAX) return setError(`${d.label}: use um valor de ${CUSTOM_VALUE_MIN} a ${CUSTOM_VALUE_MAX}`);
      customValues[d.id] = n;
    }
    const body = {
      date,
      weightKg: weight,
      exam,
      ...composition,
      ...(Object.keys(customValues).length ? { custom: customValues } : {}),
      photos: poseList.flatMap((p) => (photos[p.value]?.id ? [{ id: photos[p.value]!.id!, pose: p.value }] : [])),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    setBusy(true);
    try {
      const r = id
        ? await call<{ log: BodyLog }>(`/api/body/${id}`, { method: "PUT", body })
        : await call<{ log: BodyLog }>("/api/body", { body });
      upsert(r.log);
      toast({ message: id ? "Registro atualizado" : "Registro salvo" });
      allowLeaving();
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
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {poseList.map((p) => {
              const slot = photos[p.value];
              return (
                <Pressable
                  key={p.value}
                  onPress={(e) => {
                    setPhotoAnchor(anchorFromEvent(e));
                    setPhotoMenu(p.value);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={poseA11y(p.value, p.label)}
                  style={[s.slot, !slot && s.slotEmpty]}
                >
                  {slot ? (
                    <>
                      <BodyPhoto id={slot.id} localUri={slot.localUri} style={StyleSheet.absoluteFill} />
                      {slot.uploading && <ActivityIndicator color={c.onPrimary} style={StyleSheet.absoluteFill} />}
                      <Text style={s.slotTag}>{p.label}</Text>
                    </>
                  ) : (
                    <Text style={{ fontSize: 12, color: c.textMuted, textAlign: "center" }}>+ {p.label}</Text>
                  )}
                </Pressable>
              );
            })}
            {activeCount < CUSTOM_POSE_MAX && (
              <Pressable onPress={() => openPose()} accessibilityRole="button" accessibilityLabel="Nova pose" style={[s.slot, s.slotEmpty, { borderColor: c.primary }]}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: c.primary, textAlign: "center" }}>+ Nova pose</Text>
              </Pressable>
            )}
          </ScrollView>
          <Text style={s.hint}>Frente, Lado e Costas são fixas. Crie outras poses, como Bíceps ou Abdômen, e use nos próximos registros. Fotos ficam privadas, só na sua conta.</Text>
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
          <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>Outras medidas (opcional)</Text>
          {defs.length > 0 && (
            <View style={s.grid}>
              {defs.map((d) => (
                <View key={d.id} style={s.field}>
                  <Pressable onPress={() => openMetric(d)} accessibilityRole="button" accessibilityLabel={`Editar medida ${d.label}`} style={{ minHeight: 28, justifyContent: "center" }}>
                    <Text style={s.fieldLabel}>{d.label} ✎</Text>
                  </Pressable>
                  <View style={s.fieldBox}>
                    <TextInput
                      value={custom[d.id] ?? ""}
                      onChangeText={(t) => setCustom((v) => ({ ...v, [d.id]: t }))}
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      placeholder="—"
                      placeholderTextColor={c.textSubtle}
                      accessibilityLabel={`Medida: ${d.label}`}
                      style={s.fieldInput}
                    />
                    {!!d.unit && <Text style={{ color: c.textMuted, fontSize: 13 }}>{d.unit}</Text>}
                  </View>
                </View>
              ))}
            </View>
          )}
          {defs.length < CUSTOM_METRIC_MAX && <Button kind="secondary" label="+ Nova medida" onPress={() => openMetric()} />}
          <Text style={s.hint}>Cintura, abdômen, braço, coxa… crie a medida uma vez (nome, valor e unidade opcional); nos próximos registros a unidade já vem fixa e você só preenche o valor.</Text>
        </View>

        <View style={s.card}>
          <Text style={s.label}>Observação (opcional)</Text>
          <LongText
            a11y="Campo de observação"
            title="Observação"
            value={note}
            onChangeText={setNote}
            maxLength={2000}
            markdown
            placeholder="Ex.: medido em jejum, de manhã."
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
      <Sheet visible={metricSheet != null} onClose={closeMetricSheet} title={metricSheet?.def ? "Editar medida" : "Nova medida"}>
        <Text style={s.fieldLabel}>Nome</Text>
        <TextInput
          value={metricName}
          onChangeText={setMetricName}
          maxLength={30}
          placeholder="Ex.: Circunferência do abdômen"
          placeholderTextColor={c.textSubtle}
          accessibilityLabel="Nome da medida"
          style={s.sheetInput}
        />
        {!metricSheet?.def && (
          <>
            <View style={{ height: 8 }} />
            <Text style={s.fieldLabel}>Valor</Text>
            <TextInput
              value={metricValue}
              onChangeText={setMetricValue}
              keyboardType="decimal-pad"
              placeholder="Ex.: 84,5"
              placeholderTextColor={c.textSubtle}
              accessibilityLabel="Valor da medida"
              style={s.sheetInput}
            />
          </>
        )}
        <View style={{ height: 8 }} />
        <Text style={s.fieldLabel}>Unidade (opcional)</Text>
        <TextInput
          value={metricUnit}
          onChangeText={setMetricUnit}
          maxLength={10}
          placeholder="Ex.: cm"
          placeholderTextColor={c.textSubtle}
          accessibilityLabel="Unidade da medida"
          style={s.sheetInput}
        />
        {metricError && <Text style={{ color: c.negative, fontSize: 13, marginTop: 6 }}>{metricError}</Text>}
        <View style={{ height: 10 }} />
        <Button label="Salvar medida" onPress={() => void saveMetric()} />
        {metricSheet?.def && (
          <>
            <View style={{ height: 8 }} />
            <Button kind="danger" label="Remover medida" onPress={() => void removeMetric()} />
            <Text style={s.hint}>Os valores já registrados ficam guardados, mas deixam de aparecer.</Text>
          </>
        )}
      </Sheet>
      <Sheet visible={poseSheet != null} onClose={() => setPoseSheet(null)} title={poseSheet?.def ? "Pose" : "Nova pose"}>
        <TextInput
          value={poseText}
          onChangeText={setPoseText}
          maxLength={POSE_LABEL_MAX}
          placeholder="Ex.: Bíceps"
          placeholderTextColor={c.textSubtle}
          accessibilityLabel="Nome da pose"
          style={s.sheetInput}
        />
        <Text style={s.hint}>Até {CUSTOM_POSE_MAX} poses criadas. O nome aparece na câmera, na comparação e no registro.</Text>
        {poseError && <Text style={{ color: c.negative, fontSize: 13, marginTop: 6 }}>{poseError}</Text>}
        <View style={{ height: 10 }} />
        {poseSheet?.def ? (
          <>
            <Button label="Salvar nome" onPress={() => void savePose(false)} />
            <View style={{ height: 8 }} />
            <Button kind="danger" label="Excluir pose" onPress={() => poseSheet?.def && void removePose(poseSheet.def)} />
            <Text style={s.hint}>As fotos já tiradas ficam guardadas e continuam em Comparar. A pose só deixa de aparecer em novos registros.</Text>
          </>
        ) : (
          <>
            <Button label="Criar e tirar foto" onPress={() => void savePose(true)} />
            <View style={{ height: 8 }} />
            <Button kind="secondary" label="Só criar" onPress={() => void savePose(false)} />
          </>
        )}
      </Sheet>
      <Sheet visible={photoMenu != null} onClose={() => setPhotoMenu(null)} anchor={photoAnchor} title={photoMenu ? poseA11y(photoMenu, poseLabelOf(photoMenu)) : undefined}>
        {photoMenu && photos[photoMenu] && (
          <>
            <Button
              kind="secondary"
              label="Ver foto em tamanho grande"
              onPress={() => {
                const ph = photos[photoMenu];
                setPhotoMenu(null);
                if (ph) setBigPhoto(ph.localUri ? { uri: ph.localUri, isPrivate: false } : { uri: photoUrl(ph.id!), isPrivate: true });
              }}
            />
            <View style={{ height: 8 }} />
          </>
        )}
        <Button kind="secondary" label="Tirar foto" onPress={() => photoMenu && void choosePhoto(photoMenu, "camera")} />
        <View style={{ height: 8 }} />
        <Button kind="secondary" label="Escolher da galeria" onPress={() => photoMenu && void choosePhoto(photoMenu, "library")} />
        {photoMenu && poseDefs.some((d) => d.id === photoMenu) && (
          <>
            <View style={{ height: 8 }} />
            <Button
              kind="secondary"
              label="Renomear pose"
              onPress={() => {
                const def = poseDefs.find((d) => d.id === photoMenu);
                setPhotoMenu(null);
                if (def) setTimeout(() => openPose(def), 300);
              }}
            />
            <View style={{ height: 8 }} />
            <Button
              kind="danger"
              label="Excluir pose"
              onPress={() => {
                const def = poseDefs.find((d) => d.id === photoMenu);
                setPhotoMenu(null);
                if (def) void removePose(def);
              }}
            />
          </>
        )}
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
      <PhotoViewer uri={bigPhoto?.uri ?? ""} isPrivate={bigPhoto?.isPrivate} visible={bigPhoto != null} onClose={() => setBigPhoto(null)} label="Foto do registro" />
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
    slot: { width: 96, aspectRatio: 1, borderRadius: 10, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceAlt },
    slotEmpty: { borderWidth: 1, borderStyle: "dashed", borderColor: c.borderStrong },
    slotTag: { position: "absolute", bottom: 4, fontSize: 11, color: "#FFFFFF", backgroundColor: "rgba(0,0,0,0.45)", paddingHorizontal: 6, borderRadius: 6, overflow: "hidden" },
    sheetInput: { minHeight: 44, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, fontSize: 15, color: c.text },
    hint: { fontSize: 12, lineHeight: 18, color: c.textMuted },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    field: { width: "48%", gap: 2 },
    fieldLabel: { fontSize: 11, color: c.textMuted, flexShrink: 1 },
    fieldBox: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, minHeight: 44, paddingHorizontal: 10, gap: 4 },
    fieldInput: { flex: 1, fontSize: 15, color: c.text, paddingVertical: 8 },
    note: { minHeight: 72, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, padding: 10, fontSize: 14, color: c.text, textAlignVertical: "top" },
    footer: { padding: 12, paddingHorizontal: 16, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border },
  });
