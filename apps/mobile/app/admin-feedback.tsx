import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { FEEDBACK_LABEL, REPLY_MAX_CHARS, type AdminFeedbackDetail, type AdminFeedbackFilter, type AdminFeedbackView } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { TextInput } from "@/components/TextInput";
import { API_URL } from "@/config";
import { shortDateTime } from "@/inbox";
import { PrivateImage } from "@/components/PrivateImage";
import { EnlargeablePhoto } from "@/components/PhotoViewer";
import { usePalette } from "@/theme";
import { Button, Card, Chip, Sheet, useToast } from "@/ui";

const FILTERS: { id: AdminFeedbackFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "new", label: "Novos" },
  { id: "bug", label: "Problemas" },
  { id: "suggestion", label: "Sugestões" },
  { id: "handled", label: "Tratados" },
  { id: "opinion", label: "Opiniões" },
];

/** Administração › Caixa de feedback: 6 filtros, abrir já marca como visto, tratado/resposta em particular. */
export default function AdminFeedbackScreen() {
  const c = usePalette();
  const { call } = useAuth();
  const params = useLocalSearchParams<{ filter?: string }>();
  const [filter, setFilter] = useState<AdminFeedbackFilter>(FILTERS.some((f) => f.id === params.filter) ? (params.filter as AdminFeedbackFilter) : "all");
  const [items, setItems] = useState<AdminFeedbackView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await call<{ feedback: AdminFeedbackView[] }>(`/api/admin/feedback?filter=${filter}`)).feedback);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível carregar.");
    }
  }, [call, filter]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => {
    setItems(null);
  }, [filter]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 10, gap: 6 }}>
        {FILTERS.map((f) => (
          <Chip key={f.id} label={f.label} selected={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </ScrollView>
      <ScrollView contentContainerStyle={{ padding: 14, paddingTop: 4, gap: 10 }}>
        {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
        {!items && !error && <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />}
        {items?.length === 0 && <Text style={{ color: c.textMuted, textAlign: "center", paddingVertical: 32 }}>Nenhuma mensagem neste filtro.</Text>}
        {items?.map((f) => (
          <Pressable key={f._id} onPress={() => setOpenId(f._id)} accessibilityRole="button" accessibilityLabel={`Abrir feedback de ${f.handle}`}>
            <Card style={{ gap: 3 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: f.type === "bug" ? c.negative : f.type === "suggestion" ? c.primary : c.textMuted }}>{FEEDBACK_LABEL[f.type].replace(" (bug)", "")}</Text>
                <Text style={{ flex: 1, fontSize: 12, color: c.textMuted }}>
                  @{f.handle} · {shortDateTime(f.createdAt)}
                </Text>
                {f.photos > 0 && <Text style={{ fontSize: 12, color: c.textMuted }}>📷 {f.photos}</Text>}
                {f.isNew ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.negative }} /> : f.handled ? <Text style={{ fontSize: 12, fontWeight: "700", color: c.positive }}>✓ tratado</Text> : null}
              </View>
              <Text style={{ fontSize: 14, color: c.text }} numberOfLines={3}>
                {f.text}
              </Text>
            </Card>
          </Pressable>
        ))}
      </ScrollView>
      <DetailSheet
        id={openId}
        onClose={() => {
          setOpenId(null);
          void load();
        }}
      />
    </View>
  );
}

function DetailSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const c = usePalette();
  const { call, token } = useAuth();
  const toast = useToast();
  const [detail, setDetail] = useState<AdminFeedbackDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  // Abrir os detalhes já marca como visto (a pessoa passa a ver "Visto pela equipe").
  useEffect(() => {
    setDetail(null);
    setError(null);
    setReplying(false);
    setReply("");
    if (!id) return;
    let alive = true;
    call<{ feedback: AdminFeedbackDetail }>(`/api/admin/feedback/${id}`)
      .then((r) => alive && setDetail(r.feedback))
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Não foi possível abrir."));
    return () => {
      alive = false;
    };
  }, [id, call]);

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast({ message: msg });
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não deu certo. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={id != null} onClose={onClose} title={replying && detail ? `Responder a @${detail.handle}` : detail ? FEEDBACK_LABEL[detail.type] : "Feedback"}>
      {!detail && !error && <ActivityIndicator color={c.primary} style={{ marginVertical: 24 }} />}
      {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
      {detail && !replying && (
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 13, color: c.textMuted }}>
            @{detail.handle} · {shortDateTime(detail.createdAt)}
          </Text>
          <Text style={{ fontSize: 15, lineHeight: 22, color: c.text }}>{detail.text}</Text>
          <Text style={{ fontSize: 12, color: c.textMuted }}>
            app {detail.appVersion || "?"} · {detail.device || "aparelho desconhecido"}
          </Text>
          {detail.photos > 0 && (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {Array.from({ length: detail.photos }, (_, i) => (
                <EnlargeablePhoto key={i} uri={`${API_URL}/api/admin/feedback/${detail._id}/photo/${i + 1}`} isPrivate label={`Foto ${i + 1}`}>
                  <PrivateImage
                    uri={`${API_URL}/api/admin/feedback/${detail._id}/photo/${i + 1}`}
                    token={token}
                    style={{ width: 90, height: 112, borderRadius: 8, backgroundColor: c.surfaceAlt }}
                    accessibilityIgnoresInvertColors
                  />
                </EnlargeablePhoto>
              ))}
            </View>
          )}
          {detail.reply && (
            <View style={{ backgroundColor: c.primarySoft, borderRadius: 10, padding: 10, gap: 2 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: c.primary }}>Resposta enviada</Text>
              <Text style={{ fontSize: 14, color: c.text }}>{detail.reply.text}</Text>
            </View>
          )}
          {!detail.handled && <Button label="Marcar como tratado" onPress={() => void act(() => call(`/api/admin/feedback/${detail._id}/handle`, { method: "POST", body: {} }), "Marcado como tratado.")} busy={busy} />}
          {!detail.reply && <Button label="Responder em particular" kind={detail.handled ? "primary" : "secondary"} onPress={() => setReplying(true)} />}
        </View>
      )}
      {detail && replying && (
        <View style={{ gap: 8 }}>
          <View style={{ borderLeftWidth: 3, borderLeftColor: c.borderStrong, paddingLeft: 10 }}>
            <Text style={{ fontSize: 13, color: c.textMuted }} numberOfLines={3}>
              {detail.text}
            </Text>
          </View>
          <Text style={{ fontSize: 12, color: c.textMuted }}>Mensagem</Text>
          <TextInput
            value={reply}
            onChangeText={(t) => setReply([...t].slice(0, REPLY_MAX_CHARS).join(""))}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Resposta"
            style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: c.text, backgroundColor: c.surface, minHeight: 100, maxHeight: 180 }}
          />
          <Text style={{ fontSize: 12, color: c.textMuted }}>até {REPLY_MAX_CHARS.toLocaleString("pt-BR")} caracteres</Text>
          <Button label="Enviar mensagem" onPress={() => void act(() => call(`/api/admin/feedback/${detail._id}/reply`, { method: "POST", body: { text: reply.trim() } }), "Resposta enviada.")} disabled={reply.trim().length === 0} busy={busy} />
          <Button label="Cancelar" kind="secondary" onPress={() => setReplying(false)} />
        </View>
      )}
    </Sheet>
  );
}
