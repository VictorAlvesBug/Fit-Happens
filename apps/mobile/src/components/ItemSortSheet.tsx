import { Pressable, Text, View } from "react-native";
import { DEFAULT_SORT, SORT_OPTIONS, dirLabels, naturalDir, type ItemsSort } from "@/itemsView";
import { usePalette } from "@/theme";
import { Sheet, type Anchor } from "@/ui";

/** Ordenar Meus itens: critério (alfabética, criação, modificação) e sentido. No site abre como janela ao lado do botão. */
export function ItemSortSheet({ visible, anchor, value, onClose, onChange }: { visible: boolean; anchor?: Anchor | null; value: ItemsSort; onClose: () => void; onChange: (s: ItemsSort) => void }) {
  const c = usePalette();
  const labels = dirLabels(value.key);
  return (
    <Sheet visible={visible} onClose={onClose} anchor={anchor} title="Ordenar por">
      {SORT_OPTIONS.map((o) => {
        const on = value.key === o.key;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(on ? value : { key: o.key, dir: naturalDir(o.key) })}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, borderTopWidth: 1, borderTopColor: c.border }}
          >
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? c.primary : c.borderStrong, alignItems: "center", justifyContent: "center" }}>
              {on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary }} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 15 }}>{o.label}</Text>
              {on && !!o.hint && <Text style={{ color: c.textMuted, fontSize: 12 }}>{o.hint}</Text>}
            </View>
          </Pressable>
        );
      })}
      <View style={{ flexDirection: "row", gap: 8, paddingTop: 10 }}>
        {(["asc", "desc"] as const).map((d) => {
          const on = value.dir === d;
          return (
            <Pressable
              key={d}
              onPress={() => onChange({ ...value, dir: d })}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ flex: 1, minHeight: 44, borderRadius: 10, borderWidth: on ? 2 : 1, borderColor: on ? c.primary : c.borderStrong, alignItems: "center", justifyContent: "center" }}
            >
              <Text style={{ color: on ? c.primary : c.text, fontWeight: on ? "700" : "400", fontSize: 13 }}>{labels[d]}</Text>
            </Pressable>
          );
        })}
      </View>
      {(value.key !== DEFAULT_SORT.key || value.dir !== DEFAULT_SORT.dir) && (
        <Pressable onPress={() => onChange(DEFAULT_SORT)} accessibilityRole="button" style={{ alignItems: "center", minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: c.primary, fontSize: 14 }}>Voltar à ordem alfabética</Text>
        </Pressable>
      )}
    </Sheet>
  );
}
