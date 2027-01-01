import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import type { ResolvedRecipe } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { MacroPanel } from "@/components/MacroPanel";
import { errorMessage } from "@/diaryActions";
import { fit4, fmt } from "@/format";
import { NUTRIENT_FIELDS } from "@/items";
import { usePalette } from "@/theme";
import { Avatar, Button, Card, useToast } from "@/ui";

type PublicRecipe = Omit<ResolvedRecipe, "ownerId" | "ingredients"> & { ingredients: Omit<ResolvedRecipe["ingredients"][number], "refId" | "origin">[] };
interface Payload {
  recipe: PublicRecipe;
  author: { handle: string; name: string; picture?: string };
  mine: boolean;
}

/** Receita publicada por outra pessoa: só leitura, com o cartão do autor no topo. */
export default function ReceitaPublicaScreen() {
  const c = usePalette();
  const { call } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    call<Payload>(`/api/recipes/public/${encodeURIComponent(id)}`)
      .then((r) => alive && setData(r))
      .catch((e: unknown) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (error) {
    return (
      <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background, padding: 12 }}>
        <Card>
          <Text style={{ fontSize: 15, color: c.text }}>{error}</Text>
        </Card>
      </SafeAreaView>
    );
  }
  if (!data) return <ActivityIndicator style={{ marginTop: 32 }} />;
  const { recipe, author } = data;
  const f = recipe.servingGrams / 100;
  const portion = (k: "kcal" | "carbsTotal" | "fat" | "protein") => recipe.per100g[k] * f;
  const rows = (["kcal", "carbsTotal", "fat", "protein"] as const).map((k) => {
    const nf = NUTRIENT_FIELDS.find((x) => x.key === k)!;
    return { key: k, label: nf.label, unit: nf.unit, value: fit4(portion(k)) };
  });
  const label = { fontSize: 12, fontWeight: "600", color: c.textMuted } as const;
  const box = { backgroundColor: c.surfaceAlt, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 } as const;

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
        <Card style={{ gap: 10 }}>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Ver perfil de ${author.name}`}
            onPress={() => router.push({ pathname: "/u/[handle]", params: { handle: author.handle } })}
            style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
          >
            <Avatar name={author.name} size={40} uri={author.picture} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }} numberOfLines={1}>
                {author.name}
              </Text>
              <Text style={{ fontSize: 12, color: c.textMuted }}>
                @{author.handle} · <Text style={{ color: c.primary }}>Ver perfil</Text>
              </Text>
            </View>
          </Pressable>
          <Text style={{ fontSize: 12, color: c.textSubtle }}>Criada em {new Date(recipe.createdAt).toLocaleDateString("pt-BR")}</Text>
          <View>
            <Text style={label}>Nome</Text>
            <View style={box}>
              <Text style={{ fontSize: 15, color: c.text }}>{recipe.name}</Text>
            </View>
          </View>
          {recipe.description ? (
            <View>
              <Text style={label}>Descrição</Text>
              <View style={box}>
                <Text style={{ fontSize: 15, lineHeight: 22, color: c.text }}>{recipe.description}</Text>
              </View>
            </View>
          ) : null}
        </Card>

        <Card style={{ gap: 10 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: c.text }}>Por porção ({fmt(recipe.servingGrams, 0)} g)</Text>
          <MacroPanel rows={rows} ring={{ kcal: portion("kcal"), carbs: portion("carbsTotal"), protein: portion("protein"), fat: portion("fat") }} />
        </Card>

        <Card style={{ gap: 0 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: c.text }}>Ingredientes</Text>
            <Text style={{ fontSize: 12, color: c.textMuted }}>{recipe.ingredients.length}</Text>
          </View>
          {recipe.ingredients.map((i, n) => {
            const g = i.grams / 100;
            return (
              <View key={n} style={{ paddingVertical: 10, borderTopWidth: n ? 1 : 0, borderTopColor: c.border }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                  <Text style={{ fontSize: 15, color: c.text, flexShrink: 1 }}>{i.name}</Text>
                  <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>{fmt(i.grams, 0)} g</Text>
                </View>
                <Text style={{ fontSize: 12, color: c.textMuted }}>
                  {fmt(i.per100g.kcal * g, 0)} kcal · C {fmt(i.per100g.carbsTotal * g, 0)} g · G {fmt(i.per100g.fat * g, 0)} g · P {fmt(i.per100g.protein * g, 0)} g
                </Text>
              </View>
            );
          })}
        </Card>
        <Button
          label={saving ? "Salvando…" : "Salvar nos meus itens"}
          disabled={saving || data.mine}
          onPress={async () => {
            setSaving(true);
            try {
              const r = await call<{ recipe: { _id: string } }>(`/api/recipes/public/${encodeURIComponent(id)}/copy`, { method: "POST", body: {} });
              toast({ message: "Receita salva nos seus itens" });
              router.replace({ pathname: "/recipe/[id]", params: { id: r.recipe._id } });
            } catch (e) {
              toast({ message: errorMessage(e), kind: "error" });
              setSaving(false);
            }
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
