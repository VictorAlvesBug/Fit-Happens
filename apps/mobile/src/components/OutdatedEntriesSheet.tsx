import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useAuth } from "@/auth";
import { errorMessage } from "@/diaryActions";
import { dayName, fmt } from "@/format";
import { usePalette } from "@/theme";
import { Button, useToast } from "@/ui";
import { Sheet } from "@/ui";
import { Checkbox } from "./DiarySheets";

interface Row {
  _id: string;
  date: string;
  mealSlotId: string;
  grams: number;
  name: string;
  viaRecipe?: string;
}

/**
 * Depois de mudar os valores de uma receita: lista os outros lançamentos que usam a versão
 * antiga (todos marcados) e pergunta quais atualizar. Se não houver nenhum, fecha sozinho.
 * Os não marcados continuam como estão, sinalizados como desatualizados.
 */
export function OutdatedEntriesSheet({ recipeId, type = "recipe", visible, onClose, skipId }: { recipeId: string; type?: "recipe" | "food"; visible: boolean; onClose: () => void; skipId?: string }) {
  const c = usePalette();
  const { call, user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meals = user?.settings.mealSlots ?? [];

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setRows(null);
    setError(null);
    call<{ rows: Row[] }>(`/api/usage?type=${type}&id=${encodeURIComponent(recipeId)}&dir=past&from=${new Date().toISOString().slice(0, 10)}&onlyOutdated=1`)
      .then(({ rows: all }) => {
        if (!alive) return;
        const list = all.filter((r) => r._id !== skipId && !r.viaRecipe);
        if (list.length === 0) return onClose();
        setRows(list);
        setChosen(list.map((r) => r._id));
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(errorMessage(e));
        setRows([]);
      });
    return () => {
      alive = false;
    };
  }, [visible, recipeId, type, skipId, call, onClose]);

  const update = async () => {
    setBusy(true);
    setError(null);
    try {
      await call("/api/diary/refresh-many", { body: { ids: chosen } });
      toast({ message: chosen.length === 1 ? "1 lançamento atualizado" : `${chosen.length} lançamentos atualizados` });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const mealName = (id: string) => meals.find((m) => m.id === id)?.name ?? id;
  return (
    <Sheet visible={visible && rows !== null} onClose={onClose} title="Atualizar outros lançamentos?">
      <Text style={{ color: c.textMuted, fontSize: 13 }}>
        A receita mudou. Estes lançamentos ainda usam a versão antiga. Os que você não marcar continuam como estão, avisando que estão desatualizados.
      </Text>
      {rows === null && <ActivityIndicator />}
      <ScrollView style={{ maxHeight: 320 }}>
        {(rows ?? []).map((r) => {
          const on = chosen.includes(r._id);
          return (
            <Pressable
              key={r._id}
              onPress={() => setChosen((cur) => (on ? cur.filter((x) => x !== r._id) : [...cur, r._id]))}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${dayName(r.date)} ${mealName(r.mealSlotId)}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52 }}
            >
              <Checkbox on={on} c={c} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: "600" }}>{dayName(r.date)}</Text>
                <Text style={{ color: c.textMuted, fontSize: 13 }}>
                  {mealName(r.mealSlotId)} · {fmt(r.grams, 0)} g
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {error && <Text style={{ color: c.negative, textAlign: "center" }}>{error}</Text>}
      <Button label={chosen.length ? `Atualizar ${chosen.length} selecionado${chosen.length > 1 ? "s" : ""}` : "Atualizar"} onPress={update} busy={busy} disabled={chosen.length === 0} />
      <Button label="Manter como estão" kind="link" onPress={onClose} />
    </Sheet>
  );
}
