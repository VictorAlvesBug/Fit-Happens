import { Redirect, Tabs } from "expo-router";
import { useAuth } from "@/auth";
import { Icon, type IconName } from "@/ui";
import { usePalette } from "@/theme";

/** Menu inferior com as 5 áreas do app. */
const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: "index", title: "Diário", icon: "diario" },
  { name: "progresso", title: "Progresso", icon: "progresso" },
  { name: "corpo", title: "Corpo", icon: "corpo" },
  { name: "itens", title: "Meus itens", icon: "itens" },
  { name: "ajustes", title: "Ajustes", icon: "ajustes" },
];

export default function TabsLayout() {
  const c = usePalette();
  // Usuário novo vê o primeiro acesso antes do app (ausência do campo = já concluído).
  const needsOnboarding = useAuth().user?.settings.onboardingDone === false;
  if (needsOnboarding) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textMuted,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11 },
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarAccessibilityLabel: t.title,
            tabBarIcon: ({ color, focused }) => <Icon name={t.icon} color={color} strokeWidth={focused ? 2.2 : 1.6} />,
          }}
        />
      ))}
    </Tabs>
  );
}
