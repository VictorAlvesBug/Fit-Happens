import type { ReactNode } from "react";
import { Animated, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useIsWide } from "@/useAppWidth";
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
  const wide = useIsWide();
  // Layout largo (web): janela no meio da tela, com o fundo escurecido, em vez de painel que sobe de baixo.
  if (wide)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: c.overlay }}>
        <Pressable style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} onPress={onClose} accessibilityLabel="Fechar" />
        <View style={{ width: 560, maxWidth: "100%", maxHeight: "92%", backgroundColor: c.surface, borderRadius: 18, padding: 20, borderWidth: 1, borderColor: c.border }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }} style={{ flexShrink: 1 }}>
            {children}
          </ScrollView>
        </View>
      </View>
    );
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
