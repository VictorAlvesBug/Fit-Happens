import { useEffect } from "react";
import { ActivityIndicator, AppState, Platform, Pressable, View } from "react-native";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { AuthProvider, useAuth } from "@/auth";
import { DiaryProvider } from "@/diary";
import { StreakProvider } from "@/streak";
import { flushOutbox } from "@/feedback";
import { ThemePreferenceProvider, useIsDark, usePalette } from "@/theme";
import { ToastProvider } from "@/ui";
import { useIsWide } from "@/useAppWidth";

export default function RootLayout() {
  return (
    <KeyboardProvider>
    <AuthProvider>
      <Themed>
        <ToastProvider>
          <DiaryProvider>
            <StreakProvider>
              <Routes />
            </StreakProvider>
          </DiaryProvider>
        </ToastProvider>
      </Themed>
    </AuthProvider>
    </KeyboardProvider>
  );
}

/** Aplica o tema escolhido pelo usuário (Automático segue o celular). */
function Themed({ children }: { children: React.ReactNode }) {
  const pref = useAuth().user?.settings.theme ?? "system";
  return <ThemePreferenceProvider value={pref}>{children}</ThemePreferenceProvider>;
}

/** Sem sessão, só a tela de login fica acessível; com sessão, as abas do app. */
function Routes() {
  const c = usePalette();
  const dark = useIsDark();
  const wide = useIsWide();
  const { status, user, token } = useAuth();

  // Web: barras de rolagem finas, nas cores do tema escolhido (public/index.html usa estas variáveis).
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const root = document.documentElement.style;
    root.setProperty("--sb-thumb", `${c.textSubtle}88`);
    root.setProperty("--sb-thumb-hover", c.textMuted);
    root.setProperty("--sb-track", "transparent");
    root.colorScheme = dark ? "dark" : "light";
  }, [c.textSubtle, c.textMuted, dark]);

  // Mensagem de feedback guardada por falta de internet: tenta enviar ao abrir o app e ao voltar para ele.
  useEffect(() => {
    if (status !== "signedIn" || !user) return;
    void flushOutbox(user._id, token);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void flushOutbox(user._id, token);
    });
    return () => sub.remove();
  }, [status, user?._id, token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.background }}>
        <ActivityIndicator color={c.primary} size="large" />
      </View>
    );
  }

  const signedIn = status === "signedIn";
  // Layout largo (web ≥ 900 px): estas telas abrem num painel à direita, com o app (e o menu lateral) ao fundo.
  const panel = wide ? ({ presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } } as const) : {};
  // O fundo escurecido e o painel de 560 px (clique fora fecha). Só para as telas que usam `...panel`.
  const PANEL_ROUTES = new Set(["add", "conta", "review", "sequencia", "conquistas", "avisos", "lembretes", "acesso-assistente", "feedback", "food/[id]", "recipe/[id]", "metas", "refeicoes", "nutrientes", "body/new", "body/[id]", "body/compare"]);
  const screenLayout = ({ children, route }: { children: React.ReactElement; route: { name: string } }): React.ReactElement =>
    wide && PANEL_ROUTES.has(route.name) ? (
      <View style={{ flex: 1, flexDirection: "row" }}>
        <Pressable
          accessibilityLabel="Fechar painel"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", cursor: "default" } as object}
        />
        <View style={{ width: 560, maxWidth: "100%", backgroundColor: route.name === "add" ? c.surface : c.background, borderLeftWidth: 1, borderLeftColor: c.border }}>{children}</View>
      </View>
    ) : (
      children
    );
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack
        screenLayout={screenLayout}
        screenOptions={{
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.background },
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="add" options={{ headerShown: false, contentStyle: { backgroundColor: c.surface }, ...panel }} />
          <Stack.Screen
            name="quantity"
            options={{ presentation: "transparentModal", animation: "slide_from_bottom", headerShown: false, contentStyle: { backgroundColor: "transparent" } }}
          />
          <Stack.Screen
            name="quick"
            options={{ presentation: "transparentModal", animation: "slide_from_bottom", headerShown: false, contentStyle: { backgroundColor: "transparent" } }}
          />
          <Stack.Screen name="scan" options={{ headerShown: false, animation: "fade" }} />
          <Stack.Screen name="camera" options={{ headerShown: false, animation: "fade" }} />
          <Stack.Screen
            name="entry/[id]"
            options={{ presentation: "transparentModal", animation: "slide_from_bottom", headerShown: false, contentStyle: { backgroundColor: "transparent" } }}
          />
          <Stack.Screen name="conta" options={{ title: "Conta", ...panel }} />
          <Stack.Screen name="review" options={{ title: "Para revisar", ...panel }} />
          <Stack.Screen name="sequencia" options={{ title: "Sequência", ...panel }} />
          <Stack.Screen name="conquistas" options={{ title: "Conquistas", ...panel }} />
          <Stack.Screen name="avisos" options={{ title: "Notificações", ...panel }} />
          <Stack.Screen name="lembretes" options={{ title: "Lembretes de refeição", ...panel }} />
          <Stack.Screen name="acesso-assistente" options={{ title: "Acesso para assistente", ...panel }} />
          <Stack.Screen name="admin" options={{ title: "Administração" }} />
          <Stack.Screen name="admin-avisos" options={{ title: "Administração › Avisos" }} />
          <Stack.Screen name="admin-feedback" options={{ title: "Administração › Feedback" }} />
          <Stack.Screen name="admin-numeros" options={{ title: "Administração › Contas" }} />
          <Stack.Screen name="feedback" options={{ title: "Enviar feedback", ...panel }} />
          <Stack.Screen name="food/[id]" options={{ title: "Alimento", ...panel }} />
          <Stack.Screen name="recipe/[id]" options={{ title: "Receita", ...panel }} />
          <Stack.Screen
            name="pick-ingredient"
            options={{ presentation: "transparentModal", animation: "slide_from_bottom", headerShown: false, contentStyle: { backgroundColor: "transparent" } }}
          />
          <Stack.Screen name="metas" options={{ title: "Metas do dia", ...panel }} />
          <Stack.Screen name="refeicoes" options={{ title: "Refeições", ...panel }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="nutrientes" options={{ headerShown: false, ...panel }} />
          <Stack.Screen name="body/new" options={{ headerShown: false, ...panel }} />
          <Stack.Screen name="body/[id]" options={{ headerShown: false, ...panel }} />
          <Stack.Screen name="body/compare" options={{ headerShown: false, ...panel }} />
          <Stack.Screen name="importar" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
