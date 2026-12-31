import { useState, type ReactNode } from "react";
import { Image, Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/auth";
import { PrivateImage } from "./PrivateImage";

/** Foto em tela cheia (fundo preto): toque em qualquer lugar para fechar. `uri` com `private` usa o token do usuário. */
export function PhotoViewer({ uri, isPrivate, visible, onClose, label }: { uri: string; isPrivate?: boolean; visible: boolean; onClose: () => void; label?: string }) {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const props = { style: { flex: 1 }, resizeMode: "contain", accessibilityIgnoresInvertColors: true, accessibilityLabel: label } as const;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: "#000000", paddingTop: insets.top, paddingBottom: insets.bottom }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Fechar foto">
        {visible && (isPrivate ? <PrivateImage {...props} uri={uri} token={token} /> : <Image {...props} source={{ uri }} />)}
        <View style={{ position: "absolute", top: insets.top + 12, right: 16, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Text style={{ color: "#ffffff", fontSize: 13 }}>Fechar ✕</Text>
        </View>
      </Pressable>
    </Modal>
  );
}

/** Envolve a miniatura: tocar nela abre a foto grande. */
export function EnlargeablePhoto({ uri, isPrivate, label, children }: { uri: string; isPrivate?: boolean; label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="imagebutton" accessibilityLabel={`${label ?? "Foto"}: ver em tamanho grande`}>
        {children}
      </Pressable>
      <PhotoViewer uri={uri} isPrivate={isPrivate} visible={open} onClose={() => setOpen(false)} label={label} />
    </>
  );
}
