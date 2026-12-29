import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { nextWeighLabel, type CustomUnit, type MealSlot, type WeighKind } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { useBodyLogs } from "@/body";
import { ToggleRow } from "@/components/GoalEditor";
import { TextInput } from "@/components/TextInput";
import { todayISO } from "@/format";
import { NOTIFY_KEYS, parseTime, useStoredPref, useWeighReminder, type LeadMinutes } from "@/notifyPrefs";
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
      <WeighCard />
      <WeeklyCard />
      <Text style={{ ...muted, paddingHorizontal: 4 }}>Os lembretes começam a chegar quando o envio de notificações for ativado. Estas escolhas já ficam guardadas.</Text>
    </ScrollView>
  );
}

function MealToggle({ slot, disabled }: { slot: MealSlot; disabled: boolean }) {
  const c = usePalette();
  const [on, setOn] = useStoredPref(NOTIFY_KEYS.meal(slot.id), true);
  const [time, setTime] = useStoredPref(NOTIFY_KEYS.mealTime(slot.id), "auto");
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <ToggleRow value={on} onChange={setOn} label={slot.name} disabled={disabled} />
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Chip label={time === "auto" ? "Horário automático" : `Horário ${time}`} selected={time !== "auto"} onPress={() => setOpen((v) => !v)} />
        {open ? <Chip label="Automático" selected={time === "auto"} onPress={() => setTime("auto")} /> : null}
        {open ? <TimeField value={time === "auto" ? "" : time} placeholder="HH:MM" onCommit={setTime} /> : null}
      </View>
      {open ? (
        <Text style={{ fontSize: 12, color: c.textMuted }}>
          Automático usa o que você costuma lançar nos últimos 30 dias. Um horário definido por você vale sempre.
        </Text>
      ) : null}
    </View>
  );
}

/** Campo de horário "HH:MM": só grava quando o texto é um horário válido. */
function TimeField({ value, placeholder, onCommit }: { value: string; placeholder?: string; onCommit: (v: string) => void }) {
  const c = usePalette();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const bad = text !== "" && parseTime(text) == null;
  return (
    <TextInput
      value={text}
      onChangeText={setText}
      onEndEditing={() => {
        const t = parseTime(text);
        if (t) {
          setText(t);
          onCommit(t);
        } else setText(value);
      }}
      placeholder={placeholder}
      placeholderTextColor={c.textMuted}
      keyboardType="numbers-and-punctuation"
      maxLength={5}
      accessibilityLabel="Horário, formato HH:MM"
      style={{
        minWidth: 84,
        borderWidth: 1,
        borderColor: bad ? c.negative : c.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 6,
        fontSize: 16,
        fontWeight: "700",
        color: c.text,
      }}
    />
  );
}

const KINDS: { value: WeighKind; label: string }[] = [
  { value: "daily", label: "Diária" },
  { value: "weekly", label: "Semanal" },
  { value: "biweekly", label: "Quinzenal" },
  { value: "monthly", label: "Mensal" },
  { value: "custom", label: "Personalizada" },
];
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const UNITS: { value: CustomUnit; label: string }[] = [
  { value: "days", label: "dias" },
  { value: "weeks", label: "semanas" },
  { value: "months", label: "meses" },
];

/** Lembrete de pesagem: frequência, dia e horário. */
function WeighCard() {
  const c = usePalette();
  const [cfg, set] = useWeighReminder();
  const { logs } = useBodyLogs();
  const last = logs?.[0]?.date ?? null;
  const muted = { fontSize: 13, color: c.textMuted } as const;
  const weekly = cfg.kind === "weekly" || cfg.kind === "biweekly";
  return (
    <Card style={{ gap: 8 }}>
      <ToggleRow value={cfg.enabled} onChange={(v) => set({ enabled: v })} label="Lembrete de pesagem" />
      <Text style={{ fontSize: 12, color: c.textMuted }}>Para registrar seu peso sem esquecer. Quem já se pesou no dia não é avisado.</Text>
      {cfg.enabled ? (
        <>
          <Text style={muted}>Frequência</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {KINDS.map((k) => (
              <Chip key={k.value} label={k.label} selected={cfg.kind === k.value} onPress={() => set({ kind: k.value })} />
            ))}
          </View>
          {weekly ? (
            <>
              <Text style={muted}>Dia</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {WEEKDAYS.map((d, i) => (
                  <Chip key={d} label={d} selected={cfg.weekday === i} onPress={() => set({ weekday: i })} />
                ))}
              </View>
            </>
          ) : null}
          {cfg.kind === "custom" ? (
            <>
              <Text style={muted}>Repetir a cada</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                <TimeLikeNumber value={cfg.every ?? 10} onCommit={(n) => set({ every: n })} />
                {UNITS.map((u) => (
                  <Chip key={u.value} label={u.label} selected={(cfg.unit ?? "days") === u.value} onPress={() => set({ unit: u.value })} />
                ))}
              </View>
              <Text style={{ fontSize: 12, color: c.textMuted }}>Começa a contar a partir do último peso registrado.</Text>
            </>
          ) : null}
          <Text style={muted}>Horário</Text>
          <View style={{ flexDirection: "row" }}>
            <TimeField value={cfg.time} onCommit={(t) => set({ time: t })} />
          </View>
          <Text style={{ fontSize: 12, color: c.textMuted }}>Próximo lembrete: {nextWeighLabel(cfg, last, todayISO())}</Text>
        </>
      ) : null}
    </Card>
  );
}

function TimeLikeNumber({ value, onCommit }: { value: number; onCommit: (n: number) => void }) {
  const c = usePalette();
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <TextInput
      value={text}
      onChangeText={(t) => setText(t.replace(/\D/g, "").slice(0, 3))}
      onEndEditing={() => {
        const n = Math.max(1, Number(text) || 1);
        setText(String(n));
        onCommit(n);
      }}
      keyboardType="number-pad"
      accessibilityLabel="Quantidade"
      style={{ minWidth: 56, borderWidth: 1, borderColor: c.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6, fontSize: 16, fontWeight: "700", color: c.text, textAlign: "center" }}
    />
  );
}

/** Resumo semanal: quantos dias dentro da meta e o que mais faltou. */
function WeeklyCard() {
  const c = usePalette();
  const [on, setOn] = useStoredPref(NOTIFY_KEYS.weekly, true);
  const [day, setDay] = useStoredPref(NOTIFY_KEYS.weeklyDay, "0");
  const [time, setTime] = useStoredPref(NOTIFY_KEYS.weeklyTime, "20:00");
  const muted = { fontSize: 13, color: c.textMuted } as const;
  return (
    <Card style={{ gap: 8 }}>
      <ToggleRow value={on} onChange={setOn} label="Resumo semanal" />
      <Text style={{ fontSize: 12, color: c.textMuted }}>Quantos dias você ficou dentro da meta e o que mais faltou.</Text>
      {on ? (
        <>
          <Text style={muted}>Enviado todo</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip label="Domingo" selected={day === "0"} onPress={() => setDay("0")} />
            <Chip label="Segunda" selected={day === "1"} onPress={() => setDay("1")} />
          </View>
          <Text style={muted}>às</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Chip label="20:00" selected={time === "20:00"} onPress={() => setTime("20:00")} />
            <Chip label="08:00" selected={time === "08:00"} onPress={() => setTime("08:00")} />
            <TimeField value={time === "20:00" || time === "08:00" ? "" : time} placeholder="Outro" onCommit={setTime} />
          </View>
        </>
      ) : null}
    </Card>
  );
}
