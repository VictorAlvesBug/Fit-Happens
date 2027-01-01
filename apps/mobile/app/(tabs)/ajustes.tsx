import { useEffect, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { hasMealGoals, type TesterView, type ThemePreference } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { useAdminSummary } from "@/admin";
import { getRefOn, setRefOn } from "@/cameraRef";
import { useInboxSummary } from "@/inbox";
import { fmt } from "@/format";
import { ExportSheet, ImportSheet } from "@/components/DataSheets";
import { ToggleRow } from "@/components/GoalEditor";
import { TesterSheet } from "@/components/TesterSheet";
import { useUpdateSettings } from "@/settings";
import { useAppUpdate } from "@/appUpdate";
import { isPaid } from "@/plan";
import { useStreak } from "@/streak";
import { usePalette } from "@/theme";
import { useIsWide } from "@/useAppWidth";
import { Avatar, Button, Icon, ListGroup, ListRow, Screen, SectionLabel, Sheet, useToast } from "@/ui";

/** Versão do app instalado, lida da configuração da build (sem texto fixo): "0.1.0 (build 123)". */
function appVersionLabel(): string {
  const version = Constants.expoConfig?.version ?? "";
  const build = (Constants.expoConfig?.extra as { build?: number } | undefined)?.build;
  return build ? `${version} (build ${build})` : version;
}

const THEME_LABEL: Record<ThemePreference, string> = { system: "Automático", light: "Claro", dark: "Escuro" };

export default function AjustesScreen() {
  const appUpdate = useAppUpdate();
  const c = usePalette();
  const { user, signOut, call } = useAuth();
  const [themeOpen, setThemeOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [invite, setInvite] = useState(false);
  // Convite para testadores do app Android: só no site (quem já está no app Android já está testando).
  const isWeb = Platform.OS === "web";
  const [testerOpen, setTesterOpen] = useState(false);
  const [tester, setTester] = useState<TesterView | null>(null);
  const [inviteOn, setInviteOn] = useState(false);
  useEffect(() => {
    if (!isWeb) return;
    call<{ enabled: boolean; tester: TesterView | null }>("/api/testers")
      .then((r) => {
        setInviteOn(r.enabled);
        setTester(r.tester);
      })
      .catch(() => {});
  }, [isWeb, call]);
  const toast = useToast();
  const paid = isPaid(user);
  const settings = user!.settings;
  const update = useUpdateSettings();
  const inbox = useInboxSummary();
  const unread = inbox.notices + inbox.replies;
  const admin = useAdminSummary();
  const wide = useIsWide();
  const streak = useStreak();
  const [camRef, setCamRef] = useState(true);
  // O interruptor muda na hora; trocar a configuração do usuário refaz o app inteiro (Diário, receitas...),
  // então isso fica para depois do primeiro desenho e, se a gravação falhar, volta com aviso.
  const savedMacros = settings.showItemMacros !== false;
  const [macros, setMacros] = useState<boolean | null>(null);
  const showMacros = macros ?? savedMacros;
  const changeMacros = (v: boolean) => {
    setMacros(v);
    setTimeout(() => {
      update({ showItemMacros: v })
        .catch(() => toast({ message: "Não foi possível salvar. Tente de novo.", kind: "error" }))
        .finally(() => setMacros(null));
    }, 0);
  };
  useEffect(() => {
    void getRefOn().then(setCamRef);
  }, []);

  return (
    <Screen title="Ajustes">
      <View style={wide ? { flexDirection: "row", gap: 16, alignItems: "flex-start" } : { gap: 16 }}>
      <View style={{ flex: 1, gap: 16, minWidth: 0 }}>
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
        <Avatar name={user!.name} size={44} uri={user!.picture} />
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
          <ListRow label="Conquistas" value={streak.data ? `${streak.data.achievements.length} ganhas` : undefined} onPress={() => router.push("/conquistas")} />
          <ListRow label="Calcular meta pelo meu perfil" hint="Objetivo, peso, altura e atividade" onPress={() => router.push("/onboarding")} last />
        </ListGroup>
      </View>

      <View>
        <SectionLabel>Exibição</SectionLabel>
        {paid ? (
          <ToggleRow
            value={showMacros}
            onChange={changeMacros}
            label="Mostrar macros nos itens"
          />
        ) : (
          // Sem o plano pago: interruptor desligado e travado; tocar abre o convite.
          <Pressable
            onPress={() => setInvite(true)}
            accessibilityRole="button"
            accessibilityLabel="Mostrar macros nos itens, bloqueado"
            style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 44 }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="lock" size={16} color={c.textMuted} />
              <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>Mostrar macros nos itens</Text>
            </View>
            <View style={{ width: 48, height: 28, borderRadius: 14, padding: 3, justifyContent: "center", alignItems: "flex-start", backgroundColor: c.borderStrong, opacity: 0.5 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.surface }} />
            </View>
          </Pressable>
        )}
        <Text style={{ fontSize: 12, color: c.textMuted, paddingHorizontal: 4, paddingTop: 6 }}>
          Vale para o Diário e para os ingredientes de receita. Desligado, as linhas mostram só as calorias. A busca sempre mostra os macros.
        </Text>
      </View>

      <View>
        <SectionLabel>Corpo</SectionLabel>
        <ToggleRow
          value={camRef}
          onChange={(v) => {
            setCamRef(v);
            void setRefOn(v);
          }}
          label="Foto de referência na câmera"
        />
        <Text style={{ fontSize: 12, color: c.textMuted, paddingHorizontal: 4, paddingTop: 6 }}>
          Na câmera do registro do Corpo, a primeira foto da mesma pose aparece transparente por cima, para você se encaixar no mesmo lugar. Dá para ligar e desligar na própria câmera.
        </Text>
      </View>

      </View>
      <View style={{ flex: 1, gap: 16, minWidth: 0 }}>
      <View>
        <SectionLabel>App</SectionLabel>
        <ListGroup>
          {/* Idioma fica escondido enquanto o app só tem português. */}
          <ListRow label="Tema" value={THEME_LABEL[settings.theme]} onPress={() => setThemeOpen(true)} />
          <ListRow
            label="Notificações"
            hint={unread > 0 ? [inbox.notices > 0 && `${inbox.notices} aviso${inbox.notices > 1 ? "s" : ""}`, inbox.replies > 0 && `${inbox.replies} resposta${inbox.replies > 1 ? "s" : ""}`].filter(Boolean).join(" · ") + " não lido" + (unread > 1 ? "s" : "") : "Avisos, mensagens e lembretes"}
            dot={unread > 0}
            onPress={() => router.push("/avisos")}
          />
          {isWeb && inviteOn && (
            <ListRow
              label="Torne-se testador no Android"
              hint={tester ? "Você está na lista de testadores" : "Ajude a levar o app para a Play Store"}
              onPress={() => setTesterOpen(true)}
            />
          )}
          {appUpdate.level === "optional" && <ListRow label="Atualização disponível" hint="Versão nova do Fit Happens" value="Atualizar" onPress={() => void appUpdate.start()} />}
          <ListRow label="Enviar feedback" hint="Sugestões, opiniões e problemas" onPress={() => router.push("/feedback")} last={!admin} />
          {admin && <ListRow label="Administração" hint="Avisos, caixa de feedback e números" dot={admin.feedback.news > 0} onPress={() => router.push("/admin")} last />}
        </ListGroup>
      </View>

      <View>
        <SectionLabel>Dados</SectionLabel>
        <ListGroup>
          <ListRow label="Importar dados (CSV)" onPress={() => setImportOpen(true)} />
          <ListRow label="Exportar meus dados (CSV)" onPress={() => setExportOpen(true)} />
          <ListRow label="Acesso para assistente" onPress={() => router.push("/acesso-assistente")} last />
        </ListGroup>
      </View>

      <Button label="Sair" kind="danger" onPress={signOut} />
      <Text selectable style={{ fontSize: 12, color: c.textMuted, textAlign: "center" }}>{`Fit Happens ${appVersionLabel()}`}</Text>
      </View>
      </View>

      {isWeb && inviteOn && <TesterSheet visible={testerOpen} onClose={() => setTesterOpen(false)} current={tester} onSaved={setTester} />}
      <ThemeSheet visible={themeOpen} onClose={() => setThemeOpen(false)} current={settings.theme} />
      <Sheet visible={invite} onClose={() => setInvite(false)} title="Quer ver os macros em cada item?">
        <Text style={{ color: c.text, fontSize: 15, lineHeight: 22 }}>
          Com o plano pago você liga carboidratos, gorduras e proteínas em cada item do Diário e dos ingredientes. Os macros já aparecem nos totais, nos gráficos e na busca.
        </Text>
        <Button
          label="Ver planos"
          onPress={() => {
            setInvite(false);
            toast({ message: "Os planos chegam em breve" });
          }}
        />
        <Button label="Agora não" kind="link" onPress={() => setInvite(false)} />
      </Sheet>
      <ImportSheet visible={importOpen} onClose={() => setImportOpen(false)} />
      <ExportSheet visible={exportOpen} onClose={() => setExportOpen(false)} />
    </Screen>
  );
}

const THEME_HINT: Record<ThemePreference, string> = { system: "Segue o celular", light: "Sempre claro", dark: "Sempre escuro" };

/** Mini-tela de prévia (barra de título, duas linhas de texto e um botão) no tema pedido. */
function MiniScreen({ dark }: { dark: boolean }) {
  const bg = dark ? "#18181B" : "#FFFFFF";
  const title = dark ? "#FFFFFF" : "#18181B";
  const line = dark ? "#52525B" : "#D4D4D8";
  return (
    <View style={{ flex: 1, backgroundColor: bg, paddingHorizontal: 6, paddingTop: 7, gap: 4 }}>
      <View style={{ width: "45%", height: 5, borderRadius: 3, backgroundColor: title }} />
      <View style={{ width: "80%", height: 3, borderRadius: 2, backgroundColor: line }} />
      <View style={{ width: "60%", height: 3, borderRadius: 2, backgroundColor: line }} />
      <View style={{ width: "50%", height: 8, borderRadius: 4, backgroundColor: "#1D4ED8", marginTop: 4 }} />
    </View>
  );
}

/** Painel de tema: Automático, Claro ou Escuro, com uma mini-tela de prévia de cada. */
function ThemeSheet({ visible, onClose, current: saved }: { visible: boolean; onClose: () => void; current: ThemePreference }) {
  const c = usePalette();
  const update = useUpdateSettings();
  const toast = useToast();
  const options: ThemePreference[] = ["system", "light", "dark"];
  // A escolha aparece marcada na hora; o tema do app todo troca logo em seguida e, se falhar, volta com aviso.
  const [picked, setPicked] = useState<ThemePreference | null>(null);
  const current = picked ?? saved;
  const choose = (value: ThemePreference) => {
    setPicked(value);
    setTimeout(() => {
      update({ theme: value })
        .catch(() => toast({ message: "Não foi possível salvar o tema. Tente de novo.", kind: "error" }))
        .finally(() => setPicked(null));
    }, 0);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Tema">
      <Text style={{ fontSize: 14, color: c.textMuted }}>Escolha como o app aparece. Automático segue o tema do celular.</Text>
      <View style={{ flexDirection: "row", gap: 8, paddingVertical: 6 }}>
        {options.map((value) => {
          const on = value === current;
          return (
            <Pressable
              key={value}
              onPress={() => choose(value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={THEME_LABEL[value]}
              style={{ flex: 1, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.primarySoft : c.surface, padding: 8, gap: 4, alignItems: "center" }}
            >
              <View style={{ width: "100%", height: 76, borderRadius: 8, overflow: "hidden", flexDirection: "row", borderWidth: 1, borderColor: c.border }}>
                {value === "system" ? (
                  <>
                    <MiniScreen dark={false} />
                    <MiniScreen dark />
                  </>
                ) : (
                  <MiniScreen dark={value === "dark"} />
                )}
              </View>
              <Text style={{ fontSize: 14, color: on ? c.primary : c.text, fontWeight: "700" }}>{THEME_LABEL[value]}</Text>
              <Text style={{ fontSize: 11, color: c.textMuted }}>{THEME_HINT[value]}</Text>
              {on && (
                <View style={{ position: "absolute", top: 4, right: 4, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.surface, backgroundColor: c.primary, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="check" size={12} color="#FFFFFF" />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      {current !== "system" && (
        <Text style={{ fontSize: 12, color: c.textMuted, paddingBottom: 8 }}>{`Sempre ${THEME_LABEL[current].toLowerCase()}, mesmo com o celular no outro tema.`}</Text>
      )}
    </Sheet>
  );
}
