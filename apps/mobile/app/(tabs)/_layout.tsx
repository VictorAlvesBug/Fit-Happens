import { Redirect, Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/auth";
import { useDiary } from "@/diary";
import { useItemsSelecting } from "@/itemsSelection";
import { Icon, type IconName } from "@/ui";
import { usePalette } from "@/theme";
import { SideMenu } from "@/components/SideMenu";
import { useIsWide } from "@/useAppWidth";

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
  // Espaço extra embaixo: o traço de gestos do Android não pode ficar sobre os ícones.
  const bottomInset = useSafeAreaInsets().bottom;
  // Usuário novo vê o primeiro acesso antes do app (ausência do campo = já concluído).
  // Na seleção de itens do Diário e de Meus itens, a barra de ações ocupa o lugar do menu inferior.
  // Os dois hooks sempre rodam (um "||" pularia o segundo e quebraria a ordem dos hooks).
  const diarySelecting = useDiary().selection != null;
  const itemsSelecting = useItemsSelecting();
  const selecting = diarySelecting || itemsSelecting;
  const wide = useIsWide();
  const needsOnboarding = useAuth().user?.settings.onboardingDone === false;
  if (needsOnboarding) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      // Layout largo (web ≥ 900 px): menu lateral fixo no lugar do menu inferior.
      tabBar={wide ? (props) => <SideMenu {...props} /> : undefined}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? "left" : "bottom",
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textMuted,
        tabBarStyle: { display: selecting && !wide ? "none" : "flex", backgroundColor: c.surface, borderTopColor: c.border, height: 64 + bottomInset, paddingTop: 6, paddingBottom: bottomInset },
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
