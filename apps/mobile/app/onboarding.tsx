import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  hasMealGoals,
  macroPercents,
  suggestGoals,
  type ActivityLevel,
  type BodyProfile,
  type GoalType,
  type Sex,
  type UserSettings,
} from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { errorMessage } from "@/diaryActions";
import { fmt } from "@/format";
import { mealSlotsFor } from "@/goals";
import { useUpdateSettings } from "@/settings";
import { usePalette } from "@/theme";
import { Button, Chip, Radio, Sheet, useKeyboardHeight, useToast } from "@/ui";

/**
 * Primeiro acesso: objetivo, sexo, idade, altura, peso e nível de atividade →
 * meta sugerida (Mifflin-St Jeor × atividade, −20% / +10%, proteína 2,2 g/kg,
 * gorduras 25% das kcal, carboidratos no resto; ver packages/shared/src/goals.ts).
 * Também abre por Ajustes, para recalcular a meta.
 */

const GOALS: { value: GoalType; label: string; title: string }[] = [
  { value: "lose", label: "Perder gordura", title: "Sugestão para perder gordura (−20%)" },
  { value: "maintain", label: "Manter", title: "Sugestão para manter o peso" },
  { value: "gain", label: "Ganhar massa", title: "Sugestão para ganhar massa (+10%)" },
];

const ACTIVITIES: { value: ActivityLevel; label: string }[] = [
  { value: "sedentary", label: "Sedentário · pouco ou nenhum exercício" },
  { value: "light", label: "Leve · treino 1 a 3x por semana" },
  { value: "moderate", label: "Moderado · treino 3 a 5x por semana" },
  { value: "active", label: "Alto · treino 6 a 7x por semana" },
  { value: "veryActive", label: "Muito alto · treino pesado diário ou trabalho físico" },
];

const num = (t: string) => {
  const n = Number(t.trim().replace(",", "."));
  return t.trim() && Number.isFinite(n) && n > 0 ? n : null;
};

/** Volta ao app: para a tela anterior (vindo de Ajustes) ou para o Diário (primeiro acesso). */
function finish(toMetas = false) {
  if (router.canGoBack()) {
    if (toMetas) router.replace("/metas");
    else router.back();
    return;
  }
  router.replace("/");
  if (toMetas) router.push("/metas");
}

export default function OnboardingScreen() {
  const c = usePalette();
  const keyboard = useKeyboardHeight();
  const settings = useAuth().user!.settings;
  const update = useUpdateSettings();
  const toast = useToast();
  const saved = settings.profile;
  const [goal, setGoal] = useState<GoalType | null>(saved?.goal ?? null);
  const [sex, setSex] = useState<Sex | null>(saved?.sex ?? null);
  const [age, setAge] = useState(saved ? String(saved.age) : "");
  const [height, setHeight] = useState(saved ? fmt(saved.heightCm) : "");
  const [weight, setWeight] = useState(saved ? fmt(saved.weightKg) : "");
  const [activity, setActivity] = useState<ActivityLevel>(saved?.activity ?? "moderate");
  const [activityOpen, setActivityOpen] = useState(false);
  const [busy, setBusy] = useState<"use" | "own" | "skip" | null>(null);

  const ageN = num(age);
  const heightN = num(height);
  const weightN = num(weight);
  const valid = ageN != null && ageN >= 10 && ageN <= 120 && heightN != null && heightN >= 80 && heightN <= 250 && weightN != null && weightN >= 25 && weightN <= 400;
  const profile: BodyProfile | null =
    goal && sex && valid ? { goal, sex, age: Math.round(ageN!), heightCm: heightN!, weightKg: weightN!, activity } : null;
  const suggestion = profile ? suggestGoals(profile) : null;
  const pct = suggestion ? macroPercents(suggestion) : null;

  const submit = async (kind: "use" | "own" | "skip") => {
    const patch: Partial<UserSettings> = { onboardingDone: true };
    if (profile && kind !== "skip") patch.profile = profile;
    if (kind === "use" && suggestion) {
      patch.goals = { daily: suggestion };
      if (hasMealGoals(settings.mealSlots)) patch.mealSlots = mealSlotsFor(true, suggestion, settings.mealSlots);
    }
    setBusy(kind);
    try {
      await update(patch);
      if (kind === "use") toast({ message: "Meta definida. Você ajusta tudo em Ajustes › Metas do dia." });
      finish(kind === "own");
    } catch (e) {
      toast({ message: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  };

  const field = (label: string, a11y: string, value: string, set: (t: string) => void, unit: string, decimal = false) => (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, minHeight: 44 }}>
        <TextInput
          value={value}
          onChangeText={set}
          keyboardType={decimal ? "decimal-pad" : "number-pad"}
          selectTextOnFocus
          accessibilityLabel={a11y}
          maxLength={5}
          style={{ flex: 1, fontSize: 15, color: c.text, paddingVertical: 6 }}
        />
        <Text style={{ fontSize: 13, color: c.textMuted }}>{unit}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: c.surface }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12, gap: 4 }}>
        <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
          <Pressable onPress={() => void submit("skip")} disabled={!!busy} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }}>
            <Text style={{ fontSize: 14, fontWeight: "600", color: c.primary }}>Pular</Text>
          </Pressable>
        </View>
        <Text style={{ fontSize: 24, fontWeight: "700", color: c.text }} accessibilityRole="header">
          Vamos montar sua meta
        </Text>
        <Text style={{ fontSize: 14, color: c.textMuted }}>Leva 1 minuto. Você muda tudo depois em Ajustes.</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: keyboard > 0 ? keyboard + 24 : undefined }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>Objetivo</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {GOALS.map((g) => (
              <Chip key={g.value} label={g.label} selected={goal === g.value} onPress={() => setGoal(g.value)} />
            ))}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>Sexo</Text>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Chip label="Masculino" selected={sex === "male"} onPress={() => setSex("male")} />
            <Chip label="Feminino" selected={sex === "female"} onPress={() => setSex("female")} />
          </View>
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {field("Idade", "Idade em anos", age, setAge, "anos")}
          {field("Altura", "Altura em cm", height, setHeight, "cm", true)}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {field("Peso atual", "Peso atual em kg", weight, setWeight, "kg", true)}
          <View style={{ flex: 1 }} />
        </View>
        <View style={{ gap: 4 }}>
          <Text style={{ fontSize: 12, fontWeight: "600", color: c.textMuted }}>Nível de atividade</Text>
          <Pressable
            onPress={() => setActivityOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Nível de atividade"
            style={{ flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, minHeight: 44 }}
          >
            <Text style={{ flex: 1, fontSize: 15, color: c.text }}>{ACTIVITIES.find((a) => a.value === activity)!.label}</Text>
            <Text style={{ color: c.textMuted }}>▾</Text>
          </Pressable>
        </View>

        <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 16, padding: 14, gap: 8 }}>
          {suggestion && pct ? (
            <>
              <Text style={{ fontSize: 12, color: c.textMuted }}>{GOALS.find((g) => g.value === goal)!.title}</Text>
              <Text style={{ fontSize: 26, fontWeight: "700", color: c.text }}>
                {fmt(suggestion.kcal, 0)} <Text style={{ fontSize: 15, fontWeight: "500", color: c.textMuted }}>kcal por dia</Text>
              </Text>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {(
                  [
                    ["Carboidratos", suggestion.carbs, `${pct.carbs}%`],
                    ["Gorduras", suggestion.fat, `${pct.fat}%`],
                    ["Proteínas", suggestion.protein, `${pct.protein}% · 2,2 g/kg`],
                  ] as const
                ).map(([label, g, p]) => (
                  <View key={label} style={{ flex: 1, backgroundColor: c.surfaceAlt, borderRadius: 10, paddingVertical: 6, paddingHorizontal: 8 }}>
                    <Text style={{ fontSize: 11, color: c.textMuted }}>{label}</Text>
                    <Text style={{ fontSize: 15, fontWeight: "700", color: c.text }}>{fmt(g, 0)} g</Text>
                    <Text style={{ fontSize: 11, color: c.textMuted }}>{p}</Text>
                  </View>
                ))}
              </View>
              <Text style={{ fontSize: 12, lineHeight: 17, color: c.textMuted }}>
                Estimativa pela fórmula Mifflin-St Jeor. Gorduras em 25% das calorias e carboidratos no restante. Você ajusta tudo depois em Metas.
              </Text>
            </>
          ) : (
            <Text style={{ fontSize: 13, lineHeight: 19, color: c.textMuted }}>Preencha objetivo, sexo, idade, altura e peso para ver a meta sugerida.</Text>
          )}
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, gap: 6 }}>
        <Button label="Usar esta meta" onPress={() => void submit("use")} disabled={!suggestion || !!busy} busy={busy === "use"} />
        <Button label="Prefiro definir os números" kind="link" onPress={() => void submit("own")} disabled={!!busy} busy={busy === "own"} />
      </View>

      <Sheet visible={activityOpen} onClose={() => setActivityOpen(false)} title="Nível de atividade">
        {ACTIVITIES.map((a) => (
          <Radio
            key={a.value}
            label={a.label}
            selected={a.value === activity}
            onPress={() => {
              setActivity(a.value);
              setActivityOpen(false);
            }}
          />
        ))}
      </Sheet>
    </SafeAreaView>
  );
}
