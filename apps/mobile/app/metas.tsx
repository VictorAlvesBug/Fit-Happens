import { useRef, useState } from "react";
import { useDiscardGuard } from "@/useDiscardGuard";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { hasMealGoals, roundGoals, type GoalsConfig, type MacroGoals, type Weekday } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { GoalEditor, ToggleRow } from "@/components/GoalEditor";
import { errorMessage } from "@/diaryActions";
import { leaveScreen, mealSlotsFor } from "@/goals";
import { useUpdateSettings } from "@/settings";
import { usePalette } from "@/theme";
import { Button, Card, Icon, Segmented, KeyboardSpacer, useToast } from "@/ui";

/**
 * Metas do dia: calorias e divisão C/G/P, igual todo dia ou por dia da semana,
 * e o interruptor de metas por refeição (todas as refeições têm meta ou nenhuma).
 */

const WEEKDAYS: { value: Weekday; short: string; name: string }[] = [
  { value: 0, short: "D", name: "domingo" },
  { value: 1, short: "S", name: "segunda" },
  { value: 2, short: "T", name: "terça" },
  { value: 3, short: "Q", name: "quarta" },
  { value: 4, short: "Q", name: "quinta" },
  { value: 5, short: "S", name: "sexta" },
  { value: 6, short: "S", name: "sábado" },
];

type Mode = "same" | "weekday";

export default function MetasScreen() {
  const c = usePalette();
  const settings = useAuth().user!.settings;
  const update = useUpdateSettings();
  const toast = useToast();
  const byWeekday = settings.goals.byWeekday ?? {};
  const [mode, setMode] = useState<Mode>(Object.keys(byWeekday).length ? "weekday" : "same");
  const [daily, setDaily] = useState<MacroGoals>(settings.goals.daily);
  const [week, setWeek] = useState<Record<Weekday, MacroGoals>>(
    () => Object.fromEntries(WEEKDAYS.map((d) => [d.value, byWeekday[d.value] ?? settings.goals.daily])) as Record<Weekday, MacroGoals>,
  );
  const [day, setDay] = useState<Weekday>(new Date().getDay() as Weekday);
  const [mealOn, setMealOn] = useState(hasMealGoals(settings.mealSlots));
  const [busy, setBusy] = useState(false);
  const n = settings.mealSlots.length;
  // Avisa antes de sair com metas alteradas e não salvas.
  const snapshot = JSON.stringify({ mode, daily, week, mealOn });
  const base = useRef<string | null>(null);
  if (base.current === null) base.current = snapshot;
  const allowLeaving = useDiscardGuard(snapshot !== base.current);

  const save = async (then: () => void) => {
    const goals: GoalsConfig =
      mode === "same"
        ? { daily: roundGoals(daily) }
        : {
            daily: roundGoals(daily),
            byWeekday: Object.fromEntries(WEEKDAYS.map((d) => [d.value, roundGoals(week[d.value])])) as GoalsConfig["byWeekday"],
          };
    const on = mealOn && mode === "same";
    // As metas já mudam na tela; volta na hora e, se o servidor recusar, elas voltam e o erro aparece.
    update({ goals, mealSlots: mealSlotsFor(on, goals.daily, settings.mealSlots) }).catch((e: unknown) => toast({ message: errorMessage(e), kind: "error" }));
    then();
  };

  return (
    <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Segmented<Mode>
          options={[
            { value: "same", label: "Igual todo dia" },
            { value: "weekday", label: "Por dia da semana" },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            if (m === "weekday") setWeek((w) => (Object.keys(byWeekday).length ? w : (Object.fromEntries(WEEKDAYS.map((d) => [d.value, daily])) as Record<Weekday, MacroGoals>)));
          }}
        />

        {mode === "weekday" && (
          <View style={{ gap: 8 }}>
            {/* Sete círculos numa linha só, repartindo a largura (como o relógio do Android); o nome do dia vem no texto abaixo e no leitor de tela. */}
            <View style={{ flexDirection: "row", gap: 6 }} accessibilityRole="radiogroup">
              {WEEKDAYS.map((d) => {
                const on = d.value === day;
                return (
                  <Pressable
                    key={d.value}
                    onPress={() => setDay(d.value)}
                    accessibilityRole="radio"
                    accessibilityLabel={d.name}
                    accessibilityState={{ selected: on, checked: on }}
                    style={{ flex: 1, aspectRatio: 1, minHeight: 40, maxHeight: 56, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.primary : c.surface, borderWidth: 1, borderColor: on ? c.primary : c.borderStrong }}
                  >
                    <Text allowFontScaling={false} style={{ fontSize: 15, fontWeight: "700", color: on ? "#FFFFFF" : c.text }}>
                      {d.short}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={() => setWeek(Object.fromEntries(WEEKDAYS.map((d) => [d.value, week[day]])) as Record<Weekday, MacroGoals>)}
              accessibilityRole="button"
              style={{ minHeight: 36, justifyContent: "center", alignSelf: "flex-start" }}
            >
              <Text style={{ color: c.primary, fontWeight: "600", fontSize: 13 }}>Usar a meta de {WEEKDAYS[day]!.name} em todos os dias</Text>
            </Pressable>
          </View>
        )}

        <Card style={{ gap: 12 }}>
          {mode === "same" ? (
            <GoalEditor key="same" value={daily} onChange={setDaily} kcalLabel="Calorias do dia" />
          ) : (
            <GoalEditor
              key={`dia-${day}`}
              value={week[day]}
              onChange={(g) => setWeek((w) => ({ ...w, [day]: g }))}
              kcalLabel={`Calorias de ${WEEKDAYS[day]!.name}`}
            />
          )}
          <Text style={{ fontSize: 12, lineHeight: 18, color: c.textMuted }}>
            Arraste o separador ou use − e + embaixo dele (1 g por toque). Toque num valor para digitar. A soma é sempre 100%, porque são as mesmas
            calorias divididas.
          </Text>
        </Card>

        <Card style={{ gap: 6 }}>
          <ToggleRow value={mealOn && mode === "same"} onChange={setMealOn} label="Metas por refeição" disabled={mode === "weekday"} />
          <Text style={{ fontSize: 12, lineHeight: 18, color: c.textMuted }}>
            {mode === "weekday"
              ? "Metas por refeição usam a mesma meta todo dia. Escolha “Igual todo dia” para ligar."
              : "Ligado: todas as refeições têm meta e a soma fecha a meta do dia. Desligado: nenhuma tem."}
          </Text>
          {mealOn && mode === "same" && (
            <Pressable
              onPress={() => void save(() => router.push("/refeicoes"))}
              disabled={busy}
              accessibilityRole="button"
              style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 44, borderTopWidth: 1, borderTopColor: c.surfaceAlt }}
            >
              <Text style={{ fontSize: 14, color: c.text }}>Dividir entre as {n} refeições</Text>
              <Icon name="chevronRight" size={16} color={c.textMuted} />
            </Pressable>
          )}
        </Card>
        <KeyboardSpacer />
      </ScrollView>
      <View style={{ padding: 12, paddingHorizontal: 16, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button
          label="Salvar metas"
          busy={busy}
          onPress={() =>
            void save(() => {
              toast({ message: "Metas salvas" });
              allowLeaving();
              leaveScreen();
            })
          }
        />
      </View>
    </SafeAreaView>
  );
}
