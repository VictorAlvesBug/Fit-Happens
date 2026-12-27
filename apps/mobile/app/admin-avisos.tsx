import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { NOTICE_MAX_CHARS, NOTICE_TITLE_MAX, type AdminNoticeView } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { TextInput } from "@/components/TextInput";
import { usePalette } from "@/theme";
import { Button, Card, Icon, Sheet, useToast } from "@/ui";

/** Administração › Avisos: lista (publicados e rascunhos), botão flutuante "+ Novo aviso" e editor em painel de baixo. */
export default function AdminAvisosScreen() {
  const c = usePalette();
  const { call } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<AdminNoticeView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminNoticeView | "new" | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await call<{ notices: AdminNoticeView[] }>("/api/admin/notices")).notices);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível carregar.");
    }
  }, [call]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: 96 }}>
        {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
        {!items && !error && <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />}
        {items?.length === 0 && <Text style={{ color: c.textMuted, textAlign: "center", paddingVertical: 32 }}>Nenhum aviso ainda. Toque em + Novo aviso.</Text>}
        {items?.map((n) => (
          <Pressable key={n._id} onPress={() => setEditing(n)} accessibilityRole="button" accessibilityLabel={`Editar aviso ${n.title}`}>
            <Card style={{ gap: 2 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: c.text }}>{n.title}</Text>
                <Text style={{ fontSize: 12, fontWeight: "700", color: n.status === "published" ? c.positive : c.warning }}>{n.status === "published" ? "publicado" : "rascunho"}</Text>
              </View>
              <Text style={{ fontSize: 12, color: c.textMuted }}>
                {n.publishedAt ? `${new Date(n.publishedAt).toLocaleDateString("pt-BR")} · ${n.reads} leram` : "não publicado"}
              </Text>
            </Card>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable
        onPress={() => setEditing("new")}
        accessibilityRole="button"
        accessibilityLabel="Novo aviso"
        style={{ position: "absolute", right: 16, bottom: 20, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.primary, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 14, elevation: 6 }}
      >
        <Icon name="plus" size={20} color="#fff" />
        <Text style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>Novo aviso</Text>
      </Pressable>
      <NoticeEditor
        notice={editing}
        onClose={() => setEditing(null)}
        onDone={(msg) => {
          setEditing(null);
          toast({ message: msg });
          void load();
        }}
      />
    </View>
  );
}

function NoticeEditor({ notice, onClose, onDone }: { notice: AdminNoticeView | "new" | null; onClose: () => void; onDone: (msg: string) => void }) {
  const c = usePalette();
  const { call } = useAuth();
  const existing = notice && notice !== "new" ? notice : null;
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"publish" | "delete" | null>(null);
  const [shownFor, setShownFor] = useState<unknown>(null);
  // Carrega os campos quando o painel abre para outro aviso.
  if (notice !== shownFor) {
    setShownFor(notice);
    setTitle(existing?.title ?? "");
    setText(existing?.text ?? "");
    setError(null);
    setConfirm(null);
  }
  const ok = title.trim().length > 0 && text.trim().length > 0 && !busy;
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onDone(msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não deu certo. Tente de novo.");
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };
  const save = (publish: boolean) =>
    run(
      () =>
        existing
          ? call(`/api/admin/notices/${existing._id}`, { method: "PATCH", body: { title: title.trim(), text: text.trim(), publish } })
          : call("/api/admin/notices", { method: "POST", body: { title: title.trim(), text: text.trim(), publish } }),
      publish ? "Aviso publicado." : "Rascunho salvo.",
    );
  const published = existing?.status === "published";
  return (
    <Sheet visible={notice != null} onClose={onClose} title={existing ? "Editar aviso" : "Novo aviso"}>
      {confirm === "publish" ? (
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 14, color: c.text, lineHeight: 20 }}>Publicar agora? Todas as pessoas passam a ver este aviso na aba Avisos.</Text>
          <Button label="Publicar para todos" onPress={() => void save(true)} busy={busy} />
          <Button label="Voltar" kind="secondary" onPress={() => setConfirm(null)} />
        </View>
      ) : confirm === "delete" ? (
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 14, color: c.text, lineHeight: 20 }}>Apagar este aviso? Ele some para todo mundo e não tem volta.</Text>
          <Button label="Apagar aviso" kind="danger" onPress={() => void run(() => call(`/api/admin/notices/${existing!._id}`, { method: "DELETE" }), "Aviso apagado.")} busy={busy} />
          <Button label="Voltar" kind="secondary" onPress={() => setConfirm(null)} />
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 12, color: c.textMuted }}>Título</Text>
          <TextInput
            value={title}
            onChangeText={(t) => setTitle([...t].slice(0, NOTICE_TITLE_MAX).join(""))}
            accessibilityLabel="Título do aviso"
            style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: c.text, backgroundColor: c.surface }}
          />
          <Text style={{ fontSize: 12, color: c.textMuted }}>Texto</Text>
          <TextInput
            value={text}
            onChangeText={(t) => setText([...t].slice(0, NOTICE_MAX_CHARS).join(""))}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Texto do aviso"
            style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: c.text, backgroundColor: c.surface, minHeight: 110, maxHeight: 200 }}
          />
          <Text style={{ fontSize: 12, color: c.textMuted }}>
            até {NOTICE_MAX_CHARS.toLocaleString("pt-BR")} caracteres · {[...text].length.toLocaleString("pt-BR")}
          </Text>
          {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
          {published ? (
            <Button label="Salvar alterações" onPress={() => void save(true)} disabled={!ok} busy={busy} />
          ) : (
            <>
              <Button label="Publicar" onPress={() => setConfirm("publish")} disabled={!ok} />
              <Button label="Salvar rascunho" kind="secondary" onPress={() => void save(false)} disabled={!ok} busy={busy} />
            </>
          )}
          {existing && (
            <Pressable onPress={() => setConfirm("delete")} accessibilityRole="button" style={{ alignItems: "center", padding: 8 }}>
              <Text style={{ color: c.negative, fontSize: 14 }}>Apagar aviso</Text>
            </Pressable>
          )}
        </View>
      )}
    </Sheet>
  );
}
