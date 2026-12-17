import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import type { ResolvedRecipe } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { errorMessage } from "@/diaryActions";
import { usePalette } from "@/theme";
import { Sheet } from "@/ui";

/** "Receitas que usam este item": minhas receitas que têm o alimento (ou a receita) como ingrediente. Tocar abre a receita. */
export function UsedInSheet({ visible, onClose, id, title }: { visible: boolean; onClose: () => void; id: string; title: string }) {
  const c = usePalette();
  const { call } = useAuth();
  const [recipes, setRecipes] = useState<ResolvedRecipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setRecipes(null);
    setError(null);
    call<{ recipes: ResolvedRecipe[] }>(`/api/recipes?uses=${encodeURIComponent(id)}`)
      .then((r) => alive && setRecipes(r.recipes))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [visible, id, call]);

  return (
    <Sheet visible={visible} onClose={onClose} title="Receitas que usam este item">
      <Text style={{ fontSize: 13, color: c.textMuted, marginBottom: 6 }}>{title}</Text>
      {error ? (
        <Text style={{ color: c.negative, fontSize: 14 }}>{error}</Text>
      ) : recipes == null ? (
        <ActivityIndicator color={c.primary} />
      ) : recipes.length === 0 ? (
        <Text style={{ fontSize: 14, color: c.textMuted }}>Nenhuma receita sua usa este item.</Text>
      ) : (
        <ScrollView style={{ maxHeight: 360 }}>
          {recipes.map((r) => (
            <Pressable
              key={r._id}
              onPress={() => {
                onClose();
                router.push({ pathname: "/recipe/[id]", params: { id: r._id, view: "1" } });
              }}
              accessibilityRole="button"
              accessibilityLabel={`Abrir receita ${r.name}`}
              style={{ minHeight: 44, justifyContent: "center", paddingVertical: 8 }}
            >
              <View>
                <Text style={{ fontSize: 15, color: c.text }}>{r.name}</Text>
                <Text style={{ fontSize: 12, color: c.textMuted }}>{r.ingredients.find((i) => i.refId === id) ? `${Math.round(r.ingredients.find((i) => i.refId === id)!.grams)} g na receita` : ""}</Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </Sheet>
  );
}
