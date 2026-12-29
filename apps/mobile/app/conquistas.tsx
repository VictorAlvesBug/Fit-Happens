import { ScrollView, Text, View } from "react-native";
import {
  ACHIEVEMENT_FAMILIES,
  ACHIEVEMENT_GROUPS,
  LEVEL_NAMES,
  STATIC_ACHIEVEMENTS,
  achievementDef,
  nextStreakMilestone,
  streakMilestonesReached,
  type AchievementDef,
  type AchievementLevel,
} from "@fit-happens/shared";
import { brDate, toISODate } from "@/format";
import { useStreak } from "@/streak";
import { usePalette } from "@/theme";

/** Cor de cada nível: verde, azul e roxo, sempre com o nome do nível escrito (não depende só da cor). */
const LEVEL_STYLE: Record<AchievementLevel, { color: string; mark: string }> = {
  iniciante: { color: "#16A34A", mark: "●" },
  intermediario: { color: "#2563EB", mark: "◆" },
  avancado: { color: "#9333EA", mark: "★" },
};

/**
 * Conquistas, por tema (Sequência, Registro, Metas, Corpo). A dificuldade aparece em cada medalha, pela
 * cor e pelo nome do nível. Ganha uma vez e fica guardada.
 */
export default function ConquistasScreen() {
  const c = usePalette();
  const { data } = useStreak();
  const earned = new Map((data?.achievements ?? []).map((a) => [a.key, a.earnedAt]));
  const record = data?.record ?? 0;
  const stats = data?.stats;
  const dateOf = (key: string) => (earned.has(key) ? brDate(toISODate(new Date(earned.get(key)!))) : null);

  // Sequência: 7, 30, 100 e, depois, só os já ganhos e o próximo marco.
  const streakNs = [...new Set([7, 30, 100, ...streakMilestonesReached(record), nextStreakMilestone(record)])].sort((a, b) => a - b);
  const streakDefs = streakNs.map((n) => achievementDef(`streak-${n}`)!);

  const progressOf = (a: AchievementDef): string | null => {
    if (earned.has(a.key)) return dateOf(a.key);
    if (a.key.startsWith("streak-")) return `atual ${data?.current ?? 0} de ${a.key.slice(7)}`;
    for (const f of ACHIEVEMENT_FAMILIES) {
      if (a.key.startsWith(`${f.prefix}-`) && stats) return `${Math.min(stats[f.id], Number(a.key.slice(f.prefix.length + 1)))} de ${a.key.slice(f.prefix.length + 1)}`;
    }
    return null;
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 14, flexWrap: "wrap" }}>
        {(Object.keys(LEVEL_STYLE) as AchievementLevel[]).map((l) => (
          <Text key={l} style={{ color: LEVEL_STYLE[l].color, fontSize: 12, fontWeight: "700" }}>
            {LEVEL_STYLE[l].mark} {LEVEL_NAMES[l]}
          </Text>
        ))}
      </View>
      {ACHIEVEMENT_GROUPS.map((g) => {
        const defs = g.id === "sequencia" ? streakDefs : STATIC_ACHIEVEMENTS.filter((a) => a.group === g.id);
        return (
          <View key={g.id} style={{ gap: 8 }}>
            <Text style={{ color: c.textSubtle, fontSize: 12, fontWeight: "700", marginTop: 8 }}>{g.title.toUpperCase()}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {defs.map((a) => (
                <Badge key={a.key} def={a} on={earned.has(a.key)} sub={progressOf(a) ?? a.hint} c={c} />
              ))}
            </View>
            {g.id === "sequencia" && <Text style={{ color: c.textMuted, fontSize: 11 }}>Depois dos 100 dias: a cada 100 (200, 300…). Aparece só a próxima.</Text>}
          </View>
        );
      })}
      <Text style={{ color: c.textMuted, fontSize: 12, marginTop: 8 }}>
        Uma conquista ganha não se perde, mesmo se a sequência quebrar. Dias preenchidos depois valem. Na medida e Trio certeiro olham só dias já fechados.
      </Text>
    </ScrollView>
  );
}

function Badge({ def, on, sub, c }: { def: AchievementDef; on: boolean; sub: string; c: ReturnType<typeof usePalette> }) {
  const st = LEVEL_STYLE[def.level];
  return (
    <View
      style={{ width: "31.5%", backgroundColor: on ? `${st.color}1F` : c.surface, borderWidth: 2, borderColor: st.color, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 3, alignItems: "center", opacity: on ? 1 : 0.55 }}
      accessibilityLabel={`${def.title}, nível ${LEVEL_NAMES[def.level]}, ${on ? "ganha" : "ainda não"}: ${sub}`}
    >
      <Text style={{ fontSize: 22 }}>{def.icon}</Text>
      <Text style={{ color: c.text, fontSize: 11.5, fontWeight: "600", textAlign: "center" }}>{def.title}</Text>
      <Text style={{ color: c.textSubtle, fontSize: 10, textAlign: "center" }}>{sub}</Text>
      <Text style={{ color: st.color, fontSize: 9.5, fontWeight: "800", marginTop: 2 }}>
        {st.mark} {LEVEL_NAMES[def.level]}
      </Text>
    </View>
  );
}
