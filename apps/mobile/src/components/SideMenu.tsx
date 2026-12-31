import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Icon, type IconName } from "@/ui";
import { usePalette } from "@/theme";
import { SIDEBAR_WIDTH } from "@/useAppWidth";

/** Rótulos e ícones das áreas, na ordem do menu (a mesma do menu inferior do celular). */
const ITEMS: Record<string, { title: string; icon: IconName }> = {
  index: { title: "Diário", icon: "diario" },
  progresso: { title: "Progresso", icon: "progresso" },
  corpo: { title: "Corpo", icon: "corpo" },
  itens: { title: "Meus itens", icon: "itens" },
  ajustes: { title: "Ajustes", icon: "ajustes" },
};

/** Menu lateral fixo do layout largo (web, a partir de 900 px). */
export function SideMenu({ state, navigation }: BottomTabBarProps) {
  const c = usePalette();
  return (
    <View style={{ width: SIDEBAR_WIDTH, backgroundColor: c.surface, borderRightWidth: 1, borderRightColor: c.border, paddingHorizontal: 12, paddingTop: 22, gap: 4 }}>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: "800", paddingHorizontal: 10, paddingBottom: 18 }}>Fit Happens</Text>
      {state.routes.map((route, i) => {
        const item = ITEMS[route.name];
        if (!item) return null;
        const focused = state.index === i;
        const color = focused ? c.primary : c.textMuted;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityLabel={item.title}
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 12,
              paddingVertical: 12,
              borderRadius: 10,
              backgroundColor: focused ? c.primarySoft : "transparent",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Icon name={item.icon} color={color} strokeWidth={focused ? 2.2 : 1.6} />
            <Text style={{ color, fontSize: 15, fontWeight: focused ? "700" : "500" }}>{item.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const HREF: Record<string, string> = { index: "/", progresso: "/progresso", corpo: "/corpo", itens: "/itens", ajustes: "/ajustes" };

/** O mesmo menu para as telas dedicadas (fora das abas): `active` é a área a destacar; tocar volta para a área escolhida. */
export function StaticSideMenu({ active }: { active: string }) {
  const c = usePalette();
  return (
    <View style={{ width: SIDEBAR_WIDTH, backgroundColor: c.surface, borderRightWidth: 1, borderRightColor: c.border, paddingHorizontal: 12, paddingTop: 22, gap: 4 }}>
      <Text style={{ color: c.text, fontSize: 18, fontWeight: "800", paddingHorizontal: 10, paddingBottom: 18 }}>Fit Happens</Text>
      {Object.entries(ITEMS).map(([key, item]) => {
        const focused = key === active;
        const color = focused ? c.primary : c.textMuted;
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={item.title}
            accessibilityState={{ selected: focused }}
            onPress={() => router.navigate(HREF[key] as never)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 12,
              paddingVertical: 12,
              borderRadius: 10,
              backgroundColor: focused ? c.primarySoft : "transparent",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Icon name={item.icon} color={color} strokeWidth={focused ? 2.2 : 1.6} />
            <Text style={{ color, fontSize: 15, fontWeight: focused ? "700" : "500" }}>{item.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
