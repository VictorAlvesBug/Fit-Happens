import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useFocusEffect } from "expo-router";
import type { AdminTesterView, AdminTesters } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { usePalette } from "@/theme";
import { Button, Card, Tag, useToast } from "@/ui";

/** Administração › Testadores: quem pediu para testar o app Android. Os e-mails vão copiados para o Play Console. */
export default function AdminTestadoresScreen() {
  const c = usePalette();
  const toast = useToast();
  const { call } = useAuth();
  const [list, setList] = useState<AdminTesterView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setList((await call<AdminTesters>("/api/admin/testers")).testers);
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

  const waiting = (list ?? []).filter((t) => t.status === "waiting");
  const date = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
  const copy = async (items: AdminTesterView[], what: string) => {
    await Clipboard.setStringAsync(items.map((t) => t.email).join(", "));
    toast({ message: `${items.length} e-mail${items.length === 1 ? "" : "s"} ${what} copiado${items.length === 1 ? "" : "s"}` });
  };
  const mark = async (t: AdminTesterView, status: "waiting" | "added") => {
    try {
      await call(`/api/admin/testers/${t._id}`, { method: "PATCH", body: { status } });
      await load();
    } catch {
      toast({ message: "Não foi possível salvar. Tente de novo." });
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
      {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
      {!list && !error && <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />}
      {list && (
        <>
          <Card style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, color: c.textMuted }}>Na lista</Text>
            <Text style={{ fontSize: 24, fontWeight: "700", color: c.text }}>{list.length}</Text>
            <Text style={{ fontSize: 12, color: c.textMuted }}>{`${waiting.length} aguardando · ${list.length - waiting.length} já cadastrado${list.length - waiting.length === 1 ? "" : "s"} no Play Console`}</Text>
          </Card>
          <Button label={`Copiar e-mails aguardando (${waiting.length})`} onPress={() => void copy(waiting, "aguardando")} disabled={waiting.length === 0} />
          <Button label="Copiar todos os e-mails" kind="link" onPress={() => void copy(list, "")} disabled={list.length === 0} />
          {list.length === 0 && <Text style={{ color: c.textMuted, textAlign: "center", marginTop: 16 }}>Ninguém na lista ainda.</Text>}
          {list.map((t) => (
            <Card key={t._id} style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <Text style={{ flex: 1, fontSize: 15, fontWeight: "600", color: c.text }} numberOfLines={1}>{t.name}</Text>
                <Tag label={t.status === "added" ? "Cadastrado" : "Aguardando"} tone={t.status === "added" ? "positive" : "warning"} />
              </View>
              <Text selectable style={{ fontSize: 13, color: c.textMuted }}>{t.email}</Text>
              <Text selectable style={{ fontSize: 13, color: c.textMuted }}>{`WhatsApp ${t.whatsapp} · ${date(t.createdAt)}`}</Text>
              <Button
                label={t.status === "added" ? "Voltar para aguardando" : "Marcar como cadastrado"}
                kind={t.status === "added" ? "link" : "secondary"}
                onPress={() => void mark(t, t.status === "added" ? "waiting" : "added")}
              />
            </Card>
          ))}
        </>
      )}
    </ScrollView>
  );
}
