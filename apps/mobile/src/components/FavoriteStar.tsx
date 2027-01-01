import { Pressable, type StyleProp, type ViewStyle } from "react-native";
import { errorMessage } from "@/diaryActions";
import { useFavorites } from "@/favorites";
import { usePalette } from "@/theme";
import { Icon, useToast } from "@/ui";

/** Estrelinha de favorito de um alimento ou receita; o mesmo botão vale em todas as telas. */
export function FavoriteStar({ id, name, size = 20, style }: { id: string; name: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const c = usePalette();
  const favs = useFavorites();
  const toast = useToast();
  const on = favs.isFavorite(id);
  return (
    <Pressable
      onPress={() => void favs.toggle(id).catch((e: unknown) => toast({ message: errorMessage(e), kind: "error" }))}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${on ? "Desfavoritar" : "Favoritar"} ${name}`}
      accessibilityState={{ selected: on }}
      style={[{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }, style]}
    >
      <Icon name={on ? "starFilled" : "star"} size={size} color={on ? c.primary : c.textMuted} />
    </Pressable>
  );
}
