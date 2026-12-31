import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { brDate, todayISO } from "@/format";
import { usePalette } from "@/theme";
import { Button, Sheet, type Anchor } from "@/ui";
import { CalendarSheet } from "./DiarySheets";

export interface FoodFilters {
  owner?: "mine" | "system" | "community";
  source?: "user" | "taco" | "tbca" | "off" | "mfp-import";
  /** Criado de/até (dias, AAAA-MM-DD). */
  from?: string;
  to?: string;
}

export const OWNER_OPTIONS: { value: NonNullable<FoodFilters["owner"]>; label: string }[] = [
  { value: "mine", label: "Meus" },
  { value: "system", label: "Nativos e escaneados" },
  { value: "community", label: "Comunidade" },
];

export const SOURCE_OPTIONS: { value: NonNullable<FoodFilters["source"]>; label: string }[] = [
  { value: "user", label: "Criado por usuário" },
  { value: "taco", label: "TACO" },
  { value: "tbca", label: "TBCA" },
  { value: "off", label: "Open Food Facts" },
  { value: "mfp-import", label: "Importado" },
];

/** Quantos filtros estão ligados (o nome fica na própria busca). */
export const filterCount = (f: FoodFilters) => (f.owner ? 1 : 0) + (f.source ? 1 : 0) + (f.from || f.to ? 1 : 0);

/** Query string dos filtros para as rotas de busca (instantes ISO no fuso do aparelho). */
export function filterQuery(f: FoodFilters, toStart: (d: string) => string, toEnd: (d: string) => string): string {
  const p: string[] = [];
  if (f.owner) p.push(`owner=${f.owner}`);
  if (f.source) p.push(`source=${f.source}`);
  if (f.from) p.push(`createdFrom=${encodeURIComponent(toStart(f.from))}`);
  if (f.to) p.push(`createdTo=${encodeURIComponent(toEnd(f.to))}`);
  return p.join("&");
}

/**
 * Filtros da busca: dono, origem e período de criação (o nome é a própria busca).
 * `recipes` esconde dono e origem, que só existem para alimentos.
 */
export function FoodFiltersSheet({
  visible,
  anchor,
  value,
  recipes,
  hideOwner,
  onClose,
  onApply,
}: {
  visible: boolean;
  anchor?: Anchor | null;
  value: FoodFilters;
  recipes?: boolean;
  hideOwner?: boolean;
  onClose: () => void;
  onApply: (f: FoodFilters) => void;
}) {
  const c = usePalette();
  const [draft, setDraft] = useState<FoodFilters>(value);
  const [picking, setPicking] = useState<"from" | "to" | null>(null);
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
      <Text style={{ color: on ? c.primary : c.text, fontSize: 14, fontWeight: on ? "700" : "400" }}>{label}</Text>
    </Pressable>
  );
  const dateRow = (which: "from" | "to", label: string) => (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ fontSize: 12, color: c.textMuted }}>{label}</Text>
      <Pressable
        onPress={() => setPicking(which)}
        accessibilityRole="button"
        accessibilityLabel={`Criado ${label.toLowerCase()}`}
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
        {!recipes && !hideOwner && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: c.textMuted }}>Dono</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {chip("Todos", !draft.owner, () => setDraft((d) => ({ ...d, owner: undefined })))}
              {OWNER_OPTIONS.map((o) => chip(o.label, draft.owner === o.value, () => setDraft((d) => ({ ...d, owner: o.value }))))}
            </View>
          </View>
        )}
        {!recipes && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: c.textMuted }}>Origem</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {chip("Todas", !draft.source, () => setDraft((d) => ({ ...d, source: undefined })))}
              {SOURCE_OPTIONS.map((o) => chip(o.label, draft.source === o.value, () => setDraft((d) => ({ ...d, source: o.value }))))}
            </View>
          </View>
        )}
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: c.textMuted }}>Data de criação</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {dateRow("from", "De")}
            {dateRow("to", "Até")}
          </View>
          {!!draft.from && !!draft.to && draft.from > draft.to && <Text style={{ color: c.negative, fontSize: 12 }}>A data inicial é depois da final.</Text>}
        </View>
        <Button label="Aplicar filtros" onPress={() => onApply(draft)} disabled={!!draft.from && !!draft.to && draft.from > draft.to} />
        <Button label="Limpar filtros" kind="link" onPress={() => onApply({})} />
      </ScrollView>
      <CalendarSheet
        visible={picking != null}
        value={(picking ? draft[picking] : undefined) ?? today}
        title={picking === "from" ? "Criado a partir de" : "Criado até"}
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
