import { Text, View } from "react-native";
import { ScrollView } from "react-native";
import type { MealSlot } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { ToggleRow } from "@/components/GoalEditor";
import { NOTIFY_KEYS, useStoredPref, type LeadMinutes } from "@/notifyPrefs";
import { usePalette } from "@/theme";
import { Card, Chip } from "@/ui";

const LEADS: { value: LeadMinutes; label: string }[] = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 60, label: "1 h" },
];

/** Configuração dos lembretes de refeição (abre ao tocar no card "Notificar" da aba Lembretes). */
export default function LembretesScreen() {
  const c = usePalette();
  const { user } = useAuth();
  const slots: MealSlot[] = user!.settings.mealSlots;
  const [on, setOn] = useStoredPref(NOTIFY_KEYS.reminders, true);
  const [lead, setLead] = useStoredPref(NOTIFY_KEYS.lead, "30");
  const [useGoals, setUseGoals] = useStoredPref(NOTIFY_KEYS.useGoals, true);
  const [weekdays, setWeekdays] = useStoredPref(NOTIFY_KEYS.weekdaysOnly, false);
  const muted = { fontSize: 12, color: c.textMuted, lineHeight: 17 } as const;
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
      <Card style={{ gap: 4 }}>
        <ToggleRow value={on} onChange={setOn} label="Receber lembretes" />
        <Text style={muted}>Uma notificação pouco antes de cada refeição, com uma sugestão do que você costuma comer.</Text>
      </Card>
      <Card style={{ gap: 2 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: c.text, paddingBottom: 4 }}>Refeições</Text>
        {slots.map((s) => (
          <MealToggle key={s.id} slot={s} disabled={!on} />
        ))}
      </Card>
      <Card style={{ gap: 8 }}>
        <Text style={{ fontSize: 15, fontWeight: "700", color: c.text }}>Quanto antes avisar</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {LEADS.map((l) => (
            <Chip key={l.value} label={l.label} selected={lead === String(l.value)} onPress={() => setLead(String(l.value))} />
          ))}
        </View>
        <Text style={muted}>O horário vem do que você costuma lançar em cada refeição, nos últimos 30 dias. Sem dados suficientes, usa um horário padrão.</Text>
      </Card>
      <Card style={{ gap: 4 }}>
        <ToggleRow value={useGoals} onChange={setUseGoals} label="Considerar minhas metas da semana" />
        <Text style={muted}>Sugestão mais leve quando o saldo está apertado, mais densa quando está sobrando.</Text>
        <ToggleRow value={weekdays} onChange={setWeekdays} label="Só em dias úteis" />
      </Card>
      <Text style={{ ...muted, paddingHorizontal: 4 }}>Os lembretes começam a chegar quando o envio de notificações for ativado. Estas escolhas já ficam guardadas.</Text>
    </ScrollView>
  );
}

function MealToggle({ slot, disabled }: { slot: MealSlot; disabled: boolean }) {
  const [on, setOn] = useStoredPref(NOTIFY_KEYS.meal(slot.id), true);
  return <ToggleRow value={on} onChange={setOn} label={slot.name} disabled={disabled} />;
}
