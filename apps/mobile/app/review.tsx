import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { useAuth } from "@/auth";
import { useDiary } from "@/diary";
import { errorMessage } from "@/diaryActions";
import { formatReviewValue, reviewFieldName, reviewSide, type ReviewItem } from "@/writeQueueLogic";
import { usePalette, type Palette } from "@/theme";
import { Button, useToast } from "@/ui";

/**
 * "Para revisar": mudanças que fiz sem conexão em campos que outro aparelho também tinha mudado.
 * A API já aplicou a mais recente; aqui dá para ficar com ela ou trocar pela outra.
 */

const two = (n: number) => String(n).padStart(2, "0");

/** "hoje 08:15", "ontem 22:41" ou "26/12 21:10". */
function when(t: number | string | null): string {
  if (t == null) return "horário desconhecido";
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return "horário desconhecido";
  const day = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const yesterday = new Date(day.getTime() - 24 * 3600 * 1000);
  const hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
  if (same(d, day)) return `hoje ${hm}`;
  if (same(d, yesterday)) return `ontem ${hm}`;
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${hm}`;
}

export default function ReviewScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const { user } = useAuth();
  const { queue, keepReview, switchReview } = useDiary();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const mealName = (id: string) => user?.settings.mealSlots.find((m) => m.id === id)?.name;

  const switchTo = async (id: string) => {
    setBusy(id);
    try {
      await switchReview(id);
    } catch (e) {
      toast({ message: errorMessage(e), kind: "error" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body}>
      <Stack.Screen options={{ title: "Para revisar" }} />
      {queue.review.length === 0 ? (
        <Text style={s.intro}>Nada para revisar.</Text>
      ) : (
        <Text style={s.intro}>
          Estas mudanças foram feitas em dois aparelhos. O app já aplicou a mais recente de cada campo. Se preferir a outra, é só trocar.
        </Text>
      )}
      {queue.review.map((item) => (
        <ReviewCard key={item.id} item={item} s={s} mealName={mealName} busy={busy === item.id} onKeep={() => keepReview(item.id)} onSwitch={() => void switchTo(item.id)} />
      ))}
    </ScrollView>
  );
}

function ReviewCard({
  item,
  s,
  mealName,
  busy,
  onKeep,
  onSwitch,
}: {
  item: ReviewItem;
  s: ReturnType<typeof styles>;
  mealName: (id: string) => string | undefined;
  busy: boolean;
  onKeep: () => void;
  onSwitch: () => void;
}) {
  const isNote = item.kind === "note";
  const fields = item.fields.map((f) => reviewFieldName(f.key)).join(" · ");
  const lines = (side: "mine" | "theirs") =>
    item.fields.length === 1 && !isNote
      ? formatReviewValue(item.fields[0]!.key, item.fields[0]![side], mealName)
      : item.fields.map((f) => `${reviewFieldName(f.key)}: ${formatReviewValue(f.key, f[side], mealName)}`).join("\n");
  const winnerSide = item.winner;
  const otherSide = winnerSide === "mine" ? "theirs" : "mine";
  const keepLabel = isNote ? (winnerSide === "mine" ? "Ficar com a minha nota" : "Ficar com a nota do outro aparelho") : `Ficar com ${reviewSide(item, winnerSide, mealName)}`;
  const switchLabel = isNote ? (otherSide === "mine" ? "Usar a minha nota" : "Usar a nota do outro aparelho") : `Usar ${reviewSide(item, otherSide, mealName)}`;
  const row = (side: "mine" | "theirs") => (
    <View style={[s.row, item.winner === side && s.rowOn]}>
      <View style={{ flex: 1 }}>
        <Text style={s.who}>
          {side === "mine" ? "Este aparelho" : "Outro aparelho"} · {when(side === "mine" ? item.at : item.theirsAt)}
        </Text>
        <Text style={s.value}>{lines(side)}</Text>
      </View>
      {item.winner === side && (
        <View style={s.tag}>
          <Text style={s.tagText}>Valendo agora</Text>
        </View>
      )}
    </View>
  );
  const [first, second] = item.winner === "theirs" ? (["theirs", "mine"] as const) : (["mine", "theirs"] as const);
  return (
    <View style={s.card}>
      <View>
        <Text style={s.title}>{item.label}</Text>
        <Text style={s.sub}>{fields} · mudado nos dois aparelhos</Text>
      </View>
      {row(first)}
      {row(second)}
      <Text style={s.hint}>Vale a mudança mais recente. Toque no que você quer manter.</Text>
      <View style={{ gap: 8 }}>
        <Button label={keepLabel} onPress={onKeep} disabled={busy} />
        <Button label={switchLabel} kind="secondary" onPress={onSwitch} busy={busy} />
      </View>
    </View>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    body: { padding: 12, gap: 10, paddingBottom: 40 },
    intro: { color: c.textMuted, fontSize: 13, lineHeight: 19 },
    card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 12, gap: 8 },
    title: { color: c.text, fontSize: 14, fontWeight: "700" },
    sub: { color: c.textMuted, fontSize: 12 },
    row: { flexDirection: "row", gap: 10, alignItems: "flex-start", padding: 10, borderRadius: 10, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceAlt },
    rowOn: { borderColor: c.primary, backgroundColor: c.primarySoft },
    who: { color: c.textMuted, fontSize: 12 },
    value: { color: c.text, fontSize: 14, fontWeight: "600", marginTop: 2 },
    tag: { backgroundColor: c.primarySoft, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
    tagText: { color: c.primary, fontSize: 11, fontWeight: "700" },
    hint: { color: c.textMuted, fontSize: 12 },
  });
