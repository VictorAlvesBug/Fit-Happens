import { useCallback, useEffect, useState } from "react";
import { MarkdownText } from "@/components/Markdown";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  FEEDBACK_LABEL,
  FEEDBACK_STATUS_LABEL,
  type FeedbackStatus,
  type FeedbackType,
  type InboxSummary,
  type MyFeedbackView,
  type NoticeView,
} from "@fit-happens/shared";
import { isNetworkError } from "@/api";
import { API_URL } from "@/config";
import { useAuth } from "@/auth";
import { flushOutbox, readOutbox, type FeedbackDraft } from "@/feedback";
import { shortDateTime } from "@/inbox";
import { NOTIFY_KEYS, useStoredPref } from "@/notifyPrefs";
import { PrivateImage } from "@/components/PrivateImage";
import { EnlargeablePhoto } from "@/components/PhotoViewer";
import { usePalette, type Palette } from "@/theme";
import { Card, Icon, Sheet } from "@/ui";

type Tab = "notices" | "messages" | "reminders";

/**
 * Notificações: Avisos da equipe (para todos), Mensagens (o que você enviou, com o status, e as respostas da equipe)
 * e Lembretes de refeição. Cada aba começa com o card "Notificar" (chave para receber no celular).
 */
export default function AvisosScreen() {
  const c = usePalette();
  const { user, token, call } = useAuth();
  const [tab, setTab] = useState<Tab | null>(null);
  const [notices, setNotices] = useState<NoticeView[] | null>(null);
  const [mine, setMine] = useState<MyFeedbackView[] | null>(null);
  const [pending, setPending] = useState<FeedbackDraft | null>(null);
  const [counts, setCounts] = useState<InboxSummary>({ notices: 0, replies: 0 });
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<OpenMessage | null>(null);

  const load = useCallback(async () => {
    try {
      // Uma mensagem guardada por falta de internet é enviada assim que a tela abre com conexão.
      if (user) await flushOutbox(user._id, token);
      const [n, m, sum] = await Promise.all([
        call<{ notices: NoticeView[] }>("/api/notices"),
        call<{ feedback: MyFeedbackView[] }>("/api/feedback"),
        call<InboxSummary>("/api/inbox"),
      ]);
      setNotices(n.notices);
      setMine(m.feedback);
      setCounts(sum);
      setError(null);
      setTab((t) => t ?? (sum.notices > 0 ? "notices" : sum.replies > 0 ? "messages" : "notices"));
    } catch (e) {
      setError(isNetworkError(e) ? "Sem conexão. Mostrando só o que está neste aparelho." : e instanceof Error ? e.message : "Não foi possível carregar.");
      setTab((t) => t ?? "notices");
    }
    if (user) setPending(await readOutbox(user._id));
  }, [call, token, user]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Abrir uma aba marca o que ela mostra como lido (o "novo" de cada item continua visível nesta visita).
  const open = (t: Tab) => {
    setTab(t);
    if (t === "notices" && counts.notices > 0) {
      setCounts((s) => ({ ...s, notices: 0 }));
      void call("/api/notices/read", { method: "POST", body: {} }).catch(() => {});
    }
    if (t === "messages" && counts.replies > 0) {
      setCounts((s) => ({ ...s, replies: 0 }));
      void call("/api/feedback/read", { method: "POST", body: {} }).catch(() => {});
    }
  };
  // A aba escolhida sozinha na primeira carga também conta como aberta.
  const [autoOpened, setAutoOpened] = useState(false);
  useEffect(() => {
    if (tab && !autoOpened && (notices || error)) {
      setAutoOpened(true);
      open(tab);
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const loading = tab == null || (notices == null && !error);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 14, paddingBottom: 6 }}>
        <View style={{ flexDirection: "row", backgroundColor: c.surfaceAlt, borderRadius: 12, padding: 4 }}>
          <TabButton label="Avisos" count={counts.notices} on={tab === "notices"} onPress={() => open("notices")} c={c} />
          <TabButton label="Mensagens" count={counts.replies} on={tab === "messages"} onPress={() => open("messages")} c={c} />
          <TabButton label="Lembretes" count={0} on={tab === "reminders"} onPress={() => open("reminders")} c={c} />
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 14, paddingTop: 8, gap: 10 }}>
        {error && <Text style={{ fontSize: 12, color: c.textMuted }}>{error}</Text>}
        {loading ? (
          <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />
        ) : tab === "notices" ? (
          <>
            <NotifyCard prefKey={NOTIFY_KEYS.notices} hint="Quando a equipe publicar um aviso novo" c={c} />
            {notices && notices.length > 0 ? notices.map((n) => <NoticeCard key={n._id} notice={n} c={c} />) : <Empty text="Nenhum aviso por enquanto." c={c} />}
          </>
        ) : tab === "reminders" ? (
          <>
            <NotifyCard prefKey={NOTIFY_KEYS.reminders} hint="Lembretes de refeição · toque para configurar" onOpen={() => router.push("/lembretes")} c={c} />
            <Empty text="Os lembretes enviados nos últimos 7 dias aparecem aqui. Nenhum por enquanto." c={c} />
          </>
        ) : (
          <>
            <NotifyCard prefKey={NOTIFY_KEYS.replies} hint="Quando a equipe responder uma mensagem sua" c={c} />
            {pending && (
              <MessageCard
                kind={pending.type}
                date="agora"
                text={pending.text}
                status="pending"
                photos={pending.photos.length}
                onOpen={() => setOpened({ kind: pending.type, date: "agora", text: pending.text, status: "pending", photos: pending.photos.map((uri) => ({ uri })) })}
                c={c}
              />
            )}
            {mine && mine.length > 0
              ? mine.map((f) => (
                  <MessageCard
                    key={f._id}
                    kind={f.type}
                    date={shortDateTime(f.createdAt)}
                    text={f.text}
                    status={f.status}
                    photos={f.photos}
                    reply={f.reply}
                    onOpen={() =>
                      setOpened({
                        kind: f.type,
                        date: shortDateTime(f.createdAt),
                        text: f.text,
                        status: f.status,
                        photos: Array.from({ length: f.photos }, (_, i) => ({ uri: `${API_URL}/api/feedback/${f._id}/photo/${i + 1}`, remote: true })),
                        reply: f.reply,
                      })
                    }
                    c={c}
                  />
                ))
              : !pending && <Empty text="Nenhuma mensagem por enquanto. O que você enviar em Ajustes › Enviar feedback aparece aqui, com a resposta da equipe." c={c} />}
          </>
        )}
      </ScrollView>
      <MessageSheet message={opened} token={token} onClose={() => setOpened(null)} c={c} />
    </View>
  );
}

interface OpenMessage {
  kind: FeedbackType;
  date: string;
  text: string;
  status: FeedbackStatus | "pending";
  photos: { uri: string; remote?: boolean }[];
  reply?: MyFeedbackView["reply"];
}

/** Painel com a mensagem inteira: texto, fotos (uma abaixo da outra) e a resposta da equipe. */
function MessageSheet({ message, token, onClose, c }: { message: OpenMessage | null; token: string | null; onClose: () => void; c: Palette }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [message]);
  const st = message ? STATUS_COLORS(c)[message.status] : null;
  const kindColor = message ? (message.kind === "bug" ? c.negative : message.kind === "suggestion" ? c.primary : c.textMuted) : c.text;
  return (
    <Sheet visible={!!message} onClose={onClose} title="Sua mensagem">
      {message && st && (
        <View style={{ gap: 10, paddingBottom: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: kindColor }}>{FEEDBACK_LABEL[message.kind].replace(" (bug)", "")}</Text>
            <Text style={{ flex: 1, fontSize: 13, color: c.textMuted }}>{message.date}</Text>
            <Text style={{ fontSize: 11, fontWeight: "600", color: st.fg, backgroundColor: st.bg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>{st.label}</Text>
          </View>
          <Text selectable style={{ fontSize: 15, lineHeight: 22, color: c.text }}>
            {message.text}
          </Text>
          {message.photos.length > 0 &&
            (failed ? (
              <Text style={{ fontSize: 13, color: c.textMuted }}>Fotos disponíveis com internet.</Text>
            ) : (
              message.photos.map((p, i) => (
                <EnlargeablePhoto key={p.uri} uri={p.uri} isPrivate={p.remote} label={`Foto ${i + 1} de ${message.photos.length}`}>
                <PrivateImage
                  uri={p.uri}
                  token={p.remote ? token : null}
                  onError={() => setFailed(true)}
                  accessibilityLabel={`Foto ${i + 1} de ${message.photos.length}`}
                  accessibilityIgnoresInvertColors
                  resizeMode="contain"
                  style={{ width: "100%", height: 260, borderRadius: 12, backgroundColor: c.surfaceAlt }}
                />
                </EnlargeablePhoto>
              ))
            ))}
          {message.reply && (
            <View style={{ backgroundColor: c.primarySoft, borderRadius: 12, padding: 10, gap: 2 }}>
              <Text style={{ fontSize: 12, fontWeight: "700", color: c.primary }}>Equipe Fit Happens · {shortDateTime(message.reply.createdAt)}</Text>
              <Text selectable style={{ fontSize: 14, lineHeight: 20, color: c.text }}>
                {message.reply.text}
              </Text>
            </View>
          )}
        </View>
      )}
    </Sheet>
  );
}

function TabButton({ label, count, on, onPress, c }: { label: string; count: number; on: boolean; onPress: () => void; c: Palette }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count > 0 ? `${label}, ${count} não lido${count > 1 ? "s" : ""}` : label}
      style={{ flex: 1, minHeight: 38, borderRadius: 9, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: on ? c.surface : "transparent" }}
    >
      <Text style={{ fontSize: 14, color: on ? c.text : c.textMuted, fontWeight: on ? "700" : "400" }}>{label}</Text>
      {count > 0 && (
        <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, backgroundColor: c.negative, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 11, fontWeight: "700", color: "#FFFFFF" }}>{count}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Card do topo de cada aba: chave "Notificar" e, se tiver configurações, o toque no card abre a tela delas. */
function NotifyCard({ prefKey, hint, onOpen, c }: { prefKey: string; hint: string; onOpen?: () => void; c: Palette }) {
  const [on, setOn] = useStoredPref(prefKey, true);
  return (
    <Pressable onPress={onOpen} disabled={!onOpen} accessibilityRole={onOpen ? "button" : undefined} accessibilityLabel={onOpen ? "Configurar lembretes" : undefined} accessible={!!onOpen}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 10, borderColor: onOpen ? c.primary : c.border }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 15, fontWeight: "700", color: c.text }}>Notificar</Text>
          <Text style={{ fontSize: 12, color: c.textMuted }}>{hint}</Text>
        </View>
        <Pressable
          onPress={() => setOn(!on)}
          accessibilityRole="switch"
          accessibilityLabel="Notificar"
          accessibilityState={{ checked: on }}
          hitSlop={8}
          style={{ width: 48, height: 28, borderRadius: 14, padding: 3, justifyContent: "center", alignItems: on ? "flex-end" : "flex-start", backgroundColor: on ? c.primary : c.borderStrong }}
        >
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#FFFFFF" }} />
        </Pressable>
        {onOpen && <Icon name="chevronRight" size={16} color={c.borderStrong} />}
      </Card>
    </Pressable>
  );
}

function Empty({ text, c }: { text: string; c: Palette }) {
  return <Text style={{ fontSize: 14, color: c.textMuted, textAlign: "center", paddingVertical: 32, lineHeight: 21 }}>{text}</Text>;
}

function NoticeCard({ notice, c }: { notice: NoticeView; c: Palette }) {
  return (
    <Card style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 15, fontWeight: "700", color: c.text }}>{notice.title}</Text>
        {notice.unread && <Text style={{ fontSize: 11, fontWeight: "700", color: "#FFFFFF", backgroundColor: c.negative, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1 }}>novo</Text>}
      </View>
      <Text style={{ fontSize: 12, color: c.textMuted }}>{new Date(notice.publishedAt).toLocaleDateString("pt-BR")}</Text>
      <View style={{ paddingTop: 2 }}>
        <MarkdownText text={notice.text} />
      </View>
    </Card>
  );
}

const STATUS_COLORS = (c: Palette): Record<FeedbackStatus | "pending", { bg: string; fg: string; label: string }> => ({
  pending: { bg: c.warningSoft, fg: c.text, label: "Aguardando envio" },
  sent: { bg: c.surfaceAlt, fg: c.textMuted, label: FEEDBACK_STATUS_LABEL.sent },
  seen: { bg: c.primarySoft, fg: c.primary, label: FEEDBACK_STATUS_LABEL.seen },
  answered: { bg: c.positiveSoft, fg: c.positive, label: FEEDBACK_STATUS_LABEL.answered },
});

function MessageCard({
  kind,
  date,
  text,
  status,
  photos,
  reply,
  onOpen,
  c,
}: {
  kind: FeedbackType;
  date: string;
  text: string;
  status: FeedbackStatus | "pending";
  photos: number;
  reply?: MyFeedbackView["reply"];
  onOpen: () => void;
  c: Palette;
}) {
  const st = STATUS_COLORS(c)[status];
  const kindColor = kind === "bug" ? c.negative : kind === "suggestion" ? c.primary : c.textMuted;
  const label = FEEDBACK_LABEL[kind].replace(" (bug)", "");
  return (
    <Pressable onPress={onOpen} accessible={false}>
    <Card style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ fontSize: 13, fontWeight: "700", color: kindColor }}>{label}</Text>
        <Text style={{ flex: 1, fontSize: 12, color: c.textMuted }}>{date}</Text>
        {photos > 0 && <Text style={{ fontSize: 12, color: c.textMuted }}>📷 {photos}</Text>}
        {reply?.unread && <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.negative }} />}
        <Text style={{ fontSize: 11, fontWeight: "600", color: st.fg, backgroundColor: st.bg, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}>{st.label}</Text>
      </View>
      <Text style={{ fontSize: 14, lineHeight: 20, color: c.text }} numberOfLines={6}>
        {text}
      </Text>
      {reply && (
        <View style={{ marginTop: 4, backgroundColor: c.primarySoft, borderRadius: 10, padding: 10, gap: 2 }}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: c.primary }}>Equipe Fit Happens</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: c.text }}>{reply.text}</Text>
        </View>
      )}
      {photos > 0 && <Text style={{ fontSize: 12, color: c.primary }}>Toque para abrir</Text>}
    </Card>
    </Pressable>
  );
}
