import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import type { AdminAppVersion } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { TextInput } from "@/components/TextInput";
import { usePalette } from "@/theme";
import { Button, Card, ListGroup, SectionLabel, useToast } from "@/ui";
import { useIsWide } from "@/useAppWidth";

const toBuild = (s: string) => Math.max(0, Math.floor(Number(s.replace(/\D/g, "")) || 0));

/** Administração › Versão do app: quando avisar (versão mais recente) e quando exigir (versão mínima) a atualização. */
export default function AdminVersaoScreen() {
  const c = usePalette();
  const toast = useToast();
  const wide = useIsWide();
  const { call } = useAuth();
  const [data, setData] = useState<AdminAppVersion | null>(null);
  const [latest, setLatest] = useState("");
  const [min, setMin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = (d: AdminAppVersion) => {
    setData(d);
    setLatest(d.latestBuild ? String(d.latestBuild) : "");
    setMin(d.minBuild ? String(d.minBuild) : "");
  };
  useFocusEffect(
    useCallback(() => {
      call<AdminAppVersion>("/api/admin/app-version")
        .then((d) => {
          apply(d);
          setError(null);
        })
        .catch((e) => setError(e instanceof Error ? e.message : "Não foi possível carregar."));
    }, [call]),
  );

  const l = toBuild(latest);
  const m = toBuild(min);
  const dirty = !!data && (l !== data.latestBuild || m !== data.minBuild);
  const save = async () => {
    setBusy(true);
    try {
      apply(await call<AdminAppVersion>("/api/admin/app-version", { method: "PUT", body: { latestBuild: l, minBuild: m } }));
      toast({ message: "Versão salva" });
    } catch {
      toast({ message: "Não foi possível salvar. Tente de novo." });
    } finally {
      setBusy(false);
    }
  };
  const warn = m > l && l > 0 ? "A mínima está maior que a mais recente: todo mundo abaixo da mínima será obrigado a atualizar." : null;

  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 12, ...(wide ? { maxWidth: 640, width: "100%", alignSelf: "center" as const } : {}) }}>
      {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
      {!data && !error && <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />}
      {data && (
        <>
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: c.textMuted }}>Versão mais recente (build)</Text>
            <TextInput value={latest} onChangeText={setLatest} keyboardType="number-pad" placeholder="0 = não avisar" />
            <Text style={{ fontSize: 12, color: c.textSubtle }}>Quem estiver abaixo vê a faixa "Nova versão disponível".</Text>
          </View>
          <View style={{ gap: 4 }}>
            <Text style={{ fontSize: 12, fontWeight: "700", color: c.textMuted }}>Versão mínima (build)</Text>
            <TextInput value={min} onChangeText={setMin} keyboardType="number-pad" placeholder="0 = não exigir" />
            <Text style={{ fontSize: 12, color: c.textSubtle }}>Quem estiver abaixo só usa o app depois de atualizar. Deixe 0 para não exigir nada.</Text>
          </View>
          <Card style={{ gap: 2 }}>
            <Text style={{ fontSize: 13, fontWeight: "700", color: c.text }}>Efeito agora</Text>
            <Text style={{ fontSize: 13, color: c.textMuted }}>{l ? `Build ${l} ou mais: nada aparece` : "Sem aviso de nova versão"}</Text>
            {l > 0 && <Text style={{ fontSize: 13, color: c.textMuted }}>{`Build ${Math.max(m, 1)} a ${l - 1}: faixa opcional`}</Text>}
            {m > 0 && <Text style={{ fontSize: 13, color: c.textMuted }}>{`Abaixo de ${m}: tela obrigatória`}</Text>}
          </Card>
          {warn && <Text style={{ fontSize: 12, color: c.warning }}>{warn}</Text>}
          <Button label="Salvar" onPress={() => void save()} busy={busy} disabled={!dirty} />
          <SectionLabel>Usuários por versão</SectionLabel>
          <ListGroup>
            {data.usage.length === 0 && <Text style={{ padding: 12, color: c.textMuted, fontSize: 13 }}>Nenhuma conta abriu o app Android ainda.</Text>}
            {data.usage.map((u, i) => (
              <View key={String(u.build)} style={{ flexDirection: "row", justifyContent: "space-between", padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, color: c.text }}>{u.build ? `Build ${u.build}` : "Ainda sem informação"}</Text>
                  {u.build === data.latestBuild && data.latestBuild > 0 && <Text style={{ fontSize: 12, color: c.textSubtle }}>mais recente</Text>}
                  {u.build == null && <Text style={{ fontSize: 12, color: c.textSubtle }}>nunca abriram uma versão com este recurso</Text>}
                </View>
                <Text style={{ fontSize: 14, fontWeight: "700", color: c.text }}>{u.users}</Text>
              </View>
            ))}
          </ListGroup>
        </>
      )}
    </ScrollView>
  );
}
