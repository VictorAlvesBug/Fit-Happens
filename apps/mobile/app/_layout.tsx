import { useEffect, useState } from "react";
import { ActivityIndicator, AppState, Platform, Pressable, Text, View } from "react-native";
import { StaticSideMenu } from "@/components/SideMenu";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { AuthProvider, useAuth } from "@/auth";
import { AppUpdateProvider, useAppUpdate } from "@/appUpdate";
import { UpdateRequired } from "@/components/UpdateRequired";
import { DiaryProvider } from "@/diary";
import { StreakProvider } from "@/streak";
import { flushOutbox } from "@/feedback";
import { ThemePreferenceProvider, useIsDark, usePalette } from "@/theme";
import { Icon, ToastProvider } from "@/ui";
import { PendingDraftsSheet } from "@/components/PendingDraftsSheet";
import { useIsWide } from "@/useAppWidth";

export default function RootLayout() {
  return (
    <KeyboardProvider>
    <AuthProvider>
      <Themed>
        <ToastProvider>
          <DiaryProvider>
            <StreakProvider>
              <AppUpdateProvider>
                <Routes />
              </AppUpdateProvider>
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

/** Não desenha nada: só entrega as opções do cabeçalho do Stack para o layout largo redesenhá-lo dentro do conteúdo. */
function CaptureHeader({ routeKey, options, onChange }: { routeKey: string; options: Record<string, unknown>; onChange: (key: string, options: Record<string, unknown>) => void }) {
  useEffect(() => onChange(routeKey, options));
  return null;
}

/** Sem sessão, só a tela de login fica acessível; com sessão, as abas do app. */
function Routes() {
  const c = usePalette();
  const dark = useIsDark();
  const wide = useIsWide();
  const { status, user, token } = useAuth();
  const update = useAppUpdate();
  // Opções (título, botões) das telas com cabeçalho no layout largo, lidas pelo `header` do Stack e redesenhadas dentro do conteúdo.
  const [headerOptions, setHeaderOptions] = useState<Record<string, Record<string, unknown>>>({});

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

  // Build abaixo do mínimo definido na Administração: nada do app abre até atualizar.
  if (update.level === "required") return <UpdateRequired />;

  if (status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.background }}>
        <ActivityIndicator color={c.primary} size="large" />
      </View>
    );
  }

  const signedIn = status === "signedIn";
  // Layout largo (web ≥ 900 px): estas telas abrem num painel à direita, com o app (e o menu lateral) ao fundo.
  const modalHeader = wide ? ({ headerShown: false } as const) : {};
  const panel = wide ? ({ presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } } as const) : {};
  // O fundo escurecido e o painel de 560 px (clique fora fecha). Só para as telas que usam `...panel`.
  // Como cada tela abre no layout largo: gaveta à direita (+ Adicionar), janela centralizada (telas curtas de uma tarefa)
  // ou tela dedicada, com o menu lateral e a área de origem destacada.
  const DRAWER_ROUTES = new Set(["add"]);
  const MODAL_TITLES: Record<string, string> = {
    review: "Para revisar",
    sequencia: "Sequência",
    avisos: "Notificações",
    lembretes: "Lembretes de refeição",
    "acesso-assistente": "Acesso para assistente",
    feedback: "Enviar feedback",
  };
  const DEDICATED: Record<string, string> = {
    conta: "ajustes",
    conquistas: "ajustes",
    admin: "ajustes",
    "admin-avisos": "ajustes",
    "admin-feedback": "ajustes",
    "admin-numeros": "ajustes",
    "admin-criadores": "ajustes",
    perfil: "ajustes",
    "food/[id]": "itens",
    "recipe/[id]": "itens",
    "u/[handle]": "itens",
    "recipe/public/[id]": "itens",
    metas: "ajustes",
    refeicoes: "ajustes",
    nutrientes: "index",
    "body/new": "corpo",
    "body/[id]": "corpo",
    "body/compare": "corpo",
  };
  const closePanel = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const backdrop = (
    <Pressable
      accessibilityLabel="Fechar painel"
      onPress={closePanel}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.45)", cursor: "default" } as object}
    />
  );
  // Telas dedicadas com cabeçalho: no layout largo o cabeçalho do Stack ocuparia a janela toda, por cima do menu lateral.
  // Elas o escondem (screenOptions) e o cabeçalho passa a ser desenhado aqui, dentro da área de conteúdo.
  const HEADER_ROUTES = new Set(["conta", "perfil", "conquistas", "admin", "admin-avisos", "admin-feedback", "admin-numeros", "admin-criadores", "food/[id]", "recipe/[id]", "u/[handle]", "recipe/public/[id]", "metas", "refeicoes"]);
  const sameOptions = (a: Record<string, unknown> | undefined, b: Record<string, unknown>) =>
    !!a && Object.keys(b).length === Object.keys(a).length && Object.keys(b).every((k) => a[k] === b[k]);
  const contentHeader = (options: Record<string, unknown>): React.ReactElement => {
    const renderTitle = options.headerTitle as ((p: { children: string }) => React.ReactNode) | string | undefined;
    const title = typeof options.title === "string" ? options.title : "";
    const renderRight = options.headerRight as ((p: object) => React.ReactNode) | undefined;
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, minHeight: 60, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <Pressable onPress={closePanel} accessibilityRole="button" accessibilityLabel="Voltar" hitSlop={8} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
          <Icon name="chevronLeft" size={24} color={c.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          {typeof renderTitle === "function" ? (
            renderTitle({ children: title })
          ) : (
            <Text numberOfLines={1} style={{ color: c.text, fontSize: 17, fontWeight: "700" }}>{title}</Text>
          )}
        </View>
        {renderRight ? renderRight({}) : null}
      </View>
    );
  };
  const screenLayout = ({ children, route }: { children: React.ReactElement; route: { name: string; key: string } }): React.ReactElement => {
    if (!wide) return children;
    const name = route.name;
    if (DRAWER_ROUTES.has(name))
      return (
        <View style={{ flex: 1, flexDirection: "row" }}>
          <Pressable accessibilityLabel="Fechar painel" onPress={closePanel} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)", cursor: "default" } as object} />
          <View style={{ width: 560, maxWidth: "100%", backgroundColor: c.surface, borderLeftWidth: 1, borderLeftColor: c.border }}>{children}</View>
        </View>
      );
    if (MODAL_TITLES[name])
      return (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          {backdrop}
          <View style={{ width: 560, maxWidth: "100%", maxHeight: "92%", flex: 1, backgroundColor: c.background, borderRadius: 18, borderWidth: 1, borderColor: c.border, overflow: "hidden" }}>
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.border, backgroundColor: c.surface }}>
              <Text style={{ flex: 1, fontSize: 17, fontWeight: "700", color: c.text }}>{MODAL_TITLES[name]}</Text>
              <Pressable onPress={closePanel} accessibilityRole="button" accessibilityLabel="Fechar" hitSlop={10}>
                <Text style={{ fontSize: 22, color: c.textMuted }}>×</Text>
              </Pressable>
            </View>
            <View style={{ flex: 1 }}>{children}</View>
          </View>
        </View>
      );
    const area = DEDICATED[name];
    if (area)
      return (
        <View style={{ flex: 1, flexDirection: "row" }}>
          <StaticSideMenu active={area} />
          <View style={{ flex: 1, backgroundColor: c.background }}>
            {HEADER_ROUTES.has(name) ? contentHeader(headerOptions[route.key] ?? {}) : null}
            <View style={{ flex: 1, width: "100%", maxWidth: 760, alignSelf: "center" }}>{children}</View>
          </View>
        </View>
      );
    return children;
  };
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      {signedIn && <PendingDraftsSheet />}
      <Stack
        screenLayout={screenLayout}
        screenOptions={({ route }) => ({
          // O `header` só devolve as opções para o layout (acima) e não ocupa espaço.
          ...(wide && HEADER_ROUTES.has(route.name)
            ? {
                header: ({ options }: { options: object }) => (
                  <CaptureHeader routeKey={route.key} options={options as Record<string, unknown>} onChange={(k, o) => setHeaderOptions((prev) => (sameOptions(prev[k], o) ? prev : { ...prev, [k]: o }))} />
                ),
              }
            : {}),
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: c.background },
        })}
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
          <Stack.Screen name="conta" options={{ title: "Conta" }} />
          <Stack.Screen name="perfil" options={{ title: "Editar perfil" }} />
          <Stack.Screen name="review" options={{ title: "Para revisar", ...panel, ...modalHeader }} />
          <Stack.Screen name="sequencia" options={{ title: "Sequência", ...panel, ...modalHeader }} />
          <Stack.Screen name="conquistas" options={{ title: "Conquistas" }} />
          <Stack.Screen name="avisos" options={{ title: "Notificações", ...panel, ...modalHeader }} />
          <Stack.Screen name="lembretes" options={{ title: "Lembretes de refeição", ...panel, ...modalHeader }} />
          <Stack.Screen name="acesso-assistente" options={{ title: "Acesso para assistente", ...panel, ...modalHeader }} />
          <Stack.Screen name="admin" options={{ title: "Administração" }} />
          <Stack.Screen name="admin-avisos" options={{ title: "Administração › Avisos" }} />
          <Stack.Screen name="admin-feedback" options={{ title: "Administração › Feedback" }} />
          <Stack.Screen name="admin-numeros" options={{ title: "Administração › Contas" }} />
          <Stack.Screen name="admin-criadores" options={{ title: "Administração › Criadores" }} />
          <Stack.Screen name="admin-versao" options={{ title: "Administração › Versão do app" }} />
          <Stack.Screen name="admin-testadores" options={{ title: "Administração › Testadores" }} />
          <Stack.Screen name="feedback" options={{ title: "Enviar feedback", ...panel, ...modalHeader }} />
          <Stack.Screen name="food/[id]" options={{ title: "Alimento" }} />
          <Stack.Screen name="recipe/[id]" options={{ title: "Receita" }} />
          <Stack.Screen name="u/[handle]" options={{ title: "Perfil" }} />
          <Stack.Screen name="recipe/public/[id]" options={{ title: "Receita" }} />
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
