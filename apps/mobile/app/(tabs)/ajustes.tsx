import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { hasMealGoals, type ThemePreference } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { fmt } from "@/format";
import { ExportSheet, ImportSheet } from "@/components/DataSheets";
import { ToggleRow } from "@/components/GoalEditor";
import { useUpdateSettings } from "@/settings";
import { usePalette } from "@/theme";
import { Avatar, Button, Icon, ListGroup, ListRow, Screen, SectionLabel, Sheet, useToast } from "@/ui";

const THEME_LABEL: Record<ThemePreference, string> = { system: "Automático", light: "Claro", dark: "Escuro" };

export default function AjustesScreen() {
  const c = usePalette();
  const { user, signOut } = useAuth();
  const [themeOpen, setThemeOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const settings = user!.settings;
  const update = useUpdateSettings();

  return (
    <Screen title="Ajustes">
      <Pressable
        onPress={() => router.push("/conta")}
        accessibilityRole="button"
        accessibilityLabel="Conta"
        style={({ pressed }) => ({
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: 16,
          padding: 14,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Avatar name={user!.name} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>{user!.name}</Text>
          <Text style={{ fontSize: 12, color: c.textMuted }}>Conta Google</Text>
        </View>
        <Icon name="chevronRight" size={16} color={c.borderStrong} />
      </Pressable>

      <View>
        <SectionLabel>Diário</SectionLabel>
        <ListGroup>
          <ListRow
            label="Metas do dia"
            value={Object.keys(settings.goals.byWeekday ?? {}).length ? "Por dia da semana" : `${fmt(settings.goals.daily.kcal, 0)} kcal`}
            onPress={() => router.push("/metas")}
          />
          <ListRow
            label="Refeições e metas por refeição"
            value={`${settings.mealSlots.length}${hasMealGoals(settings.mealSlots) ? " · com metas" : ""}`}
            onPress={() => router.push("/refeicoes")}
          />
          <ListRow label="Calcular meta pelo meu perfil" hint="Objetivo, peso, altura e atividade" onPress={() => router.push("/onboarding")} last />
        </ListGroup>
      </View>

      <View>
        <SectionLabel>Exibição</SectionLabel>
        <ToggleRow
          value={settings.showItemMacros !== false}
          onChange={(v) => void update({ showItemMacros: v })}
          label="Mostrar macros nos itens"
        />
        <Text style={{ fontSize: 12, color: c.textMuted, paddingHorizontal: 4, paddingTop: 6 }}>
          Vale para o Diário e para os ingredientes de receita. Desligado, as linhas mostram só as calorias. A busca sempre mostra os macros.
        </Text>
      </View>

      <View>
        <SectionLabel>App</SectionLabel>
        <ListGroup>
          {/* Idioma fica escondido enquanto o app só tem português. */}
          <ListRow label="Tema" value={THEME_LABEL[settings.theme]} onPress={() => setThemeOpen(true)} />
          <ListRow label="Enviar feedback" hint="Sugestões, opiniões e problemas" onPress={() => router.push("/feedback")} last />
        </ListGroup>
      </View>

      <View>
        <SectionLabel>Dados</SectionLabel>
        <ListGroup>
          <ListRow label="Importar dados (CSV)" onPress={() => setImportOpen(true)} />
          <ListRow label="Exportar meus dados (CSV)" onPress={() => setExportOpen(true)} last />
        </ListGroup>
      </View>

      <Button label="Sair" kind="danger" onPress={signOut} />

      <ThemeSheet visible={themeOpen} onClose={() => setThemeOpen(false)} current={settings.theme} />
      <ImportSheet visible={importOpen} onClose={() => setImportOpen(false)} />
      <ExportSheet visible={exportOpen} onClose={() => setExportOpen(false)} />
    </Screen>
  );
}

/** Painel de tema: Automático, Claro ou Escuro, com uma prévia de cada. */
function ThemeSheet({ visible, onClose, current }: { visible: boolean; onClose: () => void; current: ThemePreference }) {
  const c = usePalette();
  const update = useUpdateSettings();
  const toast = useToast();
  const options: { value: ThemePreference; preview: [string, string] }[] = [
    { value: "system", preview: ["#FFFFFF", "#27272A"] },
    { value: "light", preview: ["#FFFFFF", "#FFFFFF"] },
    { value: "dark", preview: ["#27272A", "#27272A"] },
  ];
  const choose = (value: ThemePreference) => {
    update({ theme: value }).catch(() => toast({ message: "Não foi possível salvar o tema. Tente de novo." }));
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Tema">
      <View style={{ flexDirection: "row", gap: 8, paddingVertical: 6 }}>
        {options.map((o) => {
          const on = o.value === current;
          return (
            <Pressable
              key={o.value}
              onPress={() => choose(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={THEME_LABEL[o.value]}
              style={{ flex: 1, borderRadius: 12, borderWidth: on ? 2 : 1, borderColor: on ? c.primary : c.border, padding: 8, gap: 6, alignItems: "center" }}
            >
              <View style={{ width: "100%", height: 56, borderRadius: 8, overflow: "hidden", flexDirection: "row", borderWidth: 1, borderColor: c.border }}>
                <View style={{ flex: 1, backgroundColor: o.preview[0] }} />
                <View style={{ flex: 1, backgroundColor: o.preview[1] }} />
              </View>
              <Text style={{ fontSize: 13, color: on ? c.primary : c.text, fontWeight: on ? "700" : "400" }}>{THEME_LABEL[o.value]}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ fontSize: 12, color: c.textMuted, paddingBottom: 8 }}>
        {current === "system" ? "Automático segue o tema do celular." : `Sempre ${THEME_LABEL[current].toLowerCase()}, mesmo com o celular no outro tema.`}
      </Text>
    </Sheet>
  );
}
