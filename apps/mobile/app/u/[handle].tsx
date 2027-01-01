import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import type { ProfileLinkKind, PublicProfile, PublicRecipeSummary } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { errorMessage } from "@/diaryActions";
import { usePalette } from "@/theme";
import { Avatar, Card, SectionLabel } from "@/ui";

const KIND_LABEL: Record<ProfileLinkKind, string> = { instagram: "Instagram", youtube: "YouTube", tiktok: "TikTok", site: "Site", other: "Link" };

const monthYear = (iso: string) => {
  const [y, m] = iso.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "");
};

/** Perfil de outra pessoa: só o que ela escolheu publicar. Desligado = "Este perfil não está disponível". */
export default function PerfilPublicoScreen() {
  const c = usePalette();
  const { call } = useAuth();
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const [data, setData] = useState<{ profile: PublicProfile; preview: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    call<{ profile: PublicProfile; preview: boolean }>(`/api/users/${encodeURIComponent(handle)}`)
      .then((r) => alive && setData(r))
      .catch((e: unknown) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle]);

  // Receitas publicadas: 50 por vez, carrega mais ao chegar perto do fim da lista.
  const [recipes, setRecipes] = useState<PublicRecipeSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const loading = useRef(false);
  const loadMore = useCallback(
    (offset: number) => {
      if (loading.current) return;
      loading.current = true;
      call<{ recipes: PublicRecipeSummary[]; total: number; hasMore: boolean }>(`/api/users/${encodeURIComponent(handle)}/recipes?offset=${offset}`)
        .then((r) => {
          setRecipes((prev) => (offset ? [...prev, ...r.recipes] : r.recipes));
          setTotal(r.total);
          setHasMore(r.hasMore);
        })
        .catch(() => setHasMore(false))
        .finally(() => {
          loading.current = false;
        });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [handle],
  );
  useEffect(() => {
    if (data) loadMore(0);
  }, [data, loadMore]);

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
  const p = data.profile;
  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        contentContainerStyle={{ padding: 12, gap: 16 }}
        scrollEventThrottle={100}
        onScroll={(e) => {
          const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
          if (hasMore && contentOffset.y + layoutMeasurement.height > contentSize.height - 300) loadMore(recipes.length);
        }}
      >
        {data.preview ? (
          <Card style={{ borderColor: c.primary }}>
            <Text style={{ fontSize: 13, color: c.textMuted }}>Assim outras pessoas veem seu perfil quando ele estiver ligado. Hoje ele está desligado e só você vê.</Text>
          </Card>
        ) : null}
        <Card style={{ alignItems: "center", gap: 6 }}>
          <Avatar name={p.name} size={72} uri={p.picture} />
          <Text style={{ fontSize: 20, fontWeight: "700", color: c.text }}>{p.name}</Text>
          <Text style={{ fontSize: 13, color: c.textMuted }}>@{p.handle}</Text>
          <Text style={{ fontSize: 12, color: c.textSubtle }}>No app desde {monthYear(p.memberSince)}</Text>
        </Card>
        {p.bio ? (
          <View>
            <SectionLabel>Sobre</SectionLabel>
            <Card>
              <Text style={{ fontSize: 15, lineHeight: 22, color: c.text }}>{p.bio}</Text>
            </Card>
          </View>
        ) : null}
        {p.links.length ? (
          <View>
            <SectionLabel>Links · {p.links.length}</SectionLabel>
            <Card style={{ gap: 0, padding: 0 }}>
              {p.links.map((l, i) => (
                <Pressable
                  key={`${l.url}-${i}`}
                  accessibilityRole="link"
                  accessibilityLabel={`${KIND_LABEL[l.kind]}: ${l.url}`}
                  onPress={() => void Linking.openURL(l.url)}
                  style={{ paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}
                >
                  <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>{KIND_LABEL[l.kind]}</Text>
                  <Text style={{ fontSize: 13, color: c.primary }} numberOfLines={1}>
                    {l.url.replace(/^https:\/\//, "")}
                  </Text>
                </Pressable>
              ))}
            </Card>
          </View>
        ) : null}
        {total > 0 ? (
          <View>
            <SectionLabel>Receitas · {total}</SectionLabel>
            <View style={{ gap: 8 }}>
              {recipes.map((r) => (
                <Pressable
                  key={r._id}
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir receita ${r.name}`}
                  onPress={() => router.push({ pathname: "/recipe/public/[id]", params: { id: r._id } })}
                  style={{ backgroundColor: c.surface, borderRadius: 14, borderWidth: 1, borderColor: c.border, padding: 14, flexDirection: "row", alignItems: "center", gap: 12 }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }} numberOfLines={2}>
                      {r.name}
                    </Text>
                    <Text style={{ fontSize: 12, color: c.textMuted }}>
                      Rende {r.servings} {r.servings === 1 ? "porção" : "porções"} de {r.servingGrams} g
                    </Text>
                    <Text style={{ fontSize: 12, color: c.textMuted, marginTop: 2 }}>
                      C {r.perServing.carbs} g · G {r.perServing.fat} g · P {r.perServing.protein} g
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ fontSize: 20, fontWeight: "700", color: c.text }}>{r.perServing.kcal}</Text>
                    <Text style={{ fontSize: 11, color: c.textMuted }}>kcal por porção</Text>
                  </View>
                </Pressable>
              ))}
              {hasMore ? <ActivityIndicator style={{ marginVertical: 8 }} /> : null}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
