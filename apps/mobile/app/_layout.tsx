import { useEffect } from "react";
import { ActivityIndicator, AppState, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { AuthProvider, useAuth } from "@/auth";
import { DiaryProvider } from "@/diary";
import { StreakProvider } from "@/streak";
import { flushOutbox } from "@/feedback";
import { ThemePreferenceProvider, useIsDark, usePalette } from "@/theme";
import { ToastProvider } from "@/ui";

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
  const { status, user, token } = useAuth();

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
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.background },
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="add" options={{ headerShown: false, contentStyle: { backgroundColor: c.surface } }} />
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
          <Stack.Screen name="conta" options={{ title: "Conta" }} />
          <Stack.Screen name="planos" options={{ title: "Planos" }} />
          <Stack.Screen name="review" options={{ title: "Para revisar" }} />
          <Stack.Screen name="sequencia" options={{ title: "Sequência" }} />
          <Stack.Screen name="conquistas" options={{ title: "Conquistas" }} />
          <Stack.Screen name="avisos" options={{ title: "Notificações" }} />
          <Stack.Screen name="lembretes" options={{ title: "Lembretes de refeição" }} />
          <Stack.Screen name="acesso-assistente" options={{ title: "Acesso para assistente" }} />
          <Stack.Screen name="admin" options={{ title: "Administração" }} />
          <Stack.Screen name="admin-avisos" options={{ title: "Administração › Avisos" }} />
          <Stack.Screen name="admin-feedback" options={{ title: "Administração › Feedback" }} />
          <Stack.Screen name="admin-numeros" options={{ title: "Administração › Contas" }} />
          <Stack.Screen name="feedback" options={{ title: "Enviar feedback" }} />
          <Stack.Screen name="food/[id]" options={{ title: "Alimento" }} />
          <Stack.Screen name="recipe/[id]" options={{ title: "Receita" }} />
          <Stack.Screen
            name="pick-ingredient"
            options={{ presentation: "transparentModal", animation: "slide_from_bottom", headerShown: false, contentStyle: { backgroundColor: "transparent" } }}
          />
          <Stack.Screen name="metas" options={{ title: "Metas do dia" }} />
          <Stack.Screen name="refeicoes" options={{ title: "Refeições" }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="nutrientes" options={{ headerShown: false }} />
          <Stack.Screen name="body/new" options={{ headerShown: false }} />
          <Stack.Screen name="body/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="body/compare" options={{ headerShown: false }} />
          <Stack.Screen name="importar" options={{ headerShown: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
