import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import type { AdminStats } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { usePalette } from "@/theme";
import { Card } from "@/ui";
import { useIsWide } from "@/useAppWidth";
import { NavPressable } from "@/components/NavPressable";

/** Administração › Contas: só agregados e lista básica (sem diário, medidas, metas nem fotos). O único toque é o cartão de feedbacks novos. */
export default function AdminNumerosScreen() {
  const c = usePalette();
  const wide = useIsWide();
  const { call } = useAuth();
  const [s, setS] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      call<AdminStats>("/api/admin/stats")
        .then((r) => {
          setS(r);
          setError(null);
        })
        .catch((e) => setError(e instanceof Error ? e.message : "Não foi possível carregar."));
    }, [call]),
  );
  const date = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");
  const stat = (label: string, big: string, sub?: string) => (
    <Card style={{ flex: 1, gap: 2 }}>
      <Text style={{ fontSize: 12, color: c.textMuted }}>{label}</Text>
      <Text style={{ fontSize: 24, fontWeight: "700", color: c.text }}>{big}</Text>
      {sub && <Text style={{ fontSize: 12, color: c.textMuted }}>{sub}</Text>}
    </Card>
  );
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
      {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
      {!s && !error && <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />}
      {s && (
        <>
          {(() => {
            const cards = [
              <View key="c1" style={{ flex: 1 }}>{stat("Cadastros", String(s.signups), `+${s.signupsThisWeek} esta semana`)}</View>,
              <View key="c2" style={{ flex: 1 }}>{stat("Ativos (7 dias)", String(s.active7d), s.signups ? `${Math.round((s.active7d / s.signups) * 100)}% dos cadastros` : undefined)}</View>,
              <View key="c3" style={{ flex: 1 }}>{stat("Lançamentos hoje", String(s.entriesToday))}</View>,
              <NavPressable key="c4" href={{ pathname: "/admin-feedback", params: { filter: "new" } }} accessibilityRole="button" accessibilityLabel="Feedbacks novos, ver mensagens" style={{ flex: 1 }}>
                <Card style={{ flex: 1, gap: 2, backgroundColor: c.primarySoft, borderColor: c.primary }}>
                  <Text style={{ fontSize: 12, color: c.textMuted }}>Feedbacks novos</Text>
                  <Text style={{ fontSize: 24, fontWeight: "700", color: c.text }}>{s.newFeedback}</Text>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: c.primary }}>ver mensagens ›</Text>
                </Card>
              </NavPressable>,
            ];
            // Tela larga: os quatro cartões lado a lado; no celular, dois e dois.
            return wide ? (
              <View style={{ flexDirection: "row", gap: 10 }}>{cards}</View>
            ) : (
              <>
                <View style={{ flexDirection: "row", gap: 10 }}>{cards.slice(0, 2)}</View>
                <View style={{ flexDirection: "row", gap: 10 }}>{cards.slice(2)}</View>
              </>
            );
          })()}
          <Card style={{ gap: 0 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: c.text, paddingBottom: 6 }}>Contas</Text>
            {s.accounts.map((a, i) => (
              <View key={`${a.handle}-${i}`} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.border }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, color: c.text }}>@{a.handle}</Text>
                  <Text style={{ fontSize: 12, color: c.textMuted }}>{a.emailMasked}</Text>
                </View>
                <Text style={{ fontSize: 12, color: c.textMuted, textAlign: "right" }}>
                  cadastro {date(a.createdAt)}
                  {"\n"}
                  {a.lastAccess ? `último acesso ${date(a.lastAccess)}` : "sem lançamentos"}
                </Text>
              </View>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}
