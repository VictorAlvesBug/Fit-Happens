import { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { scaleNutrients, sumNutrients, type Nutrients, type ResolvedRecipe, type Serving } from "@fit-happens/shared";
import type { PlateIngredient } from "@/diary";
import { TextInput } from "@/components/TextInput";
import { fmt } from "@/format";
import { macroLine, onIngredientPicked } from "@/items";
import { usePalette } from "@/theme";
import { Icon, Tag } from "@/ui";
import { Checkbox } from "./DiarySheets";
import { plateAmount, plateIsValid, plateNutrientsPer100g } from "@/plate";
import type { PlateItem } from "./RecipeComposition";

/** Gramas do ingrediente no prato: desmarcado ou campo em branco = 0 (fora do prato). */
const plateGrams = (item: PlateItem) => (item.off ? 0 : plateAmount(item.text));
/** Texto que vale para o prato (vazio quando o ingrediente está desmarcado). */
const effectiveText = (item: PlateItem) => (item.off ? "" : item.text);
/** O prato difere da receita: peso, ingrediente marcado/desmarcado, extra que entrou ou saiu. */
const differs = (items: PlateItem[], base: PlateItem[]) =>
  items.length !== base.length || items.some((it, i) => key(it) !== key(base[i]) || it.text !== base[i].text || !!it.off !== !!base[i].off);

const key = (i: { type: string; refId: string }) => `${i.type}:${i.refId}`;
const asText = (g: number) => fmt(g, 1).replace(/\./g, "");

/** Ingredientes da receita na escala de `grams` de receita pronta. */
function plateFrom(recipe: ResolvedRecipe, grams: number): PlateItem[] {
  const scale = recipe.totalWeightG > 0 ? grams / recipe.totalWeightG : 0;
  return recipe.ingredients.map((i) => ({
    type: i.type,
    refId: i.refId,
    name: i.name,
    per100g: i.per100g,
    text: asText(Math.round(i.grams * scale * 10) / 10),
  }));
}

export interface AdjustIngredientsState {
  open: boolean;
  setOpen: (open: boolean) => void;
  items: PlateItem[];
  base: PlateItem[];
  /** O prato difere da receita salva (algum peso mudou, ou entrou/saiu ingrediente). */
  dirty: boolean;
  /** Os pesos digitados são números e sobrou algum ingrediente. */
  valid: boolean;
  /** Peso do prato pronto (soma crua × peso pronto ÷ peso cru da receita). */
  plateWeight: number;
  /** O que mandar ao lançar quando o prato foi mexido; `null` = usar o valor do campo de quantidade. */
  launch: { grams: number; ingredients?: PlateIngredient[] } | null;
  /** Avisar o hook da quantidade escolhida: sem ajuste recalcula o prato; com ajuste escala todos juntos. */
  onQuantity: (grams: number) => void;
  edit: (items: PlateItem[]) => void;
  /** Volta ao original; `grams` é a quantidade que o campo de quantidade volta a mostrar. */
  reset: (grams: number) => void;
  /** Muda a cada ajuste de ingrediente: o campo de quantidade é recriado com o peso do prato. */
  quantityKey: string;
  /** Depois de mexer nos ingredientes a quantidade é só em gramas (o prato não tem as porções da receita). */
  servingsOverride: Serving[] | null;
  initialOverride: { grams: number } | null;
  /** Nutrientes por 100 g do prato (para a prévia da refeição). */
  per100g: Nutrients | null;
}

/**
 * "Ajustar ingredientes" antes de lançar uma receita: o prato começa igual à receita salva na
 * quantidade escolhida; qualquer mudança vira um lançamento "Personalizado" (a receita não muda).
 */
export function useAdjustIngredients(recipe: ResolvedRecipe | null): AdjustIngredientsState {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ base: PlateItem[]; items: PlateItem[] } | null>(null);
  // Sobe a cada ajuste de ingrediente (e na volta ao original): recria o campo de quantidade.
  const [rev, setRev] = useState(0);
  const grams = useRef(0);

  const rawTotal = recipe?.totalRawG ?? 0;
  const cookFactor = recipe && rawTotal > 0 && recipe.totalWeightG > 0 ? recipe.totalWeightG / rawTotal : 1;
  const items = state?.items ?? [];
  const base = state?.base ?? [];
  const parsed = items.map((i) => plateGrams(i));
  const valid = plateIsValid(items.map(effectiveText));
  const plateWeight = Math.round(parsed.reduce<number>((t, g) => t + (g ?? 0), 0) * cookFactor * 10) / 10;
  const dirty = !!state && differs(items, base);

  const ensure = useCallback(
    (g: number) => {
      if (!recipe || g <= 0) return;
      const fresh = plateFrom(recipe, g);
      setState({ base: fresh, items: fresh });
    },
    [recipe],
  );

  const onQuantity = useCallback(
    (g: number) => {
      grams.current = g;
      if (!recipe) return;
      setState((cur) => {
        if (!cur) return cur;
        const wasDirty = differs(cur.items, cur.base);
        if (!wasDirty) {
          const fresh = plateFrom(recipe, g);
          const same = fresh.length === cur.items.length && fresh.every((it, i) => it.text === cur.items[i].text);
          return same ? cur : { base: fresh, items: fresh };
        }
        const now = cur.items.reduce((t, i) => t + (plateGrams(i) ?? 0), 0) * cookFactor;
        if (now <= 0 || Math.abs(g - now) < 0.2) return cur;
        const k = g / now;
        const scale = (list: PlateItem[]) => list.map((i) => ({ ...i, text: asText(Math.round((plateAmount(i.text) ?? 0) * k * 10) / 10) }));
        return { base: scale(cur.base), items: scale(cur.items) };
      });
    },
    [recipe, cookFactor],
  );

  const toggle = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (next && !state) ensure(grams.current);
    },
    [state, ensure],
  );

  const touched = rev > 0 && !!state;
  const launch = !touched
    ? null
    : dirty
      ? {
          grams: plateWeight,
          ingredients: items
            .filter((i) => (plateGrams(i) ?? 0) > 0)
            .map((i) => ({ type: i.type, refId: i.refId, grams: Math.round((plateGrams(i) ?? 0) * 10) / 10 })),
        }
      : { grams: plateWeight };

  return {
    open,
    setOpen: toggle,
    items,
    base,
    dirty,
    valid,
    plateWeight,
    launch,
    onQuantity,
    edit: (next) => {
      setState((cur) => (cur ? { ...cur, items: next } : cur));
      setRev((r) => r + 1);
    },
    reset: (g) => {
      if (recipe && g > 0) {
        const fresh = plateFrom(recipe, g);
        setState({ base: fresh, items: fresh });
      }
      setRev(0);
    },
    quantityKey: String(rev),
    servingsOverride: touched ? [] : null,
    initialOverride: touched ? { grams: plateWeight } : null,
    per100g: touched ? plateNutrientsPer100g(items.map((i) => ({ per100g: i.per100g, text: effectiveText(i) })), plateWeight) : null,
  };
}

/** Botão "Ajustar ingredientes" e, aberto, a lista com o peso de cada ingrediente. */
export function AdjustIngredients({ adj, onReset }: { adj: AdjustIngredientsState; onReset: () => void }) {
  const c = usePalette();
  const latest = useRef(adj.items);
  latest.current = adj.items;

  const addExtra = () => {
    onIngredientPicked((ing) =>
      adj.edit([...latest.current, { type: ing.type, refId: ing.refId, name: ing.name, per100g: ing.per100g, text: String(Math.round(ing.grams)) }]),
    );
    router.push({ pathname: "/pick-ingredient", params: { title: "Ingrediente extra" } });
  };

  return (
    <View style={{ gap: 4 }}>
      <Pressable
        onPress={() => adj.setOpen(!adj.open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: adj.open }}
        accessibilityLabel="Ajustar ingredientes"
        style={({ pressed }) => ({
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 14,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: c.primary,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text style={{ color: c.primary, fontSize: 16, fontWeight: "700" }}>{`Ajustar ingredientes ${adj.open ? "▴" : "▾"}`}</Text>
        {adj.dirty && <Tag label="Personalizado" tone="info" icon="edit" />}
      </Pressable>

      {adj.open &&
        adj.items.map((item, i) => {
          // Os ingredientes da receita ficam nas primeiras posições; o que vem depois entrou como extra
          // (mesmo que seja um alimento que a receita já tem).
          const extra = i >= adj.base.length;
          const orig = adj.base[i];
          const changed = extra || (!!orig && (item.text !== orig.text || !!item.off !== !!orig.off));
          const g = plateGrams(item) ?? 0;
          const n = scaleNutrients(item.per100g, item.off ? plateAmount(item.text) ?? 0 : g);
          return (
            <View
              key={`${i}:${key(item)}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border, opacity: g === 0 ? 0.5 : 1 }}
            >
              {!extra && (
                <Pressable
                  onPress={() => adj.edit(adj.items.map((x, j) => (j === i ? { ...x, off: !x.off } : x)))}
                  hitSlop={6}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !item.off }}
                  accessibilityLabel={`Incluir ${item.name}`}
                  style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}
                >
                  <Checkbox on={!item.off} c={c} />
                </Pressable>
              )}
              {extra && (
                <Pressable
                  onPress={() => adj.edit(adj.items.filter((_, j) => j !== i))}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Remover ${item.name}`}
                  style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}
                >
                  <Icon name="trash" size={20} color={c.negative} />
                </Pressable>
              )}
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                {changed && <Tag label="Personalizado" tone="info" icon="edit" />}
                <Text style={{ color: c.text, fontSize: 15 }} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={{ color: c.textMuted, fontSize: 12 }} numberOfLines={1}>
                  {`${fmt(n.kcal, 0)} kcal · ${macroLine(n)}`}
                </Text>
              </View>
              <TextInput
                value={item.text}
                onChangeText={(t) => adj.edit(adj.items.map((x, j) => (j === i ? { ...x, text: t } : x)))}
                keyboardType="decimal-pad"
                selectTextOnFocus
                accessibilityLabel={`Gramas de ${item.name}`}
                style={{ width: 76, minHeight: 44, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, textAlign: "right", paddingHorizontal: 10, color: c.text, fontSize: 15, fontWeight: "700" }}
              />
              <Text style={{ color: c.textMuted }}>g</Text>
            </View>
          );
        })}

      {adj.open && (
        <>
          <Pressable onPress={addExtra} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={{ color: c.primary, fontWeight: "600", fontSize: 14 }}>+ Adicionar ingrediente</Text>
          </Pressable>
          {adj.dirty && (
            <Pressable onPress={onReset} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={{ color: c.textMuted, fontWeight: "600", fontSize: 14 }}>↺ Voltar ao original</Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}

/** Soma dos ingredientes do prato (para quem mostra o total sem passar pela quantidade). */
export const plateNutrients = (items: PlateItem[]) => sumNutrients(items.map((i) => scaleNutrients(i.per100g, plateGrams(i) ?? 0)));
