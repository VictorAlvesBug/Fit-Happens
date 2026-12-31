import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { router } from "expo-router";
import { CSV_FILENAMES, csvTemplate, type CsvKind } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { pickCsv, saveCsvsToFolder, setImportDraft, shareCsv } from "@/dataFiles";
import { fmt, todayISO } from "@/format";
import { usePalette } from "@/theme";
import { Button, Sheet, useToast } from "@/ui";

/** Painéis de Ajustes e Conta: importar dados, exportar tudo e excluir conta. */

const KINDS: { kind: CsvKind; title: string; desc: string }[] = [
  { kind: "foods", title: "Alimentos", desc: "Um alimento por linha, valores por 100 g e porções." },
  { kind: "recipes", title: "Receitas", desc: "Uma linha por ingrediente, agrupadas pelo nome da receita." },
  {
    kind: "entries",
    title: "Lançamentos",
    desc: "Cada refeição vira uma adição rápida com os macros. A lista de alimentos vai como texto para a nota do dia.",
  },
  { kind: "body", title: "Peso", desc: "Um registro por dia: data (dd/MM/aaaa ou aaaa-mm-dd) e peso em kg. Dias que já têm registro não mudam." },
];

const errorMessage = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** 20. Importar dados: para cada tipo, baixar o template ou escolher o arquivo. */
export function ImportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = usePalette();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const template = async (kind: CsvKind) => {
    setBusy(`t:${kind}`);
    try {
      await shareCsv(CSV_FILENAMES[kind], csvTemplate(kind, todayISO()), "Template para importar");
    } catch (e) {
      toast({ message: errorMessage(e, "Não foi possível gerar o template."), kind: "error" });
    } finally {
      setBusy(null);
    }
  };

  const importFile = async (kind: CsvKind) => {
    setBusy(`i:${kind}`);
    try {
      const file = await pickCsv();
      if (!file) return;
      setImportDraft({ kind, ...file });
      onClose();
      router.push("/importar");
    } catch (e) {
      toast({ message: errorMessage(e, "Não foi possível ler o arquivo."), kind: "error" });
    } finally {
      setBusy(null);
    }
  };

  const button = (primary: boolean) => ({
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: primary ? c.primary : c.surface,
    borderWidth: primary ? 0 : 1,
    borderColor: c.border,
  });

  return (
    <Sheet visible={visible} onClose={onClose} title="Importar dados">
      <Text style={{ fontSize: 13, lineHeight: 20, color: c.textMuted, marginBottom: 8 }}>
        Vindo de outro app? Baixe o modelo, preencha (ou converta sua exportação) e importe. Antes de gravar, o app mostra o que entendeu e as linhas com erro.
      </Text>
      {KINDS.map((k) => (
        <View key={k.kind} style={{ borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 12, gap: 10, marginBottom: 8 }}>
          <View style={{ gap: 2 }}>
            <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>{k.title}</Text>
            <Text style={{ fontSize: 12, color: c.textMuted }}>{k.desc}</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => void template(k.kind)}
              disabled={busy != null}
              accessibilityRole="button"
              accessibilityLabel={`Baixar template de ${k.title}`}
              style={({ pressed }) => [button(false), { opacity: pressed || busy === `t:${k.kind}` ? 0.6 : 1 }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "600", color: c.text }}>Baixar template</Text>
            </Pressable>
            <Pressable
              onPress={() => void importFile(k.kind)}
              disabled={busy != null}
              accessibilityRole="button"
              accessibilityLabel={`Importar ${k.title}`}
              style={({ pressed }) => [button(true), { opacity: pressed || busy === `i:${k.kind}` ? 0.6 : 1 }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "600", color: c.onPrimary }}>Importar</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </Sheet>
  );
}

interface ExportFile {
  kind: CsvKind;
  filename: string;
  rows: number;
  csv: string;
}

const EXPORT_LABEL: Record<CsvKind, string> = { foods: "Alimentos", recipes: "Receitas", entries: "Lançamentos", body: "Peso" };

/** Exportar tudo: gera os CSV e oferece compartilhar cada um ou salvar todos numa pasta. */
export function ExportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = usePalette();
  const { call } = useAuth();
  const toast = useToast();
  const [files, setFiles] = useState<ExportFile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setFiles(null);
    setError(null);
    call<{ files: ExportFile[] }>("/api/data/export")
      .then((r) => setFiles(r.files))
      .catch((e: unknown) => setError(errorMessage(e, "Não foi possível exportar.")));
  }, [visible, call]);

  const share = (f: ExportFile) => shareCsv(f.filename, f.csv).catch((e: unknown) => toast({ message: errorMessage(e, "Não foi possível compartilhar."), kind: "error" }));
  const saveAll = async () => {
    if (!files) return;
    setSaving(true);
    try {
      if (await saveCsvsToFolder(files)) {
        toast({ message: "Os arquivos foram salvos na pasta escolhida." });
        onClose();
      }
    } catch (e) {
      toast({ message: errorMessage(e, "Não foi possível salvar os arquivos."), kind: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Exportar tudo (CSV)">
      <Text style={{ fontSize: 13, lineHeight: 20, color: c.textMuted, marginBottom: 8 }}>
        Seus alimentos, receitas, lançamentos e pesos, no mesmo formato da importação (separador ponto e vírgula, vírgula decimal).
      </Text>
      {error && <Text style={{ color: c.negative, fontSize: 14, marginBottom: 8 }}>{error}</Text>}
      {!files && !error && <Button label="Gerando arquivos…" kind="secondary" busy onPress={() => {}} />}
      {files?.map((f) => (
        <Pressable
          key={f.kind}
          onPress={() => void share(f)}
          accessibilityRole="button"
          accessibilityLabel={`Compartilhar ${f.filename}`}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            minHeight: 56,
            gap: 8,
            borderBottomWidth: 1,
            borderBottomColor: c.surfaceAlt,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 15, color: c.text }}>{f.filename}</Text>
            <Text style={{ fontSize: 12, color: c.textMuted }}>
              {EXPORT_LABEL[f.kind]} · {fmt(f.rows, 0)} {f.rows === 1 ? "linha" : "linhas"}
            </Text>
          </View>
          <Text style={{ fontSize: 14, fontWeight: "600", color: c.primary }}>Compartilhar</Text>
        </Pressable>
      ))}
      {files && <Button label={`Salvar os ${files.length} numa pasta`} onPress={() => void saveAll()} busy={saving} style={{ marginTop: 12 }} />}
    </Sheet>
  );
}

/** Excluir conta: pede para digitar EXCLUIR; depois apaga tudo e volta para o login. */
export function DeleteAccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = usePalette();
  const { call, signOut } = useAuth();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (visible) setText("");
  }, [visible]);
  const confirmed = text.trim().toUpperCase() === "EXCLUIR";

  const remove = async () => {
    setBusy(true);
    try {
      await call("/api/me", { method: "DELETE", body: { confirm: "EXCLUIR" } });
      onClose();
      await signOut();
      toast({ message: "Conta excluída. Seus dados foram apagados." });
    } catch (e) {
      toast({ message: errorMessage(e, "Não foi possível excluir a conta. Tente de novo."), kind: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Excluir conta">
      <Text style={{ fontSize: 14, lineHeight: 21, color: c.text }}>
        Apaga para sempre seus lançamentos, notas, alimentos, receitas, fotos e registros. Não dá para desfazer. Exporte antes se quiser guardar.
      </Text>
      <Text style={{ fontSize: 13, color: c.textMuted, marginTop: 12, marginBottom: 6 }}>Para confirmar, digite EXCLUIR:</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        autoCapitalize="characters"
        autoCorrect={false}
        accessibilityLabel="Digite EXCLUIR"
        placeholder="EXCLUIR"
        placeholderTextColor={c.textSubtle}
        style={{
          minHeight: 48,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 12,
          paddingHorizontal: 12,
          color: c.text,
          fontSize: 16,
          backgroundColor: c.surfaceAlt,
          marginBottom: 12,
        }}
      />
      <Button label="Excluir conta para sempre" kind="danger" onPress={() => void remove()} busy={busy} disabled={!confirmed} />
      <Button label="Cancelar" kind="link" onPress={onClose} />
    </Sheet>
  );
}
