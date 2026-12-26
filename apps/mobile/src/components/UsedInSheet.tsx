import { useEffect, useState } from "react";
import { SkeletonRows } from "@/ui";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import type { ResolvedRecipe } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { errorMessage } from "@/diaryActions";
import { usePalette } from "@/theme";

/** "Receitas que usam este item": minhas receitas que têm o alimento (ou a receita) como ingrediente. Tocar abre a receita. Fica dentro do painel "Onde foi usado". */
export function UsedInList({ onOpen, id }: { onOpen: () => void; id: string }) {
  const c = usePalette();
  const { call } = useAuth();
  const [recipes, setRecipes] = useState<ResolvedRecipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setRecipes(null);
    setError(null);
    call<{ recipes: ResolvedRecipe[] }>(`/api/recipes?uses=${encodeURIComponent(id)}`)
      .then((r) => alive && setRecipes(r.recipes))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [id, call]);

  return (
    <>
      {error ? (
        <Text style={{ color: c.negative, fontSize: 14 }}>{error}</Text>
      ) : recipes == null ? (
        <SkeletonRows count={3} />
      ) : recipes.length === 0 ? (
        <Text style={{ color: c.textMuted, textAlign: "center", marginVertical: 24 }}>Nenhuma receita sua usa este item.</Text>
      ) : (
        <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ paddingBottom: 8 }}>
          {recipes.map((r) => (
            <Pressable
              key={r._id}
              onPress={() => {
                onOpen();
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
    </>
  );
}
