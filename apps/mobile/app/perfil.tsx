import { useRef, useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { PROFILE_BIO_MAX, PROFILE_LINKS_MAX, PROFILE_NAME_MAX, normalizeProfileUrl, type ProfileLinkKind, type User } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { TextInput } from "@/components/TextInput";
import { errorMessage } from "@/diaryActions";
import { leaveScreen } from "@/goals";
import { usePalette } from "@/theme";
import { Avatar, Button, Card, Icon, KeyboardSpacer, Select, useToast, webSwitch } from "@/ui";
import { useDiscardGuard } from "@/useDiscardGuard";

const KINDS: { value: ProfileLinkKind; label: string }[] = [
  { value: "instagram", label: "Instagram" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "site", label: "Site" },
  { value: "other", label: "Outro" },
];

/** Editar perfil: o que outras pessoas logadas veem. Começa desligado; o e-mail nunca aparece. */
export default function PerfilScreen() {
  const c = usePalette();
  const toast = useToast();
  const { user, call, setUser } = useAuth();
  const p = user?.profile;
  const [isPublic, setIsPublic] = useState(p?.public ?? false);
  const [name, setName] = useState(p?.displayName ?? user?.name ?? "");
  const [bio, setBio] = useState(p?.bio ?? "");
  const [links, setLinks] = useState<{ kind: ProfileLinkKind; url: string }[]>(p?.links ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const snapshot = JSON.stringify({ isPublic, name, bio, links });
  const base = useRef<string | null>(null);
  if (base.current === null) base.current = snapshot;
  const allowLeaving = useDiscardGuard(snapshot !== base.current);
  if (!user) return null;

  const field = { borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, fontSize: 15, color: c.text, backgroundColor: c.surface } as const;
  const label = { fontSize: 12, fontWeight: "600", color: c.textMuted, marginBottom: 4 } as const;
  const setLink = (i: number, patch: Partial<{ kind: ProfileLinkKind; url: string }>) => setLinks((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const save = async () => {
    const cleanName = name.trim();
    if (!cleanName) return setError("Informe o nome que aparece no perfil.");
    for (let i = 0; i < links.length; i++) {
      if (!normalizeProfileUrl(links[i].url)) return setError(`Link ${i + 1}: informe um endereço https válido.`);
    }
    setError(null);
    setBusy(true);
    try {
      const body = { public: isPublic, displayName: cleanName, ...(bio.trim() ? { bio: bio.trim() } : {}), links: links.map((l) => ({ kind: l.kind, url: l.url.trim() })) };
      const r = await call<{ user: User }>("/api/me/profile", { method: "PATCH", body });
      setUser(r.user);
      allowLeaving();
      toast({ message: "Perfil salvo" });
      leaveScreen();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: c.text }}>Perfil público</Text>
              <Text style={{ fontSize: 12, color: c.textMuted }}>Outras pessoas logadas podem ver este perfil e suas receitas públicas.</Text>
            </View>
            <Switch value={isPublic} onValueChange={setIsPublic} accessibilityLabel="Perfil público" trackColor={{ false: "#71717A", true: "#2563EB" }} thumbColor="#fff" {...webSwitch} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Avatar name={name || user.name} size={56} uri={user.picture} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: "600", color: c.text }}>@{user.handle}</Text>
              <Text style={{ fontSize: 12, color: c.textMuted }}>Foto da conta Google. O @usuário se troca em Conta.</Text>
            </View>
          </View>
          <View>
            <Text style={label}>Nome</Text>
            <TextInput value={name} onChangeText={setName} maxLength={PROFILE_NAME_MAX} accessibilityLabel="Nome" style={field} />
          </View>
          <View>
            <Text style={label}>Sobre (opcional)</Text>
            <TextInput value={bio} onChangeText={setBio} maxLength={PROFILE_BIO_MAX} multiline accessibilityLabel="Sobre" style={{ ...field, minHeight: 88, paddingTop: 10, textAlignVertical: "top" }} />
            <Text style={{ fontSize: 12, color: c.textSubtle, alignSelf: "flex-end", marginTop: 2 }}>
              {bio.length}/{PROFILE_BIO_MAX}
            </Text>
          </View>
        </Card>

        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: c.text }}>Links</Text>
            <Text style={{ fontSize: 12, color: c.textMuted }}>
              {links.length} de {PROFILE_LINKS_MAX}
            </Text>
          </View>
          {links.map((l, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 128 }}>
                <Select<ProfileLinkKind> options={KINDS} value={l.kind} onChange={(kind) => setLink(i, { kind })} label={`Tipo do link ${i + 1}`} />
              </View>
              <TextInput
                value={l.url}
                onChangeText={(url) => setLink(i, { url })}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                maxLength={200}
                placeholder="instagram.com/seu-perfil"
                accessibilityLabel={`Endereço do link ${i + 1}`}
                style={{ ...field, flex: 1, minWidth: 0 }}
              />
              <Pressable accessibilityRole="button" accessibilityLabel={`Remover link ${i + 1}`} hitSlop={8} onPress={() => setLinks((ls) => ls.filter((_, j) => j !== i))}>
                <Icon name="trash" size={22} color={c.negative} />
              </Pressable>
            </View>
          ))}
          {links.length < PROFILE_LINKS_MAX ? <Button label="+ Adicionar link" kind="secondary" onPress={() => setLinks((ls) => [...ls, { kind: "site", url: "" }])} /> : null}
        </Card>

        {error ? <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text> : null}
        <Button label="Ver como outras pessoas veem" kind="secondary" onPress={() => router.push({ pathname: "/u/[handle]", params: { handle: user.handle ?? "" } })} disabled={!user.handle} />
        <Button label="Salvar" onPress={save} disabled={busy} />
        <KeyboardSpacer />
      </ScrollView>
    </SafeAreaView>
  );
}
