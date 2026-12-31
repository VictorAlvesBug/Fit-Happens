import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { achievementTotal, monthProgress } from "@fit-happens/shared";
import { openDiaryAt } from "@/diaryNav";
import { addDays, todayISO } from "@/format";
import { addMonths, firstOfMonth, lastOfMonth, monthLong, weekdayShort } from "@/nutrients";
import { daysLabel, useStreak } from "@/streak";
import { usePalette } from "@/theme";
import { Card, Icon } from "@/ui";
import { NavPressable } from "@/components/NavPressable";

/** Tela Sequência: número atual, recorde, dias do mês e calendário. Tocar num dia abre o Diário nele. */
export default function SequenciaScreen() {
  const c = usePalette();
  const { data } = useStreak();
  const today = todayISO();
  const [month, setMonth] = useState(firstOfMonth(today));
  const logged = useMemo(() => new Set(data?.days ?? []), [data]);
  const done = data?.achievements.length ?? 0;
  const total = achievementTotal((data?.achievements ?? []).map((a) => a.key));

  const first = month;
  const lead = new Date(`${first}T12:00:00`).getDay();
  const last = lastOfMonth(month);
  const cells: (string | null)[] = [...Array(lead).fill(null)];
  for (let d = first; d <= last; d = addDays(d, 1)) cells.push(d);
  const mp = monthProgress(data?.days ?? [], month.slice(0, 7), today);

  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
      <View style={{ alignItems: "center", paddingVertical: 12 }}>
        <Text style={{ color: c.positive, fontSize: 56, fontWeight: "800" }}>{data?.current ?? "–"}</Text>
        <Text style={{ color: c.textMuted, fontSize: 14 }}>{data?.current === 1 ? "dia seguido registrando" : "dias seguidos registrando"}</Text>
        {data?.todayEmpty && data.current > 0 && <Text style={{ color: c.warning, fontSize: 13, marginTop: 4 }}>Registre hoje para chegar a {data.current + 1}.</Text>}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Stat label="Atual" value={daysLabel(data?.current ?? 0)} c={c} />
        <Stat label="Recorde" value={daysLabel(data?.record ?? 0)} c={c} />
      </View>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <Pressable onPress={() => setMonth(addMonths(month, -1))} hitSlop={10} accessibilityLabel="Mês anterior">
            <Icon name="chevronLeft" size={20} color={c.textMuted} />
          </Pressable>
          <Text style={{ color: c.text, fontWeight: "700" }}>{monthLong(month)}</Text>
          <Pressable onPress={() => setMonth(addMonths(month, 1))} hitSlop={10} accessibilityLabel="Próximo mês" disabled={month >= firstOfMonth(today)}>
            <Icon name="chevronRight" size={20} color={month >= firstOfMonth(today) ? c.border : c.textMuted} />
          </Pressable>
        </View>
        <Text style={{ color: c.text, textAlign: "center", fontWeight: "700", marginBottom: 8 }}>
          {mp.logged} de {mp.elapsed} {mp.elapsed === 1 ? "dia" : "dias"} em {monthLong(month).split(" de ")[0]!.toLowerCase()}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
          {["D", "S", "T", "Q", "Q", "S", "S"].map((w, i) => (
            <Text key={i} style={{ width: "14.2857%", textAlign: "center", color: c.textSubtle, fontSize: 11, paddingBottom: 4 }}>
              {w}
            </Text>
          ))}
          {cells.map((d, i) => {
            if (!d) return <View key={`e${i}`} style={{ width: "14.2857%", height: 38 }} />;
            const on = logged.has(d);
            const future = d > today;
            return (
              <View key={d} style={{ width: "14.2857%", height: 38, padding: 2 }}>
                <Pressable
                  onPress={() => {
                    openDiaryAt(d);
                    router.navigate("/");
                  }}
                  accessibilityLabel={`${Number(d.slice(8))} de ${monthLong(d)}${on ? ", com lançamento" : future ? ", ainda não chegou" : ", vazio"} (${weekdayShort(d)})`}
                  style={{
                    flex: 1,
                    borderRadius: 8,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: on ? c.chartOk : c.surfaceAlt,
                    borderWidth: d === today ? 2 : future || (!on) ? 1 : 0,
                    borderStyle: !on && !future ? "dashed" : "solid",
                    borderColor: d === today ? c.primary : c.border,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: on ? "700" : "400", color: on ? "#FFFFFF" : future ? c.border : c.textMuted }}>{Number(d.slice(8))}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
        <Text style={{ color: c.textSubtle, fontSize: 11, marginTop: 8 }}>Verde = com lançamento · tracejado = vazio (toque para lançar) · claro = ainda não chegou</Text>
      </Card>
      <NavPressable href={"/conquistas"} accessibilityRole="button">
        <Card style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: c.text, fontWeight: "700" }}>Conquistas</Text>
          <Text style={{ color: c.primary }}>
            {done} de {Math.max(total, done)} ›
          </Text>
        </Card>
      </NavPressable>
      <Text style={{ color: c.textMuted, fontSize: 12 }}>Conta o dia em que você lança pelo menos um alimento. O dia de hoje só fecha à meia-noite. Dias que ainda não chegaram não contam.</Text>
    </ScrollView>
  );
}

function Stat({ label, value, c }: { label: string; value: string; c: ReturnType<typeof usePalette> }) {
  return (
    <Card style={{ flex: 1, alignItems: "center", padding: 10 }}>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: "700" }}>{value}</Text>
      <Text style={{ color: c.textSubtle, fontSize: 11 }}>{label}</Text>
    </Card>
  );
}
