import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePalette } from "@/theme";
import { Icon, type IconName } from "@/ui";

export interface SelectionAction {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** Não vale para os itens marcados (fica apagado). */
  disabled?: boolean;
  danger?: boolean;
}

/** Barra de ações da seleção: ocupa o lugar do menu inferior e traz todas as ações dos itens marcados. */
export function SelectionBar({ actions }: { actions: SelectionAction[] }) {
  const c = usePalette();
  const bottom = useSafeAreaInsets().bottom;
  return (
    <View style={[styles.bar, { backgroundColor: c.surface, borderTopColor: c.border, paddingBottom: 6 + bottom }]}>
      {actions.map((a) => {
        const color = a.danger ? c.negative : c.text;
        return (
          <Pressable
            key={a.label}
            onPress={a.onPress}
            disabled={a.disabled}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            accessibilityState={{ disabled: !!a.disabled }}
            style={[styles.button, a.disabled && { opacity: 0.35 }]}
          >
            <Icon name={a.icon} size={22} color={color} />
            <Text style={[styles.label, { color }]}>{a.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", justifyContent: "space-around", paddingTop: 6, borderTopWidth: 1 },
  button: { alignItems: "center", justifyContent: "center", minWidth: 64, minHeight: 52, gap: 2 },
  label: { fontSize: 12, fontWeight: "600" },
});
