import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "@/auth";
import { openDiaryAt } from "@/diaryNav";
import { errorMessage } from "@/diaryActions";
import { brDate, dayName, fmt, todayISO } from "@/format";
import { usePalette } from "@/theme";
import { UsedInList } from "@/components/UsedInSheet";
import { Button, Segmented, Sheet, Tag, SkeletonRows } from "@/ui";

interface Row {
  _id: string;
  date: string;
  mealSlotId: string;
  grams: number;
  name: string;
  viaRecipe?: string;
  status?: "outdated" | "custom" | "deleted";
  customized?: boolean;
}
type Page = { rows: Row[]; more: boolean };

/**
 * "Onde foi usado": lançamentos de um alimento ou receita (direto ou dentro de uma receita
 * lançada). Só leitura. Começa nos dias mais próximos de hoje e carrega mais antigos ou mais
 * novos sob demanda. Tocar num dia abre o Diário nele.
 */
export function UsageSheet({ visible, onClose, type, id, title }: { visible: boolean; onClose: () => void; type: "food" | "recipe"; id: string; title: string }) {
  const c = usePalette();
  const { call, user } = useAuth();
  const today = useMemo(() => todayISO(), [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const [past, setPast] = useState<Row[]>([]);
  const [future, setFuture] = useState<Row[]>([]);
  const [morePast, setMorePast] = useState(false);
  const [moreFuture, setMoreFuture] = useState(false);
  const [loading, setLoading] = useState(false);
  const [first, setFirst] = useState(true);
  const [tab, setTab] = useState<"entries" | "recipes">("entries");
  const [error, setError] = useState<string | null>(null);
  const meals = user?.settings.mealSlots ?? [];

  const fetchPage = useCallback(
    (dir: "past" | "future", from: string) =>
      call<Page>(`/api/usage?type=${type}&id=${encodeURIComponent(id)}&dir=${dir}&from=${from}&limit=15`),
    [call, type, id],
  );

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setFirst(true);
    setLoading(true);
    setError(null);
    Promise.all([fetchPage("past", today), fetchPage("future", today)])
      .then(([p, f]) => {
        if (!alive) return;
        setPast(p.rows);
        setMorePast(p.more);
        setFuture(f.rows);
        setMoreFuture(f.more);
      })
      .catch((e: unknown) => alive && setError(errorMessage(e)))
      .finally(() => {
        if (!alive) return;
        setLoading(false);
        setFirst(false);
      });
    return () => {
      alive = false;
    };
  }, [visible, today, fetchPage]);

  const loadMore = async (dir: "past" | "future") => {
    const list = dir === "past" ? past : future;
    const last = list[list.length - 1];
    if (!last || loading) return;
    setLoading(true);
    setError(null);
    try {
      // Mais antigos: a partir do último dia carregado (inclusive; repetidos saem pelo _id).
      const page = await fetchPage(dir, last.date);
      const seen = new Set(list.map((r) => r._id));
      const fresh = page.rows.filter((r) => !seen.has(r._id));
      if (dir === "past") {
        setPast([...list, ...fresh]);
        setMorePast(page.more);
      } else {
        setFuture([...list, ...fresh]);
        setMoreFuture(page.more);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const open = (date: string, entryId: string) => {
    onClose();
    openDiaryAt(date, entryId);
    router.navigate("/");
  };

  const mealName = (mealId: string) => meals.find((m) => m.id === mealId)?.name ?? mealId;
  const row = (r: Row) => (
    <Pressable
      key={r._id}
      onPress={() => open(r.date, r._id)}
      accessibilityRole="button"
      accessibilityLabel={`Abrir ${brDate(r.date)}`}
      style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.border, gap: 2 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Text style={{ color: c.text, fontWeight: "600" }}>{dayName(r.date)}</Text>
        {r.status === "outdated" && <Tag label="Desatualizado" tone="warning" />}
        {(r.status === "custom" || r.customized) && <Tag label="Personalizado" tone="info" icon="edit" />}
        {r.status === "deleted" && <Tag label="Original excluída" tone="warning" />}
      </View>
      <Text style={{ color: c.textMuted, fontSize: 13 }}>
        {mealName(r.mealSlotId)} · {fmt(r.grams, 0)} g{r.viaRecipe ? ` · dentro de ${r.viaRecipe}` : ""}
      </Text>
    </Pressable>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title="Onde foi usado">
      <Text style={{ color: c.textMuted, fontSize: 13 }} numberOfLines={2}>
        {title}
      </Text>
      <Segmented value={tab} onChange={setTab} options={[{ value: "entries", label: "Lançamentos" }, { value: "recipes", label: "Receitas" }]} />
      {tab === "recipes" ? (
        <UsedInList id={id} onOpen={onClose} />
      ) : (
      <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ paddingBottom: 8 }}>
        {first && loading && <SkeletonRows count={3} />}
        {!first && past.length === 0 && future.length === 0 && !error && (
          <Text style={{ color: c.textMuted, textAlign: "center", marginVertical: 24 }}>Ainda não foi lançado em nenhum dia.</Text>
        )}
        {moreFuture && <Button label="Ver mais novos" kind="link" onPress={() => void loadMore("future")} />}
        {[...future].reverse().map(row)}
        {past.map(row)}
        {morePast && <Button label="Ver mais antigos" kind="link" onPress={() => void loadMore("past")} />}
        {error && <Text style={{ color: c.negative, textAlign: "center" }}>{error}</Text>}
      </ScrollView>
      )}
    </Sheet>
  );
}
