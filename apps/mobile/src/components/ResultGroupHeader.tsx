import { Pressable, Text, View } from "react-native";
import { usePalette } from "@/theme";
import { Icon } from "@/ui";

/** Cabeçalho recolhível de um grupo de resultados da busca. */
export function ResultGroupHeader({ title, count, open, onToggle }: { title: string; count: number; open: boolean; onToggle: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${count} ${count === 1 ? "receita" : "receitas"}`}
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [
        { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingTop: 8 },
        pressed && { opacity: 0.6 },
      ]}
    >
      <View style={open ? undefined : { transform: [{ rotate: "-90deg" }] }}>
        <Icon name="chevronDown" size={18} color={c.textMuted} />
      </View>
      <Text style={{ color: c.textMuted, fontSize: 13, fontWeight: "700", flex: 1 }}>
        {title} ({count})
      </Text>
    </Pressable>
  );
}
