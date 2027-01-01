import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { brDate, todayISO } from "@/format";
import { usePalette } from "@/theme";
import { Button, Sheet, type Anchor } from "@/ui";
import { CalendarSheet } from "./DiarySheets";

export interface FoodFilters {
  /** Origens marcadas (vale qualquer uma): mine, others (criado por mim / por outro usuário) ou a fonte do alimento. */
  origins?: Origin[];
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
export const filterCount = (f: FoodFilters) => (f.origins?.length ? 1 : 0) + (f.from || f.to ? 1 : 0) + (f.editFrom || f.editTo ? 1 : 0);

/** Query string dos filtros para as rotas de busca e de lista (instantes ISO no fuso do aparelho). */
export function filterQuery(f: FoodFilters, toStart: (d: string) => string, toEnd: (d: string) => string): string {
  const p: string[] = [];
  if (f.origins?.length) p.push(`origin=${f.origins.join(",")}`);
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
  const [picking, setPicking] = useState<"from" | "to" | "editFrom" | "editTo" | null>(null);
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
  const dateRow = (which: "from" | "to" | "editFrom" | "editTo", label: string, what = "Criado") => (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ fontSize: 12, color: c.textMuted }}>{label}</Text>
      <Pressable
        onPress={() => setPicking(which)}
        accessibilityRole="button"
        accessibilityLabel={`${what} ${label.toLowerCase()}`}
        style={{ minHeight: 44, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
      >
        <Text style={{ color: draft[which] ? c.text : c.textMuted, fontSize: 15 }}>{draft[which] ? brDate(draft[which]!) : "dd/MM/aaaa"}</Text>
        {!!draft[which] && (
          <Pressable onPress={() => setDraft((d) => ({ ...d, [which]: undefined }))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Limpar ${label.toLowerCase()}`}>
            <Text style={{ color: c.textSubtle, fontSize: 16 }}>×</Text>
          </Pressable>
        )}
      </Pressable>
    </View>
  );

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
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: c.textMuted }}>Data de criação</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {dateRow("from", "De")}
            {dateRow("to", "Até")}
          </View>
          {!!draft.from && !!draft.to && draft.from > draft.to && <Text style={{ color: c.negative, fontSize: 12 }}>A data inicial é depois da final.</Text>}
        </View>
        {withEdit && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: c.textMuted }}>Data de edição</Text>
            <View style={{ flexDirection: "row", gap: 10 }}>
              {dateRow("editFrom", "De", "Editado")}
              {dateRow("editTo", "Até", "Editado")}
            </View>
            {!!draft.editFrom && !!draft.editTo && draft.editFrom > draft.editTo && <Text style={{ color: c.negative, fontSize: 12 }}>A data inicial é depois da final.</Text>}
          </View>
        )}
        <Button label="Aplicar filtros" onPress={() => onApply(draft)} disabled={(!!draft.from && !!draft.to && draft.from > draft.to) || (!!draft.editFrom && !!draft.editTo && draft.editFrom > draft.editTo)} />
        <Button label="Limpar filtros" kind="link" onPress={() => onApply({})} />
      </ScrollView>
      <CalendarSheet
        visible={picking != null}
        value={(picking ? draft[picking] : undefined) ?? today}
        title={picking === "from" ? "Criado a partir de" : picking === "to" ? "Criado até" : picking === "editFrom" ? "Editado a partir de" : "Editado até"}
        confirmLabel="Usar este dia"
        onClose={() => setPicking(null)}
        onPick={(iso) => {
          if (picking) setDraft((d) => ({ ...d, [picking]: iso }));
          setPicking(null);
        }}
      />
    </Sheet>
  );
}
