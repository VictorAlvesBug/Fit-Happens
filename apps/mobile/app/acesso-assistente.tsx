import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useFocusEffect } from "expo-router";
import {
  ASSISTANT_KEY_MAX,
  ASSISTANT_KEY_NAME_MAX,
  type AssistantKeyValidity,
  type AssistantKeyView,
} from "@fit-happens/shared";
import { isNetworkError } from "@/api";
import { API_URL } from "@/config";
import { useAuth } from "@/auth";
import { TextInput } from "@/components/TextInput";
import { shortDateTime } from "@/inbox";
import { usePalette } from "@/theme";
import { Button, Card, Chip, Sheet, Tag, useToast, webSwitch } from "@/ui";

const VALIDITY: { value: AssistantKeyValidity; label: string }[] = [
  { value: "30d", label: "30 dias" },
  { value: "90d", label: "90 dias" },
  { value: "none", label: "Sem validade" },
];

const day = (iso: string) => shortDateTime(iso).slice(0, 5);

/** Ajustes › Acesso para assistente: chaves só de leitura para um assistente de IA (via MCP) ler a conta. */
export default function AcessoAssistenteScreen() {
  const c = usePalette();
  const toast = useToast();
  const { call } = useAuth();
  const [keys, setKeys] = useState<AssistantKeyView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [validity, setValidity] = useState<AssistantKeyValidity>("30d");
  const [includeBody, setIncludeBody] = useState(false);
  const [allowWrite, setAllowWrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<AssistantKeyView | null>(null);

  const load = useCallback(async () => {
    try {
      setKeys((await call<{ keys: AssistantKeyView[] }>("/api/assistant-keys")).keys);
      setError(null);
    } catch (e) {
      setError(isNetworkError(e) ? "Sem conexão. As chaves só aparecem com internet." : e instanceof Error ? e.message : "Não foi possível carregar.");
    }
  }, [call]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openCreate = () => {
    setName("");
    setValidity("30d");
    setIncludeBody(false);
    setAllowWrite(false);
    setCreating(true);
  };

  const create = async () => {
    setBusy(true);
    try {
      const r = await call<{ key: string }>("/api/assistant-keys", { method: "POST", body: { name: name.trim(), validity, includeBody, allowWrite } });
      setCreating(false);
      setCreated(r.key);
      void load();
    } catch (e) {
      toast({ message: isNetworkError(e) ? "Sem conexão. Tente de novo com internet." : e instanceof Error ? e.message : "Não foi possível gerar a chave.", kind: "error" });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    if (!revoking) return;
    setBusy(true);
    try {
      await call(`/api/assistant-keys/${revoking._id}`, { method: "DELETE" });
      setRevoking(null);
      toast({ message: "Chave revogada." });
      void load();
    } catch (e) {
      toast({ message: isNetworkError(e) ? "Sem conexão. Tente de novo com internet." : "Não foi possível revogar.", kind: "error" });
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!created) return;
    await Clipboard.setStringAsync(created);
    toast({ message: "Chave copiada." });
  };

  const full = (keys?.length ?? 0) >= ASSISTANT_KEY_MAX;
  const endpoint = `${API_URL}/api/mcp`;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} style={{ backgroundColor: c.background }} keyboardShouldPersistTaps="handled">
      <Text style={{ fontSize: 14, color: c.textMuted, lineHeight: 20 }}>
        Deixe um assistente de IA (como o Claude) ler o seu diário, metas e progresso. A chave só enxerga a sua conta, nunca exclui nada e você revoga quando quiser.
      </Text>
      {keys === null && !error && <ActivityIndicator color={c.primary} />}
      {error && <Text style={{ color: c.negative }}>{error}</Text>}
      {keys?.length === 0 && <Text style={{ color: c.textMuted }}>Nenhuma chave ainda.</Text>}
      {keys?.map((k) => (
        <Card key={k._id}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={{ flex: 1, fontSize: 16, fontWeight: "700", color: c.text }}>{k.name}</Text>
            <Tag label={k.expiresAt ? `Vence ${day(k.expiresAt)}` : "Sem validade"} tone={k.expiresAt ? "neutral" : "info"} />
          </View>
          <Text style={{ fontSize: 13, color: c.textMuted }}>
            Criada em {day(k.createdAt)} · {k.lastUsedAt ? `último uso ${shortDateTime(k.lastUsedAt)}` : "nunca usada"}
            {k.includeBody ? " · inclui corpo" : ""}
            {k.allowWrite ? " · pode editar" : ""}
          </Text>
          <Pressable onPress={() => setRevoking(k)} accessibilityRole="button" accessibilityLabel={`Revogar ${k.name}`} style={{ alignSelf: "flex-start", paddingVertical: 6 }}>
            <Text style={{ color: c.negative, fontWeight: "700" }}>Revogar</Text>
          </Pressable>
        </Card>
      ))}
      <Button label="Gerar nova chave" onPress={openCreate} disabled={full || keys === null} />
      {full && <Text style={{ fontSize: 12, color: c.textMuted }}>Limite de {ASSISTANT_KEY_MAX} chaves. Revogue uma para gerar outra.</Text>}

      <Sheet visible={creating} onClose={() => setCreating(false)} title="Nova chave">
        <Text style={{ fontSize: 13, fontWeight: "600", color: c.text, marginTop: 6 }}>Nome</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Ex.: Claude no celular"
          maxLength={ASSISTANT_KEY_NAME_MAX}
          accessibilityLabel="Nome da chave"
          style={{ borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 12, fontSize: 16, color: c.text, backgroundColor: c.surface }}
        />
        <Text style={{ fontSize: 13, fontWeight: "600", color: c.text, marginTop: 10 }}>Validade</Text>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          {VALIDITY.map((v) => (
            <Chip key={v.value} label={v.label} selected={validity === v.value} onPress={() => setValidity(v.value)} />
          ))}
        </View>
        <Text style={{ fontSize: 13, fontWeight: "600", color: c.text, marginTop: 10 }}>O que o assistente pode ler</Text>
        <Text style={{ fontSize: 13, color: c.textMuted, lineHeight: 19 }}>
          Diário, alimentos e receitas (com micronutrientes), refeições favoritas, metas, progresso e notas do dia. Nunca vê as fotos do corpo e nunca exclui nada.
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 }}>
          <Text style={{ flex: 1, fontSize: 14, color: c.text }}>Incluir dados do corpo (peso e medidas)</Text>
          <Switch value={includeBody} onValueChange={setIncludeBody} accessibilityLabel="Incluir dados do corpo" trackColor={{ false: "#71717A", true: "#2563EB" }} thumbColor="#fff" {...webSwitch} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 6 }}>
          <Text style={{ flex: 1, fontSize: 14, color: c.text }}>Permitir criar e editar (lançamentos, alimentos, receitas e favoritas)</Text>
          <Switch value={allowWrite} onValueChange={setAllowWrite} accessibilityLabel="Permitir criar e editar" trackColor={{ false: "#71717A", true: "#2563EB" }} thumbColor="#fff" {...webSwitch} />
        </View>
        <Button label="Gerar chave" onPress={create} busy={busy} disabled={!name.trim()} style={{ marginTop: 10 }} />
      </Sheet>

      <Sheet visible={created !== null} onClose={() => setCreated(null)} title="Chave criada">
        <Text style={{ fontSize: 13, color: c.text, lineHeight: 19 }}>Copie agora: por segurança, esta chave não aparece de novo. Se perder, revogue e gere outra.</Text>
        <View style={{ backgroundColor: "#18181B", borderRadius: 12, padding: 12, marginTop: 6 }}>
          <Text selectable style={{ color: "#F4F4F5", fontFamily: "monospace", fontSize: 13 }}>{created}</Text>
        </View>
        <Button label="Copiar chave" onPress={copy} style={{ marginTop: 8 }} />
        <Text style={{ fontSize: 13, fontWeight: "600", color: c.text, marginTop: 10 }}>Como usar</Text>
        <Text style={{ fontSize: 13, color: c.textMuted, lineHeight: 19 }}>
          No seu assistente, adicione um conector MCP personalizado com o endereço abaixo e envie a chave no cabeçalho Authorization: Bearer.
        </Text>
        <Text selectable style={{ fontFamily: "monospace", fontSize: 12, color: c.text }}>{endpoint}</Text>
        <Button label="Pronto" kind="secondary" onPress={() => setCreated(null)} style={{ marginTop: 8 }} />
      </Sheet>

      <Sheet visible={revoking !== null} onClose={() => setRevoking(null)} title="Revogar esta chave?">
        <Text style={{ fontSize: 14, color: c.text, lineHeight: 20 }}>
          O assistente que usa “{revoking?.name}” perde o acesso na hora. Você pode gerar outra chave depois.
        </Text>
        <Button label="Revogar" kind="danger" onPress={revoke} busy={busy} style={{ marginTop: 10 }} />
        <Button label="Cancelar" kind="secondary" onPress={() => setRevoking(null)} />
      </Sheet>
    </ScrollView>
  );
}
