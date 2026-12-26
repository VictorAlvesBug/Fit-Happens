import { Pressable, StyleSheet, Text, View } from "react-native";
import { Checkbox } from "@/components/DiarySheets";
import { usePalette } from "@/theme";
import { Skeleton } from "@/ui";

/**
 * Barra de cima da seleção, igual em todas as listas (como a galeria do Android):
 * à esquerda a caixa "selecionar tudo", a contagem e informações extras; à direita, Cancelar.
 */
export function SelectionHeader({
  count,
  info,
  infoLoading,
  allSelected,
  onToggleAll,
  onCancel,
}: {
  count: number;
  info?: string;
  /** A soma ainda está sendo calculada: mostra um espaço cinza no lugar do texto. */
  infoLoading?: boolean;
  allSelected: boolean;
  onToggleAll: () => void;
  onCancel: () => void;
}) {
  const c = usePalette();
  return (
    <View style={[s.bar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
      <Pressable
        onPress={onToggleAll}
        hitSlop={8}
        accessibilityRole="checkbox"
        accessibilityLabel="Todos"
        accessibilityState={{ checked: allSelected }}
        style={s.left}
      >
        <Checkbox on={allSelected} c={c} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[s.title, { color: c.text }]} accessibilityRole="header">
          {count} {count === 1 ? "selecionado" : "selecionados"}
        </Text>
        {infoLoading ? (
          <View style={{ marginTop: 4 }} accessibilityLabel="Calculando a soma">
            <Skeleton w={150} h={12} />
          </View>
        ) : info ? (
          <Text style={[s.info, { color: c.textMuted }]} numberOfLines={1}>
            {info}
          </Text>
        ) : null}
      </View>
      <Pressable onPress={onCancel} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancelar" style={s.cancel}>
        <Text style={{ color: c.primary, fontWeight: "700", fontSize: 15 }}>Cancelar</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, minHeight: 56, borderBottomWidth: 1 },
  left: { minWidth: 36, minHeight: 44, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 16, fontWeight: "700" },
  info: { fontSize: 12, marginTop: 1 },
  cancel: { minHeight: 44, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
});
