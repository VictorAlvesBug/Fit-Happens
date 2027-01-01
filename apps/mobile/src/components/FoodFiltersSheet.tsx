import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { brDate, todayISO } from "@/format";
import { usePalette } from "@/theme";
import { Button, Sheet, type Anchor } from "@/ui";
import { DateRangeSheet } from "./DateRangeSheet";

export interface FoodFilters {
  /** Origens marcadas (vale qualquer uma): mine, others (criado por mim / por outro usuário) ou a fonte do alimento. */
  origins?: Origin[];
  /** only = só favoritos, not = só não favoritos; sem valor = todos (só em Meus itens). */
  favorite?: "only" | "not";
  /** Criado de/até (dias, AAAA-MM-DD). */
  from?: string;
  to?: string;
  /** Editado de/até (dias, AAAA-MM-DD); só em Meus itens. */
  editFrom?: string;
  editTo?: string;
}

export type Origin = "mine" | "others" | "imported" | "taco" | "tbca" | "off" | "mfp-import";

export const CREATOR_OPTIONS: { value: Origin; label: string }[] = [
  { value: "mine", label: "Criado por mim" },
  { value: "others", label: "Criado por outro usuário" },
];

export const SOURCE_OPTIONS: { value: Origin; label: string }[] = [
  { value: "taco", label: "TACO" },
  { value: "tbca", label: "TBCA" },
  { value: "off", label: "Open Food Facts" },
  { value: "imported", label: "Importado" },
];

/** Em Meus Alimentos só existem itens do próprio usuário: criados por ele ou importados (TACO etc. ficam na busca do Diário). */
export const MY_FOOD_ORIGINS: Origin[] = ["mine", "imported"];

/** Receitas só têm criador: as origens de fonte (TACO etc.) não se aplicam a elas. */
export const recipeOrigins = (f: FoodFilters): Origin[] => (f.origins ?? []).filter((o) => o === "mine" || o === "others");

/** Com origens marcadas só de fonte (TACO etc.), nenhuma receita entra. */
export const wantsRecipes = (f: FoodFilters) => !f.origins?.length || recipeOrigins(f).length > 0;

/** Quantos grupos de filtro estão ligados (o nome fica na própria busca). */
export const filterCount = (f: FoodFilters) => (f.origins?.length ? 1 : 0) + (f.favorite ? 1 : 0) + (f.from || f.to ? 1 : 0) + (f.editFrom || f.editTo ? 1 : 0);

/** Query string dos filtros para as rotas de busca e de lista (instantes ISO no fuso do aparelho). */
export function filterQuery(f: FoodFilters, toStart: (d: string) => string, toEnd: (d: string) => string): string {
  const p: string[] = [];
  if (f.origins?.length) p.push(`origin=${f.origins.join(",")}`);
  if (f.favorite) p.push(`favorite=${f.favorite}`);
  if (f.from) p.push(`createdFrom=${encodeURIComponent(toStart(f.from))}`);
  if (f.to) p.push(`createdTo=${encodeURIComponent(toEnd(f.to))}`);
  if (f.editFrom) p.push(`updatedFrom=${encodeURIComponent(toStart(f.editFrom))}`);
  if (f.editTo) p.push(`updatedTo=${encodeURIComponent(toEnd(f.editTo))}`);
  return p.join("&");
}

/** Marca ou desmarca uma origem (de marcar várias). */
const toggleOrigin = (d: FoodFilters, o: Origin): FoodFilters => {
  const cur = d.origins ?? [];
  const next = cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o];
  return { ...d, origins: next.length ? next : undefined };
};

/**
 * Filtros da busca: origem (de marcar várias), período de criação e, em Meus itens (`withEdit`), de edição.
 * Em `recipes` só há "Criada por" (mim / outro usuário): TACO e as outras fontes só existem para alimentos.
 */
export function FoodFiltersSheet({
  visible,
  anchor,
  value,
  recipes,
  myFoods,
  withEdit,
  onClose,
  onApply,
}: {
  visible: boolean;
  anchor?: Anchor | null;
  value: FoodFilters;
  recipes?: boolean;
  /** Meus Alimentos: só as origens que itens do usuário podem ter (criado por mim, importado). */
  myFoods?: boolean;
  withEdit?: boolean;
  onClose: () => void;
  onApply: (f: FoodFilters) => void;
}) {
  const c = usePalette();
  const [draft, setDraft] = useState<FoodFilters>(value);
  const [picking, setPicking] = useState<"created" | "edited" | null>(null);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);

  const today = todayISO();
  const chip = (label: string, on: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 14, minHeight: 40, borderRadius: 20, justifyContent: "center", borderWidth: on ? 2 : 1, borderColor: on ? c.primary : c.borderStrong }}
    >
      <Text style={{ color: on ? c.primary : c.text, fontSize: 14, fontWeight: on ? "700" : "400" }}>{on ? "✓ " : ""}{label}</Text>
    </Pressable>
  );
  const rangeRow = (which: "created" | "edited", label: string) => {
    const [kf, kt] = which === "created" ? (["from", "to"] as const) : (["editFrom", "editTo"] as const);
    const f = draft[kf];
    const t = draft[kt];
    const has = !!f && !!t;
    return (
      <Pressable
        onPress={() => setPicking(which)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={{ minHeight: 44, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
      >
        <Text style={{ color: has ? c.text : c.textMuted, fontSize: 15 }}>{has ? `${brDate(f!)} – ${brDate(t!)}` : "Qualquer data"}</Text>
        {has && (
          <Pressable onPress={() => setDraft((d) => ({ ...d, [kf]: undefined, [kt]: undefined }))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Limpar ${label.toLowerCase()}`}>
            <Text style={{ color: c.textSubtle, fontSize: 16 }}>×</Text>
          </Pressable>
        )}
      </Pressable>
    );
  };

  return (
    <Sheet visible={visible} onClose={onClose} anchor={anchor} title="Filtros">
      <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: c.textMuted }}>{recipes ? "Criada por" : "Origem"}</Text>
          <Text style={{ fontSize: 12, color: c.textSubtle }}>Marque uma ou mais. “Todas” fica marcada quando nada está marcado; tocar nela desmarca tudo.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {chip("Todas", !draft.origins?.length, () => setDraft((d) => ({ ...d, origins: undefined })))}
            {(recipes ? CREATOR_OPTIONS.map((o) => ({ ...o, label: o.value === "mine" ? "Criada por mim" : "Criada por outro usuário" })) : (myFoods ? [...CREATOR_OPTIONS.filter((o) => o.value === "mine"), ...SOURCE_OPTIONS.filter((o) => o.value === "imported")] : [...CREATOR_OPTIONS, ...SOURCE_OPTIONS])).map((o) =>
              chip(o.label, !!draft.origins?.includes(o.value), () => setDraft((d) => toggleOrigin(d, o.value))),
            )}
          </View>
        </View>
        {withEdit && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: c.textMuted }}>Favoritos</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {chip("Todos", !draft.favorite, () => setDraft((d) => ({ ...d, favorite: undefined })))}
              {chip("★ Só favoritos", draft.favorite === "only", () => setDraft((d) => ({ ...d, favorite: "only" })))}
              {chip("Só não favoritos", draft.favorite === "not", () => setDraft((d) => ({ ...d, favorite: "not" })))}
            </View>
          </View>
        )}
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: c.textMuted }}>Data de criação</Text>
          {rangeRow("created", "Data de criação")}
        </View>
        {withEdit && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: c.textMuted }}>Data de edição</Text>
            {rangeRow("edited", "Data de edição")}
          </View>
        )}
        <Button label="Aplicar filtros" onPress={() => onApply(draft)} />
        <Button label="Limpar filtros" kind="link" onPress={() => onApply({})} />
      </ScrollView>
      <DateRangeSheet
        visible={picking != null}
        value={
          picking === "edited"
            ? { from: draft.editFrom ?? today, to: draft.editTo ?? today }
            : { from: draft.from ?? today, to: draft.to ?? today }
        }
        title={picking === "edited" ? "Data de edição" : "Data de criação"}
        applyLabel="Usar período"
        onClose={() => setPicking(null)}
        onApply={(r) => {
          setDraft((d) => (picking === "edited" ? { ...d, editFrom: r.from, editTo: r.to } : { ...d, from: r.from, to: r.to }));
          setPicking(null);
        }}
      />
    </Sheet>
  );
}
