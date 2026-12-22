import type { ReactNode } from "react";
import { Animated, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePalette } from "@/theme";
import { KeyboardSpacer } from "@/ui";
import { ExpandedContext, PanelHandle, usePanelGesture } from "@/ui/panelGesture";

export { usePanelExpanded } from "@/ui/panelGesture";

/**
 * Painel que sobe de baixo numa tela própria (rota com presentation
 * "transparentModal"): a tela anterior fica escurecida ao fundo e tocar nela fecha.
 */
export function BottomPanel({ children, onClose = () => router.back() }: { children: ReactNode; onClose?: () => void }) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { translateY, expanded, handleProps } = usePanelGesture(onClose);
  return (
    <View style={{ flex: 1, backgroundColor: c.overlay }}>
      <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Fechar" />
      <Animated.View
        style={{
          transform: [{ translateY }],
          backgroundColor: c.surface,
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          paddingHorizontal: 20,
          paddingTop: 10,
          paddingBottom: 16 + insets.bottom,
          maxHeight: windowHeight - insets.top - 24,
        }}
      >
        <PanelHandle handleProps={handleProps} />
        <ExpandedContext.Provider value={expanded}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 12 }}
            style={{ maxHeight: expanded ? windowHeight - insets.top - 80 : Math.min(600, windowHeight - insets.top - 80), flexShrink: 1 }}
          >
            {children}
          </ScrollView>
        </ExpandedContext.Provider>
        {/* Teclado aberto: o painel sobe acima dele. */}
        <KeyboardSpacer minus={4 + insets.bottom} />
      </Animated.View>
    </View>
  );
}
