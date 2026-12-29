import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/auth";
import { GoogleWebButton } from "@/components/GoogleWebButton";
import { Logo } from "@/components/Logo";
import { usePalette, type Palette } from "@/theme";
import { useIsWide } from "@/useAppWidth";

export default function LoginScreen() {
  const c = usePalette();
  const s = styles(c);
  const { signIn, signInWithIdToken, retry, busy, error } = useAuth();
  const wide = useIsWide();
  const connectionError = error?.startsWith("Sem conexão");

  return (
    <SafeAreaView style={[s.container, wide && { alignItems: "center", justifyContent: "center" }]}>
      {/* Layout largo: cartão centralizado de 420 px; no celular, a tela inteira como sempre. */}
      <View style={wide ? s.wideCard : { flex: 1, justifyContent: "space-between", alignSelf: "stretch" }}>
      <View style={wide ? s.heroWide : s.hero}>
        <Logo size={96} color={c.primary} />
        <Text style={s.title}>Fit Happens</Text>
        <Text style={s.subtitle}>Seu diário de calorias e macros.</Text>
      </View>

      <View style={s.actions}>
        {error && <Text style={s.error}>{error}</Text>}

        {Platform.OS === "web" && !connectionError ? (
          busy ? <ActivityIndicator color={c.primary} /> : <GoogleWebButton onCredential={signInWithIdToken} />
        ) : (
        <Pressable
          style={({ pressed }) => [s.button, (pressed || busy) && s.buttonPressed]}
          onPress={connectionError ? retry : signIn}
          disabled={busy}
          accessibilityRole="button"
        >
          {busy ? (
            <ActivityIndicator color="#1F1F1F" />
          ) : (
            <Text style={s.buttonText}>{connectionError ? "Tentar de novo" : "Entrar com Google"}</Text>
          )}
        </Pressable>
        )}
        {connectionError && Platform.OS !== "web" && (
          <Pressable onPress={signIn} disabled={busy} hitSlop={8}>
            <Text style={s.link}>Entrar com Google</Text>
          </Pressable>
        )}
      </View>
      </View>
    </SafeAreaView>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background, padding: 24, justifyContent: "space-between" },
    hero: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 },
    wideCard: { width: "100%", maxWidth: 420, backgroundColor: c.surface, borderRadius: 16, borderWidth: 1, borderColor: c.border, padding: 32, gap: 28 },
    heroWide: { alignItems: "center", gap: 12 },
    title: { color: c.text, fontSize: 34, fontWeight: "800" },
    subtitle: { color: c.textMuted, fontSize: 16 },
    actions: { gap: 16, paddingBottom: 24 },
    error: { color: c.negative, textAlign: "center" },
    button: {
      backgroundColor: "#FFFFFF",
      borderRadius: 12,
      paddingVertical: 16,
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.border,
    },
    buttonPressed: { opacity: 0.7 },
    buttonText: { color: "#1F1F1F", fontSize: 16, fontWeight: "600" },
    link: { color: c.primary, textAlign: "center", fontWeight: "600" },
  });
