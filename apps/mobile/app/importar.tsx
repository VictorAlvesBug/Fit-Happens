import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { CSV_FILENAMES, type ImportPreview, type ImportResult, type ImportRowStatus, type User } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { getImportDraft, setImportDraft, shareCsv } from "@/dataFiles";
import { useDiary } from "@/diary";
import { fmt } from "@/format";
import { usePalette, type Palette } from "@/theme";
import { Button, Chip, Icon, Tag, useToast } from "@/ui";

/**
 * 20a. Conferir importação: antes de gravar, mostra o que a API entendeu de
 * cada linha (prontas, com aviso, com erro), os avisos que pedem decisão e o
 * que vai ser criado. Linhas com erro ficam de fora (e podem ser baixadas).
 */

const STATUS: { value: ImportRowStatus; label: string; one: string; tag: string; tone: "positive" | "warning" | "negative" }[] = [
  { value: "ok", label: "prontas", one: "pronta", tag: "Pronta", tone: "positive" },
  { value: "warning", label: "com aviso", one: "com aviso", tag: "Aviso", tone: "warning" },
  { value: "error", label: "com erro", one: "com erro", tag: "Erro", tone: "negative" },
];
const MAX_SHOWN = 200;

export default function ImportarScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { call, setUser } = useAuth();
  const { entriesByDate, load } = useDiary();
  const toast = useToast();
  const [draft] = useState(getImportDraft);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<ImportRowStatus | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchPreview = useCallback(
    async (next: Record<string, string>) => {
      if (!draft) return;
      try {
        const r = await call<{ preview: ImportPreview }>("/api/data/import", { body: { kind: draft.kind, csv: draft.csv, dryRun: true, choices: next } });
        setPreview(r.preview);
        setError(null);
        setFilter((f) => f ?? (r.preview.counts.warning ? "warning" : r.preview.counts.error ? "error" : "ok"));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Não foi possível ler o arquivo.");
      }
    },
    [call, draft],
  );

  useEffect(() => {
    void fetchPreview({});
  }, [fetchPreview]);

  const choose = (id: string, value: string) => {
    const next = { ...choices, [id]: value };
    setChoices(next);
    void fetchPreview(next);
  };

  const confirm = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const r = await call<{ result: ImportResult }>("/api/data/import", { body: { kind: draft.kind, csv: draft.csv, dryRun: false, choices } });
      if (draft.kind === "entries") {
        // Refeições novas e os dias já abertos no Diário.
        const me = await call<{ user: User }>("/api/me");
        setUser(me.user);
        await Promise.all(Object.keys(entriesByDate).map((d) => load(d, true)));
      }
      setImportDraft(null);
      toast({ message: r.result.summary, duration: 6000 });
      router.back();
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : "Não foi possível importar. Tente de novo.", kind: "error" });
    } finally {
      setSaving(false);
    }
  };

  const downloadErrors = () => {
    if (!preview?.errorCsv || !draft) return;
    shareCsv(CSV_FILENAMES[draft.kind].replace(".csv", "-erros.csv"), preview.errorCsv, "Linhas com erro").catch((e: unknown) =>
      toast({ message: e instanceof Error ? e.message : "Não foi possível gerar o arquivo.", kind: "error" }),
    );
  };

  const rows = preview?.rows.filter((r) => r.status === filter) ?? [];
  const current = STATUS.find((x) => x.value === filter);

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
      <View style={s.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Voltar" style={s.back}>
          <Icon name="chevronLeft" size={24} color={c.textMuted} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.title} accessibilityRole="header">
            Conferir importação
          </Text>
          {draft && (
            <Text style={s.sub} numberOfLines={1}>
              {draft.filename}
              {preview ? ` · ${fmt(preview.totalRows, 0)} ${preview.totalRows === 1 ? "linha" : "linhas"}` : ""}
            </Text>
          )}
        </View>
      </View>

      {!draft ? (
        <View style={s.center}>
          <Text style={s.muted}>Nenhum arquivo escolhido.</Text>
          <Button label="Voltar" kind="secondary" onPress={() => router.back()} />
        </View>
      ) : error ? (
        <View style={s.center}>
          <Text style={[s.muted, { color: c.negative }]}>{error}</Text>
          <Button label="Escolher outro arquivo" kind="secondary" onPress={() => router.back()} />
        </View>
      ) : !preview ? (
        <View style={s.center}>
          <ActivityIndicator color={c.primary} size="large" />
          <Text style={s.muted}>Lendo o arquivo…</Text>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {STATUS.map((st) => {
                const n = preview.counts[st.value];
                const on = filter === st.value;
                const color = st.value === "ok" ? c.positive : st.value === "warning" ? c.warning : c.negative;
                return (
                  <Pressable
                    key={st.value}
                    onPress={() => setFilter(st.value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${n} ${n === 1 ? st.one : st.label}`}
                    style={[s.counter, on && { borderColor: c.primary, borderWidth: 2 }]}
                  >
                    <Text style={[s.counterValue, { color }]}>{fmt(n, 0)}</Text>
                    <Text style={s.counterLabel}>{st.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.hint}>Mostrando: {current?.label} (toque nos números para filtrar)</Text>

            {preview.decisions.map((d) => {
              const value = choices[d.id] ?? d.default;
              return (
                <View key={d.id} style={[s.card, { borderColor: c.warning }]}>
                  <View style={s.cardTop}>
                    <Tag label="Decisão" tone="warning" />
                    <Text style={s.line}>
                      {d.lines.length === 1 ? "Linha" : "Linhas"} {d.lines.slice(0, 5).join(", ")}
                      {d.lines.length > 5 ? "…" : ""}
                    </Text>
                  </View>
                  <Text style={s.cardTitle}>{d.title}</Text>
                  <Text style={s.cardText}>{d.message}</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                    {d.options.map((o) => (
                      <Chip key={o.value} label={o.label} selected={value === o.value} onPress={() => choose(d.id, o.value)} />
                    ))}
                  </View>
                </View>
              );
            })}

            {preview.ignoredColumns.length > 0 && (
              <Text style={s.hint}>Colunas ignoradas: {preview.ignoredColumns.join(", ")}</Text>
            )}

            {rows.length === 0 && <Text style={[s.hint, { textAlign: "center", paddingVertical: 12 }]}>Nenhuma linha {current?.one}.</Text>}
            {rows.slice(0, MAX_SHOWN).map((r) => {
              const st = STATUS.find((x) => x.value === r.status)!;
              return (
                <View key={r.line} style={s.card}>
                  <View style={s.cardTop}>
                    <Tag label={st.tag} tone={st.tone} />
                    <Text style={s.line}>Linha {r.line}</Text>
                  </View>
                  <Text style={s.cardTitle}>{r.label}</Text>
                  {r.messages.map((m, i) => (
                    <Text key={i} style={s.cardText}>
                      {m}
                    </Text>
                  ))}
                  {r.status === "error" && <Text style={s.cardText}>Esta linha fica de fora.</Text>}
                </View>
              );
            })}
            {(rows.length > MAX_SHOWN || (filter === "ok" && preview.truncated)) && (
              <Text style={s.hint}>E mais {fmt(preview.counts[filter!] - Math.min(rows.length, MAX_SHOWN), 0)} linhas.</Text>
            )}

            <View style={[s.card, { backgroundColor: c.primarySoft, borderColor: c.primarySoft }]}>
              <Text style={[s.cardText, { color: c.text }]}>{preview.summary}</Text>
            </View>
          </ScrollView>
          <View style={s.footer}>
            <Button
              label={preview.importable ? `Importar ${fmt(preview.importable, 0)} ${preview.importable === 1 ? "linha" : "linhas"}` : "Nada para importar"}
              onPress={() => void confirm()}
              busy={saving}
              disabled={!preview.importable}
            />
            {preview.errorCsv && (
              <Button
                label={`Baixar ${preview.counts.error === 1 ? "a linha" : `as ${fmt(preview.counts.error, 0)} linhas`} com erro (CSV)`}
                kind="link"
                onPress={downloadErrors}
              />
            )}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, backgroundColor: c.surface },
    back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
    title: { fontSize: 17, fontWeight: "700", color: c.text },
    sub: { fontSize: 12, color: c.textMuted },
    center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
    muted: { fontSize: 14, color: c.textMuted, textAlign: "center" },
    counter: {
      flex: 1,
      minHeight: 64,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.surface,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 8,
    },
    counterValue: { fontSize: 20, fontWeight: "700" },
    counterLabel: { fontSize: 12, color: c.textMuted },
    hint: { fontSize: 12, color: c.textMuted },
    card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 12, gap: 4 },
    cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    line: { fontSize: 12, color: c.textSubtle },
    cardTitle: { fontSize: 14, fontWeight: "600", color: c.text },
    cardText: { fontSize: 13, color: c.textMuted, lineHeight: 19 },
    footer: { padding: 12, gap: 4, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border },
  });
