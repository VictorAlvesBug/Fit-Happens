import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { usePalette } from "@/theme";

export default function RootLayout() {
  const c = usePalette();
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.background },
          headerTintColor: c.text,
          contentStyle: { backgroundColor: c.background },
        }}
      >
        <Stack.Screen name="index" options={{ title: "Diário" }} />
      </Stack>
    </>
  );
}
