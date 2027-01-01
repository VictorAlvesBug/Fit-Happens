import { Pressable, Text, View } from "react-native";
import { TextInput } from "@/components/TextInput";
import { useRef } from "react";
import { router } from "expo-router";
import { scaleNutrients, sumNutrients, type DiaryEntry, type Nutrients } from "@fit-happens/shared";
import { fmt } from "@/format";
import { plateAmount } from "@/plate";
import { macroLine, onIngredientPicked } from "@/items";
import { usePalette } from "@/theme";
import { Icon } from "@/ui";
import { Checkbox } from "./DiarySheets";
import { NavPressable } from "@/components/NavPressable";

/** Ingrediente no prato (quantidade que foi para este lançamento). */
export interface PlateItem {
  type: "food" | "recipe";
  refId: string;
  name: string;
  per100g: Nutrients;
  /** Texto do campo (gramas no prato). */
  text: string;
  /** Desmarcado: o ingrediente fica fora do prato (o peso digitado é guardado para quando voltar). */
  off?: boolean;
}

export interface CompositionState {
  items: PlateItem[];
  dirty: boolean;
  /** Quantos itens do começo da lista são ingredientes da receita; o que vem depois entrou como extra. */
  baseCount: number;
}

/** Composição inicial: os ingredientes do snapshot na escala da quantidade lançada. */
export function initialComposition(entry: DiaryEntry): CompositionState {
  const r = entry.snapshot.recipe;
  const scale = r && r.totalWeightG > 0 ? entry.grams / r.totalWeightG : 0;
  return {
    items: (r?.ingredients ?? []).map((i) => ({
      type: i.type,
      refId: i.refId,
      name: i.name,
      per100g: i.per100g,
      // Uma casa decimal, como em "Ajustar ingredientes": inteiros escondiam 3,2 g como "3" e a edição salvava outro peso.
      text: fmt(Math.round(i.grams * scale * 10) / 10, 1).replace(/\./g, ""),
    })),
    dirty: false,
    baseCount: (r?.ingredients ?? []).length,
  };
}

/** Gramas no prato: desmarcado ou campo em branco = 0 (fora do prato); texto inválido = null. */
export const plateGrams = (item: PlateItem) => (item.off ? 0 : plateAmount(item.text));

/**
 * "Receita só neste lançamento" (12): ajusta quanto de cada ingrediente foi
 * para o prato, sem mudar a receita salva (a não ser que marque "Salvar também na receita").
 */
export function RecipeComposition({ state, onChange }: { state: CompositionState; onChange: (s: CompositionState) => void }) {
  const c = usePalette();
  // O seletor de ingredientes pode incluir vários seguidos: cada um parte do estado mais recente.
  const latest = useRef(state);
  latest.current = state;
  const set = (patch: Partial<CompositionState>) => onChange({ ...state, ...patch, dirty: patch.dirty ?? true });
  const total = sumNutrients(state.items.map((i) => scaleNutrients(i.per100g, plateGrams(i) ?? 0)));
  const addExtra = () => {
    onIngredientPicked((ing) =>
      onChange({
        ...latest.current,
        dirty: true,
        items: [...latest.current.items, { type: ing.type, refId: ing.refId, name: ing.name, per100g: ing.per100g, text: String(Math.round(ing.grams)) }],
      }),
    );
    router.push({ pathname: "/pick-ingredient", params: { title: "Ingrediente extra" } });
  };

  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: c.textMuted, fontSize: 13 }}>Quanto de cada ingrediente foi para o seu prato</Text>
      {state.items.map((item, i) => {
        const extra = i >= state.baseCount;
        return (
          <View key={`${i}:${item.type}:${item.refId}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, opacity: !extra && item.off ? 0.5 : 1 }}>
            {extra ? (
              <Pressable
                onPress={() => set({ items: state.items.filter((_, j) => j !== i) })}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Remover ${item.name}`}
                style={{ width: 28, height: 44, alignItems: "center", justifyContent: "center" }}
              >
                <Icon name="trash" size={20} color={c.negative} />
              </Pressable>
            ) : (
              <Pressable
                onPress={() => set({ items: state.items.map((x, j) => (j === i ? { ...x, off: !x.off } : x)) })}
                hitSlop={6}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !item.off }}
                accessibilityLabel={`Incluir ${item.name}`}
                style={{ width: 28, height: 44, alignItems: "center", justifyContent: "center" }}
              >
                <Checkbox on={!item.off} c={c} />
              </Pressable>
            )}
            <NavPressable
              href={{ pathname: item.type === "recipe" ? "/recipe/[id]" : "/food/[id]", params: { id: item.refId, view: "1" } } as never}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Detalhes de ${item.name}`}
              style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="details" size={19} color={c.textMuted} />
            </NavPressable>
            <Text style={{ flex: 1, color: c.text, fontSize: 14 }} numberOfLines={2}>
              {item.name}
            </Text>
            <TextInput
              value={item.text}
              onChangeText={(t) => set({ items: state.items.map((x, j) => (j === i ? { ...x, text: t } : x)) })}
              keyboardType="decimal-pad"
              selectTextOnFocus
              accessibilityLabel={`Gramas de ${item.name}`}
              style={{ width: 76, minHeight: 44, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, textAlign: "center", color: c.text, fontSize: 15 }}
            />
            <Text style={{ color: c.textMuted }}>g</Text>
          </View>
        );
      })}
      <Pressable onPress={addExtra} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
        <Text style={{ color: c.primary, fontWeight: "600" }}>+ Ingrediente extra só aqui</Text>
      </Pressable>
      <View style={{ backgroundColor: c.surfaceAlt, borderRadius: 12, padding: 12, flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: c.text, fontWeight: "700", fontSize: 16 }}>{fmt(total.kcal, 0)} kcal</Text>
        <Text style={{ color: c.textMuted }}>{macroLine(total)}</Text>
      </View>
    </View>
  );
}
