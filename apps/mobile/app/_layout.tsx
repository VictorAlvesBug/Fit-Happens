import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "@/auth";
import { usePalette } from "@/theme";

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="auto" />
      <Routes />
    </AuthProvider>
  );
}

/** Sem sessão, só a tela de login fica acessível; com sessão, o diário. */
function Routes() {
  const c = usePalette();
  const { status, signOut } = useAuth();

  if (status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.background }}>
        <ActivityIndicator color={c.primary} size="large" />
      </View>
    );
  }

  const signedIn = status === "signedIn";
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        contentStyle: { backgroundColor: c.background },
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen
          name="index"
          options={{
            title: "Diário",
            headerRight: () => (
              <Pressable onPress={signOut} hitSlop={12} accessibilityRole="button">
                <Text style={{ color: c.textMuted, fontWeight: "600" }}>Sair</Text>
              </Pressable>
            ),
          }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
