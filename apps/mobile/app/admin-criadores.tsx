import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { isValidHandle, type AdminCreator } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { TextInput } from "@/components/TextInput";
import { createdDate } from "@/format";
import { usePalette } from "@/theme";
import { Avatar, Button, Card, Icon, Sheet, useToast } from "@/ui";

/** Administração › Criadores: aprovar pelo @usuário e retirar (com confirmação). Nunca mostra e-mail. */
export default function AdminCriadoresScreen() {
  const c = usePalette();
  const { call } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState<AdminCreator[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AdminCreator | null>(null);

  const load = useCallback(async () => {
    try {
      setItems((await call<{ creators: AdminCreator[] }>("/api/admin/creators")).creators);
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

  const clean = handle.trim().replace(/^@/, "");
  const canApprove = isValidHandle(clean);

  const approve = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await call("/api/admin/creators", { method: "POST", body: { handle: clean } });
      setHandle("");
      toast({ message: `@${clean} aprovado.` });
      await load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Não foi possível aprovar.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await call(`/api/admin/creators/${encodeURIComponent(removing.handle)}`, { method: "DELETE" });
      toast({ message: `${removing.name} não pode mais publicar.` });
      setRemoving(null);
      await load();
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : "Não foi possível retirar.", kind: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>Aprovar criador</Text>
        <Text style={{ fontSize: 12, color: c.textMuted }}>Nome de usuário</Text>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <TextInput value={handle} onChangeText={(t) => { setHandle(t.replace(/\s/g, "")); setFormError(null); }} placeholder="@usuario" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Nome de usuário do criador" placeholderTextColor={c.textSubtle} style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, fontSize: 15, color: c.text, backgroundColor: c.surface }} />
          </View>
          <Button label="Aprovar" onPress={() => void approve()} disabled={!canApprove} busy={busy} />
        </View>
        {formError ? (
          <Text style={{ color: c.negative, fontSize: 13 }}>{formError}</Text>
        ) : (
          <Text style={{ fontSize: 12, color: c.textMuted, lineHeight: 17 }}>Digite o @usuário da pessoa, como aparece no perfil dela. Ela passa a poder publicar receitas.</Text>
        )}
      </Card>

      <Card style={{ gap: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 32 }}>
          <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>Aprovados</Text>
          {items && <Text style={{ fontSize: 13, color: c.textMuted }}>{items.length}</Text>}
        </View>
        {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
        {!items && !error && <ActivityIndicator color={c.primary} style={{ margin: 16 }} />}
        {items?.length === 0 && <Text style={{ color: c.textMuted, fontSize: 13, paddingVertical: 8 }}>Ninguém aprovado ainda.</Text>}
        {items?.map((it, i) => (
          <View key={it.handle} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.border }}>
            <Avatar name={it.name} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "600", color: c.text }}>{it.name}</Text>
              <Text style={{ fontSize: 12, color: c.textMuted }}>@{it.handle} · desde {createdDate(it.since)}</Text>
            </View>
            <Pressable onPress={() => setRemoving(it)} accessibilityRole="button" accessibilityLabel={`Retirar ${it.name}`} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="trash" size={22} color={c.negative} />
            </Pressable>
          </View>
        ))}
      </Card>

      <Sheet visible={!!removing} onClose={() => setRemoving(null)} title={removing ? `Retirar ${removing.name}?` : undefined}>
        <View style={{ gap: 12 }}>
          <Text style={{ color: c.textMuted, fontSize: 14, lineHeight: 20 }}>
            Ela deixa de poder publicar receitas. As receitas que já publicou continuam no ar até você decidir o que fazer com elas.
          </Text>
          <Button label="Retirar" kind="danger" onPress={() => void remove()} busy={busy} />
          <Button label="Cancelar" kind="secondary" onPress={() => setRemoving(null)} />
        </View>
      </Sheet>
    </ScrollView>
  );
}
