import { ScrollView, Text, View } from "react-native";
import { nextStreakMilestone, OTHER_ACHIEVEMENTS } from "@fit-happens/shared";
import { brDate, toISODate } from "@/format";
import { useStreak } from "@/streak";
import { usePalette } from "@/theme";

/** Conquistas: sequências (7, 30, 100 e a cada 100 dias) e as outras. Ganha uma vez e fica guardada. */
export default function ConquistasScreen() {
  const c = usePalette();
  const { data } = useStreak();
  const earned = new Map((data?.achievements ?? []).map((a) => [a.key, a.earnedAt]));
  const record = data?.record ?? 0;
  const streakKeys = [...earned.keys()].filter((k) => k.startsWith("streak-")).map((k) => Number(k.slice(7)));
  const base = [7, 30, 100];
  const next = nextStreakMilestone(record);
  const shown = [...new Set([...base, ...streakKeys, next])].sort((a, b) => a - b).filter((n) => earned.has(`streak-${n}`) || n === next || base.includes(n));
  const dateOf = (key: string) => (earned.has(key) ? brDate(toISODate(new Date(earned.get(key)!))) : null);

  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
      <Text style={{ color: c.textSubtle, fontSize: 12, fontWeight: "700" }}>SEQUÊNCIA</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {shown.map((n) => {
          const key = `streak-${n}`;
          return <Badge key={key} icon={earned.has(key) ? "🏅" : "🔒"} title={`${n} dias`} sub={dateOf(key) ?? `atual ${data?.current ?? 0} de ${n}`} on={earned.has(key)} c={c} />;
        })}
      </View>
      <Text style={{ color: c.textMuted, fontSize: 11 }}>Depois dos 100 dias: a cada 100 (200, 300…). Aparece só a próxima.</Text>
      <Text style={{ color: c.textSubtle, fontSize: 12, fontWeight: "700", marginTop: 6 }}>OUTRAS</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {OTHER_ACHIEVEMENTS.map((a) => (
          <Badge key={a.key} icon={earned.has(a.key) ? "🏅" : "🔒"} title={a.title} sub={dateOf(a.key) ?? a.hint} on={earned.has(a.key)} c={c} />
        ))}
      </View>
      <Text style={{ color: c.textMuted, fontSize: 12 }}>Uma conquista ganha não se perde, mesmo se a sequência quebrar. Dias preenchidos depois valem.</Text>
    </ScrollView>
  );
}

function Badge({ icon, title, sub, on, c }: { icon: string; title: string; sub: string; on: boolean; c: ReturnType<typeof usePalette> }) {
  return (
    <View style={{ width: "31.5%", backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 4, alignItems: "center", opacity: on ? 1 : 0.55 }} accessibilityLabel={`${title}, ${on ? "ganha" : "ainda não"}: ${sub}`}>
      <Text style={{ fontSize: 24 }}>{icon}</Text>
      <Text style={{ color: c.text, fontSize: 12, fontWeight: "600", textAlign: "center" }}>{title}</Text>
      <Text style={{ color: c.textSubtle, fontSize: 10, textAlign: "center" }}>{sub}</Text>
    </View>
  );
}
