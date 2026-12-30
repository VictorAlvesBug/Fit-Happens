import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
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
import { Sheet } from "@/ui";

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
  const [open, setOpen] = useState<AchievementDef | null>(null);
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
                <Badge key={a.key} def={a} on={earned.has(a.key)} sub={progressOf(a) ?? a.hint} onPress={() => setOpen(a)} c={c} />
              ))}
            </View>
            {g.id === "sequencia" && <Text style={{ color: c.textMuted, fontSize: 11 }}>Depois dos 100 dias: a cada 100 (200, 300…). Aparece só a próxima.</Text>}
          </View>
        );
      })}
      <View style={{ gap: 4, marginTop: 8 }}>
        <Bullet c={c}>
          <Text style={{ fontWeight: "700" }}>Uma conquista ganha não se perde</Text>, mesmo se a sequência quebrar.
        </Bullet>
        <Bullet c={c}>
          <Text style={{ fontWeight: "700" }}>Dias preenchidos depois valem.</Text>
        </Bullet>
        <Bullet c={c}>
          <Text style={{ fontWeight: "700" }}>Na medida</Text> e <Text style={{ fontWeight: "700" }}>Trio certeiro</Text> olham só dias já fechados.
        </Bullet>
      </View>
      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open?.title}>
        {open && (
          <View style={{ alignItems: "center", gap: 8, paddingVertical: 6 }}>
            <Text style={{ fontSize: 44 }}>{open.icon}</Text>
            <Text style={{ color: LEVEL_STYLE[open.level].color, fontSize: 13, fontWeight: "800" }}>
              {LEVEL_STYLE[open.level].mark} {LEVEL_NAMES[open.level]}
            </Text>
            <Text style={{ color: c.text, fontSize: 15, fontWeight: "700" }}>{earned.has(open.key) ? `🏆 Conquistada em ${dateOf(open.key)}` : "🔒 Ainda não conquistada"}</Text>
            <Text style={{ color: c.textMuted, fontSize: 14, textAlign: "center" }}>
              <Text style={{ fontWeight: "700", color: c.text }}>Como ganhar: </Text>
              {open.hint}.
            </Text>
            {!earned.has(open.key) && progressOf(open) && <Text style={{ color: c.textMuted, fontSize: 13 }}>Seu progresso: {progressOf(open)}</Text>}
          </View>
        )}
      </Sheet>
    </ScrollView>
  );
}

function Bullet({ children, c }: { children: React.ReactNode; c: ReturnType<typeof usePalette> }) {
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      <Text style={{ color: c.textMuted, fontSize: 12 }}>•</Text>
      <Text style={{ color: c.textMuted, fontSize: 12, flex: 1 }}>{children}</Text>
    </View>
  );
}

function Badge({ def, on, sub, onPress, c }: { def: AchievementDef; on: boolean; sub: string; onPress: () => void; c: ReturnType<typeof usePalette> }) {
  const st = LEVEL_STYLE[def.level];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${def.title}, nível ${LEVEL_NAMES[def.level]}, ${on ? "ganha" : "ainda não ganha"}: ${sub}. Toque para ver como ganhar`}
      style={{ width: "31.5%", backgroundColor: on ? `${st.color}1F` : c.surface, borderWidth: 2, borderColor: on ? st.color : `${st.color}77`, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 3, alignItems: "center" }}
    >
      <View
        style={{ position: "absolute", top: 4, right: 4, width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", backgroundColor: on ? st.color : c.border }}
        accessible={false}
      >
        <Text style={{ fontSize: on ? 11 : 10, color: on ? "#fff" : c.text, fontWeight: "800" }}>{on ? "✓" : "🔒"}</Text>
      </View>
      <Text style={{ fontSize: 22 }}>{def.icon}</Text>
      <Text style={{ color: c.text, fontSize: 11.5, fontWeight: "600", textAlign: "center" }}>{def.title}</Text>
      <Text style={{ color: c.textSubtle, fontSize: 10, textAlign: "center" }}>{sub}</Text>
      <Text style={{ color: st.color, fontSize: 9.5, fontWeight: "800", marginTop: 2 }}>
        {st.mark} {LEVEL_NAMES[def.level]}
      </Text>
    </Pressable>
  );
}
