import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useFocusEffect } from "expo-router";
import type { AdminAccountView, AdminTesters } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { usePalette } from "@/theme";
import { Button, Card, Chip, Tag, useToast } from "@/ui";
import { useIsWide } from "@/useAppWidth";

type Filter = "all" | "invite" | "none";

const DOWNLOAD = {
  play: { label: "Baixou da Play Store", tone: "positive" },
  apk: { label: "Baixou um APK", tone: "warning" },
  none: { label: "Ainda não baixou o app", tone: "neutral" },
} as const;

/** Administração › Testadores: todas as contas do app, com o convite de testador e se baixou o app. */
export default function AdminTestadoresScreen() {
  const c = usePalette();
  const toast = useToast();
  const wide = useIsWide();
  const { call } = useAuth();
  const [data, setData] = useState<AdminTesters | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    try {
      setData(await call<AdminTesters>("/api/admin/testers"));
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

  const all = data?.accounts ?? [];
  const shown = all.filter((a) => (filter === "all" ? true : filter === "invite" ? !!a.invite : !a.invite));
  const waiting = all.filter((a) => a.invite?.status === "waiting");
  const date = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
  const copy = async (items: AdminAccountView[], what: string) => {
    await Clipboard.setStringAsync(items.map((a) => a.invite!.email).join(", "));
    toast({ message: `${items.length} e-mail${items.length === 1 ? "" : "s"} ${what}copiado${items.length === 1 ? "" : "s"}` });
  };
  const mark = async (a: AdminAccountView, status: "waiting" | "added") => {
    try {
      await call(`/api/admin/testers/${a.invite!._id}`, { method: "PATCH", body: { status } });
      await load();
    } catch {
      toast({ message: "Não foi possível salvar. Tente de novo." });
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 10, ...(wide ? { maxWidth: 640, width: "100%", alignSelf: "center" as const } : {}) }}>
      {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
      {!data && !error && <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />}
      {data && (
        <>
          <Card style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, color: c.textMuted }}>Contas do app</Text>
            <Text style={{ fontSize: 24, fontWeight: "700", color: c.text }}>{data.total}</Text>
            <Text style={{ fontSize: 12, color: c.textMuted }}>{`${data.viaInvite} via convite`}</Text>
          </Card>
          <Button label={`Copiar e-mails de convites aguardando (${waiting.length})`} onPress={() => void copy(waiting, "aguardando ")} disabled={waiting.length === 0} />
          <Button label="Copiar todos os e-mails de convites" kind="link" onPress={() => void copy(all.filter((a) => a.invite), "")} disabled={data.viaInvite === 0} />
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            <Chip label={`Todas (${data.total})`} selected={filter === "all"} onPress={() => setFilter("all")} compact />
            <Chip label={`Com convite (${data.viaInvite})`} selected={filter === "invite"} onPress={() => setFilter("invite")} compact />
            <Chip label={`Sem convite (${data.total - data.viaInvite})`} selected={filter === "none"} onPress={() => setFilter("none")} compact />
          </View>
          {shown.length === 0 && <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 16 }}>Nenhuma conta aqui.</Text>}
          {shown.map((a) => {
            const d = DOWNLOAD[a.download.state];
            return (
              <Card key={a._id} style={{ gap: 6 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Text style={{ flex: 1, fontSize: 15, fontWeight: "600", color: c.text }} numberOfLines={1}>{a.name}</Text>
                  <Tag label={a.invite ? (a.invite.status === "added" ? "Convite: cadastrado" : "Convite: aguardando") : "Sem convite"} tone={a.invite ? (a.invite.status === "added" ? "positive" : "warning") : "neutral"} />
                </View>
                <Text selectable style={{ fontSize: 13, color: c.textMuted }}>{a.email}</Text>
                <Text selectable style={{ fontSize: 13, color: c.textMuted }}>
                  {a.invite ? `WhatsApp ${a.invite.whatsapp} · convite em ${date(a.invite.createdAt)}` : `Entrou em ${date(a.createdAt)}`}
                </Text>
                <View style={{ flexDirection: "row" }}>
                  <Tag label={a.download.lastAt ? `${d.label}${a.download.build ? ` · build ${a.download.build}` : ""} · último acesso ${date(a.download.lastAt)}` : d.label} tone={d.tone} />
                </View>
                {a.invite && (
                  <Button
                    label={a.invite.status === "added" ? "Voltar para aguardando" : "Marcar como cadastrado"}
                    kind={a.invite.status === "added" ? "link" : "secondary"}
                    onPress={() => void mark(a, a.invite!.status === "added" ? "waiting" : "added")}
                  />
                )}
              </Card>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}
