import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import type { Food } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { rememberFoods } from "@/foodCache";
import { fmt } from "@/format";
import { usePalette, type Palette } from "@/theme";

/** Busca de alimentos (meus, TACO e cache do Open Food Facts). Sem texto, mostra os recentes. */
export default function AddFoodScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { call } = useAuth();
  const { date, meal } = useLocalSearchParams<{ date: string; meal: string }>();
  const [query, setQuery] = useState("");
  const [foods, setFoods] = useState<Food[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    const id = ++requestId.current;
    const timer = setTimeout(
      async () => {
        setLoading(true);
        try {
          const res = await call<{ foods: Food[] }>(`/api/foods/search?q=${encodeURIComponent(query.trim())}`);
          if (id !== requestId.current) return;
          rememberFoods(res.foods);
          setFoods(res.foods);
          setError(null);
        } catch (e) {
          if (id === requestId.current) setError(e instanceof Error ? e.message : String(e));
        } finally {
          if (id === requestId.current) setLoading(false);
        }
      },
      query.trim() ? 300 : 0,
    );
    return () => clearTimeout(timer);
  }, [query, call]);

  const empty = !loading && !error && foods.length === 0;

  return (
    <View style={s.container}>
      <TextInput
        style={s.input}
        value={query}
        onChangeText={setQuery}
        placeholder="Buscar alimento (ex.: arroz cozido)"
        placeholderTextColor={c.textMuted}
        autoFocus
        autoCorrect={false}
        returnKeyType="search"
      />
      {!query.trim() && foods.length > 0 && <Text style={s.section}>Recentes</Text>}
      {loading && foods.length === 0 && <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />}
      {error && <Text style={s.error}>{error}</Text>}
      {empty && (
        <Text style={s.hint}>
          {query.trim() ? "Nenhum alimento encontrado." : "Busque pelo nome. Os alimentos que você lançar aparecem aqui."}
        </Text>
      )}
      <FlatList
        data={foods}
        keyExtractor={(f) => f._id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [s.item, pressed && { opacity: 0.6 }]}
            onPress={() => router.push({ pathname: "/quantity", params: { foodId: item._id, date, meal } })}
          >
            <Text style={s.name}>{item.name}</Text>
            <Text style={s.meta}>
              {item.brand ? `${item.brand} · ` : ""}
              {fmt(item.per100g.kcal, 0)} kcal · C {fmt(item.per100g.carbsTotal)} · G {fmt(item.per100g.fat)} · P{" "}
              {fmt(item.per100g.protein)} por 100 g
              {item.ownerId ? " · meu" : ""}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    container: { flex: 1, padding: 16, gap: 8 },
    input: {
      backgroundColor: c.surface,
      color: c.text,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 16,
      borderWidth: 1,
      borderColor: c.border,
    },
    section: { color: c.textMuted, fontWeight: "600", marginTop: 8 },
    item: { paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
    name: { color: c.text, fontSize: 15, fontWeight: "500" },
    meta: { color: c.textMuted, fontSize: 12, marginTop: 2 },
    hint: { color: c.textMuted, textAlign: "center", marginTop: 24 },
    error: { color: c.negative, textAlign: "center", marginTop: 12 },
  });
