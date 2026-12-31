import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { showAlert } from "@/alert";
import { useDiary } from "@/diary";
import { usePalette } from "@/theme";
import { queueNotice, reviewNotice } from "@/writeQueue";
import { NavPressable } from "@/components/NavPressable";

/**
 * Aviso no Diário sobre alterações feitas sem conexão: quantas esperam envio (elas vão sozinhas
 * quando a rede volta) e quantas a API recusou (dá para ver o motivo e descartar).
 */
export function OfflineQueueBanner() {
  const c = usePalette();
  const { queue, flushQueue, discardRefused } = useDiary();
  const text = queueNotice(queue);
  const review = queue.review.length > 0 ? (
    <NavPressable
      href={"/review"}
      accessibilityRole="button"
      accessibilityLabel="Para revisar"
      style={{ marginHorizontal: 16, marginBottom: 8, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
    >
      <Text style={{ color: c.text, fontSize: 14 }}>
        <Text style={{ fontWeight: "700" }}>Para revisar</Text>
        <Text style={{ color: c.textMuted }}> · {reviewNotice(queue.review.length)}</Text>
      </Text>
      <Text style={{ color: c.textMuted }}>›</Text>
    </NavPressable>
  ) : null;
  if (!text) return review;
  const refused = queue.refused;
  const showRefused = () =>
    showAlert(
      "Alterações recusadas",
      refused.map((w) => `• ${w.label}: ${w.error}`).join("\n"),
      [
        { text: "Descartar", style: "destructive", onPress: discardRefused },
        { text: "Fechar", style: "cancel" },
      ],
    );
  return (
    <>
    <View
      accessibilityRole="alert"
      style={{
        marginHorizontal: 16,
        marginBottom: 8,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        backgroundColor: c.surfaceAlt,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
      }}
    >
      <Text style={{ flex: 1, color: refused.length ? c.negative : c.textMuted, fontSize: 13 }}>{text}</Text>
      {queue.pending.length > 0 && (
        <Pressable onPress={() => void flushQueue()} hitSlop={8} accessibilityRole="button" accessibilityLabel="Enviar alterações agora">
          <Text style={{ color: c.primary, fontSize: 13, fontWeight: "700" }}>Enviar agora</Text>
        </Pressable>
      )}
      {refused.length > 0 && (
        <Pressable onPress={showRefused} hitSlop={8} accessibilityRole="button" accessibilityLabel="Ver alterações recusadas">
          <Text style={{ color: c.primary, fontSize: 13, fontWeight: "700" }}>Ver</Text>
        </Pressable>
      )}
    </View>
    {review}
    </>
  );
}
