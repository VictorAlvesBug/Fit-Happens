import { Pressable, Text, View } from "react-native";
import { useAppUpdate } from "@/appUpdate";
import { usePalette } from "@/theme";

/** Faixa no topo do Diário: há versão nova do app. A pessoa pode fechar; o aviso continua em Ajustes. */
export function UpdateBanner() {
  const c = usePalette();
  const { showBanner, dismiss, start, ready, restart } = useAppUpdate();
  if (!showBanner) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{ marginHorizontal: 16, marginBottom: 8, paddingVertical: 9, paddingLeft: 12, paddingRight: 8, borderRadius: 14, backgroundColor: ready ? c.positiveSoft : c.primarySoft, flexDirection: "row", alignItems: "center", gap: 10 }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 13.5, fontWeight: "700" }}>{ready ? "Atualização pronta" : "Nova versão disponível"}</Text>
        <Text style={{ color: c.textMuted, fontSize: 12 }}>{ready ? "Já baixamos. Reinicie quando for um bom momento" : "O download é feito em segundo plano, sem interromper o app"}</Text>
      </View>
      <Pressable onPress={() => void (ready ? restart() : start())} accessibilityRole="button" accessibilityLabel={ready ? "Reiniciar" : "Atualizar"} style={{ backgroundColor: c.primary, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 12 }}>
        <Text style={{ color: c.onPrimary, fontSize: 13, fontWeight: "700" }}>{ready ? "Reiniciar" : "Atualizar"}</Text>
      </Pressable>
      {!ready && <Pressable onPress={dismiss} hitSlop={8} accessibilityRole="button" accessibilityLabel="Fechar aviso de atualização">
        <Text style={{ color: c.textMuted, fontSize: 20, paddingHorizontal: 4 }}>×</Text>
      </Pressable>}
    </View>
  );
}
