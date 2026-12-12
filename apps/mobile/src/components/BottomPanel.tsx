import type { ReactNode } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePalette } from "@/theme";
import { useKeyboardHeight } from "@/ui";

/**
 * Painel que sobe de baixo numa tela própria (rota com presentation
 * "transparentModal"): a tela anterior fica escurecida ao fundo e tocar nela fecha.
 */
export function BottomPanel({ children, onClose = () => router.back() }: { children: ReactNode; onClose?: () => void }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const { height: windowHeight } = useWindowDimensions();
  return (
    <View style={{ flex: 1, backgroundColor: c.overlay }}>
      <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Fechar" />
      <View
          style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            paddingHorizontal: 20,
            paddingTop: 10,
            // Teclado aberto: o painel sobe acima dele (ver useKeyboardHeight).
            paddingBottom: keyboard > 0 ? keyboard + 12 : 16 + insets.bottom,
          }}
        >
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 10 }} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }} style={{ maxHeight: Math.min(600, windowHeight - keyboard - insets.top - 80) }}>
            {children}
          </ScrollView>
      </View>
    </View>
  );
}
