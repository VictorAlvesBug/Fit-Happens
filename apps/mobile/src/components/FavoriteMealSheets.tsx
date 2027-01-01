import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { scaleNutrients, type DiaryEntry, type FavoriteMeal, type FavoriteMealItem, type MealSlot } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { MacroPanel } from "@/components/MacroPanel";
import { PlaceSelector } from "@/components/PlaceSelector";
import { onIngredientPicked } from "@/items";
import { mealForNow, parseQuantity } from "@/format";
import { useShowItemMacros } from "@/plan";
import { TextInput } from "@/components/TextInput";
import { ApiError } from "@/api";
import { useDiary } from "@/diary";
import { errorMessage } from "@/diaryActions";
import { appliesTo, favoriteItemsFromEntries, favoriteMealLine, favoriteMealTotals, findSameName, scaledItem, sortForMeal, useFavoriteMeals } from "@/favoriteMeals";
import { dayName, fmt, quantityLabel, todayISO } from "@/format";
import { usePalette } from "@/theme";
import { Checkbox } from "@/components/DiarySheets";
import { Button, Chip, Icon, Select, Sheet, useToast, type Anchor } from "@/ui";

/** "300 kcal · C 30 g · G 9 g · P 25 g": nome à parte; sem contagem de itens. Sem macros salvos ou com macros desligados, só as calorias. */
export function useFavoriteMealLine() {
  const showMacros = useShowItemMacros();
  return (m: Pick<FavoriteMeal, "items">) => favoriteMealLine(m, showMacros, fmt);
}

const itemLabel = (i: FavoriteMealItem) => quantityLabel({ grams: i.grams, ...(i.serving ? { serving: i.serving } : {}) });

const qtyOf = (i: FavoriteMealItem) => (i.serving ? i.serving.quantity : i.grams);
const roundQty = (n: number) => Math.round(n * 100) / 100;
const qtyText = (n: number) => String(roundQty(n)).replace(".", ",");

/** Gramas (ou unidades da porção salva) a partir do texto digitado; vazio ou inválido conta como 0. */
const qtyFromText = (t: string) => parseQuantity(t) ?? 0;

/**
 * Quantidade digitável (gramas, ou a unidade da porção salva). O texto fica com quem usa o campo, como em
 * "Ajustar ingredientes": um estado local aqui dentro era refeito a cada mudança da linha e desfazia a seleção
 * na web (o valor selecionava e deselecionava logo em seguida, sem cursor) e, no Android, o cursor pulava
 * de campo ao apagar.
 */
function QtyField({ item, text, onChangeText }: { item: FavoriteMealItem; text: string; onChangeText: (t: string) => void }) {
  const c = usePalette();
  const ok = qtyFromText(text) > 0;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <TextInput
        value={text}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        selectTextOnFocus
        accessibilityLabel={`Quantidade de ${item.name}`}
        style={{ width: 76, minHeight: 44, borderWidth: 1, borderColor: ok ? c.borderStrong : c.negative, borderRadius: 10, textAlign: "center", color: c.text, fontSize: 15 }}
      />
      <Text style={{ color: c.textMuted, minWidth: 28 }} numberOfLines={1}>
        {item.serving ? item.serving.name : "g"}
      </Text>
    </View>
  );
}

/** Caixa de seleção do item (a mesma de "Ajustar ingredientes"): desmarcado, o item fica fora deste lançamento. */
function IncludeBox({ name, on, onToggle }: { name: string; on: boolean; onToggle: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onToggle}
      hitSlop={6}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`Incluir ${name}`}
      style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}
    >
      <Checkbox on={on} c={c} />
    </Pressable>
  );
}

function TrashButton({ name, onPress, disabled }: { name: string; onPress: () => void; disabled?: boolean }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`Tirar ${name}`}
      style={{ width: 36, height: 44, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.3 : 1 }}
    >
      <Icon name="trash" size={20} color={c.negative} />
    </Pressable>
  );
}

/** Título de seção da janela (caixa alta, discreto). */
function SectionLabel({ children }: { children: string }) {
  const c = usePalette();
  return <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.4 }}>{children}</Text>;
}

/** Itens em tabela: caixa com borda, linhas separadas, nome à esquerda e gramas em negrito à direita. */
function ItemsTable({ items }: { items: FavoriteMealItem[] }) {
  const c = usePalette();
  return (
    <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 10, overflow: "hidden" }}>
      {items.map((i, n) => (
        <View key={`${i.refId}-${n}`} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 9, borderTopWidth: n === 0 ? 0 : 1, borderTopColor: c.border }}>
          <Text style={{ flex: 1, color: c.text, fontSize: 14 }} numberOfLines={1}>
            {i.name}
          </Text>
          <Text style={{ color: c.text, fontSize: 14, fontWeight: "700" }}>{fmt(i.grams)} g</Text>
        </View>
      ))}
    </View>
  );
}

/** Calorias e macros (empilhados) com o gráfico circular à direita, como nas telas de alimento e receita. */
function FavoritePanel({ items }: { items: FavoriteMealItem[] }) {
  const c = usePalette();
  const showMacros = useShowItemMacros();
  const t = favoriteMealTotals({ items });
  if (!showMacros || !t.macros) {
    return (
      <View style={{ backgroundColor: c.surfaceAlt, borderRadius: 12, padding: 12, flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: c.text, fontWeight: "700" }}>Total</Text>
        <Text style={{ color: c.text, fontWeight: "700" }}>{fmt(t.kcal, 0)} kcal</Text>
      </View>
    );
  }
  return (
    <MacroPanel
      rows={[
        { key: "kcal", label: "Calorias", unit: "kcal", value: fmt(t.kcal, 0) },
        { key: "carbsTotal", label: "Carboidratos", unit: "g", value: fmt(t.carbs) },
        { key: "fat", label: "Gorduras", unit: "g", value: fmt(t.fat) },
        { key: "protein", label: "Proteínas", unit: "g", value: fmt(t.protein) },
      ]}
      ring={{ kcal: t.kcal, carbs: t.carbs, fat: t.fat, protein: t.protein }}
    />
  );
}

/** Refeições aplicáveis: marque as refeições em que a favorita faz sentido (nenhuma marcada = qualquer refeição). */
function ApplicableMeals({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  const c = usePalette();
  const { user } = useAuth();
  const slots = [...(user?.settings.mealSlots ?? [])].sort((a, b) => a.order - b.order);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.4 }}>REFEIÇÕES APLICÁVEIS</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {slots.map((m) => (
          <Chip key={m.id} label={m.name} compact selected={ids.includes(m.id)} onPress={() => onChange(ids.includes(m.id) ? ids.filter((x) => x !== m.id) : [...ids, m.id])} />
        ))}
      </View>
      <Text style={{ color: c.textMuted, fontSize: 12 }}>Sem nenhuma marcada, serve para qualquer refeição.</Text>
    </View>
  );
}

/** Filtro por refeição no topo das listas de favoritas: "Todas" e uma etiqueta para cada refeição. Quebra em linhas (sem rolagem lateral). */
export function MealFilterChips({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { user } = useAuth();
  const slots = [...(user?.settings.mealSlots ?? [])].sort((a, b) => a.order - b.order);
  return (
    <Select
      label="Refeição"
      value={value ?? "all"}
      options={[{ value: "all", label: "Todas as refeições" }, ...slots.map((m) => ({ value: m.id, label: m.name }))]}
      onChange={(v) => onChange(v === "all" ? null : v)}
    />
  );
}

/** Filtro por refeição da aba Refeições Favoritas de Meus itens: abre pelo botão de ícone ao lado da busca (janela ao lado do botão no site). */
export function MealFilterSheet({ visible, anchor, value, onClose, onChange }: { visible: boolean; anchor?: Anchor | null; value: string | null; onClose: () => void; onChange: (id: string | null) => void }) {
  const c = usePalette();
  const { user } = useAuth();
  const slots = [...(user?.settings.mealSlots ?? [])].sort((a, b) => a.order - b.order);
  const options = [{ id: null as string | null, label: "Todas as refeições" }, ...slots.map((m) => ({ id: m.id as string | null, label: m.name }))];
  return (
    <Sheet visible={visible} onClose={onClose} anchor={anchor} title="Refeição">
      {options.map((o) => {
        const on = value === o.id;
        return (
          <Pressable
            key={o.id ?? "all"}
            onPress={() => {
              onChange(o.id);
              onClose();
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, borderTopWidth: 1, borderTopColor: c.border }}
          >
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? c.primary : c.borderStrong, alignItems: "center", justifyContent: "center" }}>
              {on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.primary }} />}
            </View>
            <Text style={{ color: c.text, fontSize: 15 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </Sheet>
  );
}

/** Item novo (escolhido na busca) no formato da favorita, com calorias e macros da quantidade escolhida. */
function itemFromIngredient(ing: { type: "food" | "recipe"; refId: string; name: string; grams: number; per100g: Parameters<typeof scaleNutrients>[0] }): FavoriteMealItem {
  const n = scaleNutrients(ing.per100g, ing.grams);
  const grams = Math.round(ing.grams * 10) / 10;
  return { type: ing.type, refId: ing.refId, name: ing.name, grams, kcal: Math.round(n.kcal), carbs: Math.round(n.carbsTotal * 10) / 10, fat: Math.round(n.fat * 10) / 10, protein: Math.round(n.protein * 10) / 10 };
}

/**
 * "Favoritar" na seleção do Diário: guarda só os itens marcados (alimentos e receitas, com as quantidades)
 * como uma refeição favorita. Mesmo nome de uma favorita que já existe: substitui.
 */
export function SaveFavoriteMealSheet({
  visible,
  entries,
  meals,
  onClose,
  onSaved,
}: {
  visible: boolean;
  entries: DiaryEntry[];
  meals: MealSlot[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const c = usePalette();
  const toast = useToast();
  const fav = useFavoriteMeals();
  const items = useMemo(() => favoriteItemsFromEntries(entries), [entries]);
  const skipped = entries.length - items.length;
  const [name, setName] = useState("");
  const [mealIds, setMealIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  // As favoritas de antes de abrir a folha: o aviso "já existe" olha só para elas. Se olhasse a lista viva,
  // a favorita recém-salva (que entra antes de a folha fechar) apareceria como repetida dela mesma.
  const [before, setBefore] = useState<FavoriteMeal[]>([]);
  useEffect(() => {
    if (!visible) return;
    setBefore(fav.meals);
    saving.current = false;
    const first = entries[0];
    const sameMeal = first && entries.every((e) => e.mealSlotId === first.mealSlotId);
    setName(((sameMeal && meals.find((m) => m.id === first.mealSlotId)?.name) || first?.snapshot.name || "").slice(0, 60));
    // Itens de uma refeição só: ela já vem marcada como a refeição aplicável (dá para mudar).
    setMealIds(sameMeal && first ? [first.mealSlotId] : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const clean = name.trim();
  const replaces = !!findSameName(before, clean);

  const confirm = async () => {
    if (saving.current) return; // um segundo toque não salva de novo
    saving.current = true;
    setBusy(true);
    try {
      await fav.save(clean, items, mealIds);
      toast({ message: `Salva em Refeições Favoritas: ${clean}` });
      onSaved();
    } catch (e) {
      saving.current = false; // deu erro: pode tentar de novo
      toast({ message: errorMessage(e), kind: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Salvar como favorita">
      <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
        <TextInput
          value={name}
          onChangeText={setName}
          maxLength={60}
          placeholder="Nome da refeição favorita"
          placeholderTextColor={c.textMuted}
          accessibilityLabel="Nome da refeição favorita"
          style={{ borderWidth: 1, borderColor: c.border, borderRadius: 10, paddingHorizontal: 12, minHeight: 46, color: c.text, fontSize: 15 }}
        />
        <SectionLabel>{`ITENS INCLUSOS (${items.length})`}</SectionLabel>
        <ItemsTable items={items} />
        <SectionLabel>VALORES TOTAIS</SectionLabel>
        <FavoritePanel items={items} />
        <ApplicableMeals ids={mealIds} onChange={setMealIds} />
        {skipped > 0 && (
          <Text style={{ color: c.textMuted, fontSize: 12 }}>
            {skipped} {skipped === 1 ? "lançamento de adição rápida" : "lançamentos de adição rápida"} não {skipped === 1 ? "entra" : "entram"}: não {skipped === 1 ? "tem" : "têm"} alimento de origem.
          </Text>
        )}
        {replaces && <Text style={{ color: c.warning, fontSize: 12 }}>Já existe uma favorita com esse nome: salvar substitui os itens dela.</Text>}
        <Button label={replaces ? "Substituir" : "Salvar"} onPress={() => void confirm()} busy={busy} disabled={!clean || items.length === 0} />
        <Button label="Cancelar" kind="link" onPress={onClose} />
      </ScrollView>
    </Sheet>
  );
}

/**
 * Lançar uma refeição favorita: cada item já na quantidade salva, com a quantidade digitável (vale só para este
 * lançamento) e a lixeira para não lançar um item. Os itens entram soltos no Diário, sem vínculo com a favorita.
 * Item que foi excluído depois de salvar é pulado, com aviso. Com `choose`, a folha traz o par Refeição/Dia
 * (usado em Meus itens, onde não há uma refeição já escolhida).
 */
export function LaunchFavoriteMealSheet({
  meal,
  date,
  mealSlotId,
  mealName,
  choose,
  onClose,
  onDone,
}: {
  meal: FavoriteMeal | null;
  date: string;
  mealSlotId: string;
  mealName: string;
  choose?: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const c = usePalette();
  const toast = useToast();
  const { user } = useAuth();
  const { add } = useDiary();
  const [texts, setTexts] = useState<string[]>([]);
  const [off, setOff] = useState<boolean[]>([]);
  const [busy, setBusy] = useState(false);
  const [pickDate, setPickDate] = useState(date);
  const [pickMeal, setPickMeal] = useState(mealSlotId);
  const slots = user?.settings.mealSlots ?? [];
  useEffect(() => {
    setTexts(meal ? meal.items.map((i) => qtyText(qtyOf(i))) : []);
    setOff(meal ? meal.items.map(() => false) : []);
    if (meal && choose) {
      setPickDate(todayISO());
      // Hoje, na primeira refeição aplicável; sem refeições marcadas, a refeição do horário.
      const ordered = [...slots].sort((a, b) => a.order - b.order);
      const fit = ordered.find((m) => meal.mealIds?.includes(m.id));
      setPickMeal(fit?.id ?? mealForNow(ordered) ?? ordered[0]?.id ?? "");
    } else {
      setPickDate(date);
      setPickMeal(mealSlotId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meal?.id]);
  const useDate = choose ? pickDate : date;
  const useSlot = choose ? pickMeal : mealSlotId;
  const useName = choose ? (slots.find((m) => m.id === pickMeal)?.name ?? mealName) : mealName;

  const rows = meal ? meal.items.map((item, n) => ({ item, on: !off[n], now: scaledItem(item, texts[n] != null ? qtyFromText(texts[n]!) : qtyOf(item)) })) : [];
  const active = rows.filter((r) => r.on && r.now.grams > 0);
  const count = active.length;

  const launch = async () => {
    if (!meal) return;
    setBusy(true);
    let done = 0;
    const missing: string[] = [];
    const failed: string[] = [];
    // Um de cada vez, para os itens ficarem na ordem da favorita.
    for (const { now } of active) {
      try {
        await add({
          date: useDate,
          mealSlotId: useSlot,
          type: now.type,
          refId: now.refId,
          grams: now.grams,
          ...(now.serving ? { serving: now.serving } : {}),
          ...(now.ingredients ? { ingredients: now.ingredients } : {}),
        });
        done++;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) missing.push(now.name);
        else failed.push(errorMessage(e));
      }
    }
    setBusy(false);
    const where = `${useName}${useDate !== todayISO() ? ` de ${dayName(useDate)}` : ""}`;
    const parts = [done ? `${done} ${done === 1 ? "item lançado" : "itens lançados"} em ${where}` : "Nada foi lançado"];
    if (missing.length) parts.push(`${missing.join(", ")} não ${missing.length === 1 ? "foi lançado" : "foram lançados"} porque ${missing.length === 1 ? "foi excluído" : "foram excluídos"}`);
    if (failed.length) parts.push(failed[0]!);
    toast({ message: parts.join(". "), duration: missing.length || failed.length ? 10000 : 5000 });
    if (done) onDone();
    else if (!missing.length && !failed.length) onClose();
  };

  return (
    <Sheet visible={!!meal} onClose={onClose} title={meal?.name ?? ""}>
      <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
        {choose ? (
          <PlaceSelector date={pickDate} meal={pickMeal} onChangeDate={setPickDate} onChangeMeal={setPickMeal} />
        ) : (
          <Text style={{ color: c.textMuted, fontSize: 13 }}>
            Lançar em {mealName}
            {date !== todayISO() ? ` · ${dayName(date)}` : ""}.
          </Text>
        )}
        <Text style={{ color: c.textMuted, fontSize: 12 }}>Mude as quantidades se precisar: vale só para este lançamento.</Text>
        {rows.map(({ item, now, on }, n) => (
          <View key={`${item.refId}-${n}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6, opacity: on && now.grams > 0 ? 1 : 0.45 }}>
            <IncludeBox name={item.name} on={on} onToggle={() => setOff((cur) => cur.map((x, i) => (i === n ? !x : x)))} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 14 }} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>{fmt(now.kcal, 0)} kcal</Text>
            </View>
            <QtyField item={item} text={texts[n] ?? qtyText(qtyOf(item))} onChangeText={(t) => setTexts((cur) => cur.map((x, i) => (i === n ? t : x)))} />
          </View>
        ))}
        <FavoritePanel items={active.map((r) => r.now)} />
        <Button label="Lançar tudo" onPress={() => void launch()} busy={busy} disabled={count === 0} />
        <Button label="Cancelar" kind="link" onPress={onClose} />
      </ScrollView>
    </Sheet>
  );
}

/** Quantas favoritas a faixa mostra; o resto fica em "Ver todas" (a busca, na aba Refeições Favoritas). */
const STRIP_MAX = 3;

/**
 * Favoritas na refeição vazia do Diário: um toque abre o lançamento. No máximo 3 sugestões (as aplicáveis a essa
 * refeição primeiro; as marcadas só para outras refeições não entram). Os cards quebram em linhas (sem rolagem
 * lateral: ela brigava com o deslizar entre os dias, que também é lateral). Cada card: nome, calorias e macros.
 */
export function FavoriteMealStrip({ mealSlotId, onPick, onMore }: { mealSlotId: string; onPick: (m: FavoriteMeal) => void; onMore: () => void }) {
  const c = usePalette();
  const line = useFavoriteMealLine();
  const { meals } = useFavoriteMeals();
  const fits = sortForMeal(meals.filter((m) => appliesTo(m, mealSlotId)), mealSlotId);
  if (fits.length === 0) return null;
  const shown = fits.slice(0, STRIP_MAX);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textMuted, fontSize: 11, fontWeight: "700", letterSpacing: 0.4 }}>REFEIÇÕES FAVORITAS</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {shown.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => onPick(m)}
            accessibilityRole="button"
            accessibilityLabel={`Lançar ${m.name}, ${line(m)}`}
            style={({ pressed }) => ({ backgroundColor: c.surfaceAlt, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, opacity: pressed ? 0.6 : 1, maxWidth: "100%" })}
          >
            <Text style={{ color: c.text, fontSize: 13, fontWeight: "600" }} numberOfLines={1}>
              {m.name}
            </Text>
            <Text style={{ color: c.textMuted, fontSize: 11 }}>{line(m)}</Text>
          </Pressable>
        ))}
        {fits.length > STRIP_MAX && (
          <Pressable
            onPress={onMore}
            accessibilityRole="button"
            accessibilityLabel={`Ver todas as ${fits.length} refeições favoritas`}
            style={({ pressed }) => ({ borderWidth: 1, borderColor: c.border, borderRadius: 10, paddingHorizontal: 12, justifyContent: "center", minHeight: 44, opacity: pressed ? 0.6 : 1 })}
          >
            <Text style={{ color: c.primary, fontSize: 13, fontWeight: "600" }}>Ver todas ({fits.length})</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/**
 * Abrir uma favorita (em Meus itens): nome, refeições aplicáveis e cada item com a quantidade digitável e a lixeira,
 * "+ Adicionar item" (busca) e o painel de calorias e macros. Salvar grava; Excluir favorita tem Desfazer.
 */
export function ManageFavoriteMealSheet({ meal, onClose }: { meal: FavoriteMeal | null; onClose: () => void }) {
  const c = usePalette();
  const toast = useToast();
  const fav = useFavoriteMeals();
  const [name, setName] = useState("");
  const [rows, setRows] = useState<{ item: FavoriteMealItem; text: string }[]>([]);
  const [mealIds, setMealIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setName(meal?.name ?? "");
    setRows((meal?.items ?? []).map((item) => ({ item, text: qtyText(qtyOf(item)) })));
    setMealIds(meal?.mealIds ?? []);
  }, [meal]);
  const clean = name.trim();
  const clash = !!meal && !!findSameName(fav.meals, clean, meal.id);
  const scaled = rows.map((r) => scaledItem(r.item, qtyFromText(r.text)));
  const invalid = rows.some((r) => !(qtyFromText(r.text) > 0));

  const addItem = () => {
    onIngredientPicked((ing) => setRows((cur) => (cur.length >= 50 ? cur : [...cur, { item: itemFromIngredient(ing), text: qtyText(Math.round(ing.grams * 10) / 10) }])));
    router.push({ pathname: "/pick-ingredient", params: { title: "Adicionar item" } });
  };

  const save = async () => {
    if (!meal) return;
    setBusy(true);
    try {
      await fav.replace({ id: meal.id, name: clean, items: scaled, ...(mealIds.length ? { mealIds } : {}) });
      onClose();
    } catch (e) {
      toast({ message: errorMessage(e), kind: "error" });
    } finally {
      setBusy(false);
    }
  };
  const del = async () => {
    if (!meal) return;
    const index = fav.meals.findIndex((m) => m.id === meal.id);
    setBusy(true);
    try {
      await fav.remove(meal.id);
      onClose();
      toast({
        message: `${meal.name} excluída. Os lançamentos já feitos não mudam.`,
        duration: 10000,
        action: { label: "Desfazer", onPress: () => void fav.restore(meal, index).catch((e: unknown) => toast({ message: errorMessage(e), kind: "error" })) },
      });
    } catch (e) {
      toast({ message: errorMessage(e), kind: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={!!meal} onClose={onClose} title="Refeição favorita">
      <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
        <TextInput
          value={name}
          onChangeText={setName}
          maxLength={60}
          placeholder="Nome"
          placeholderTextColor={c.textMuted}
          accessibilityLabel="Nome da refeição favorita"
          style={{ borderWidth: 1, borderColor: c.border, borderRadius: 10, paddingHorizontal: 12, minHeight: 46, color: c.text, fontSize: 15 }}
        />
        <ApplicableMeals ids={mealIds} onChange={setMealIds} />
        {rows.map((r, n) => (
          <View key={`${r.item.refId}-${n}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 14 }} numberOfLines={1}>
                {r.item.name}
              </Text>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>{fmt(scaled[n]!.kcal, 0)} kcal</Text>
            </View>
            <QtyField item={r.item} text={r.text} onChangeText={(t) => setRows((cur) => cur.map((x, i) => (i === n ? { ...x, text: t } : x)))} />
            <TrashButton name={r.item.name} onPress={() => setRows((cur) => cur.filter((_, i) => i !== n))} disabled={rows.length <= 1} />
          </View>
        ))}
        <Pressable onPress={addItem} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={{ color: c.primary, fontWeight: "600" }}>+ Adicionar item</Text>
        </Pressable>
        <FavoritePanel items={scaled} />
        {clash && <Text style={{ color: c.warning, fontSize: 12 }}>Já existe outra favorita com esse nome.</Text>}
        {invalid && <Text style={{ color: c.warning, fontSize: 12 }}>Informe a quantidade de todos os itens, ou tire o item com a lixeira.</Text>}
        <Button label="Salvar" onPress={() => void save()} busy={busy} disabled={!clean || clash || rows.length === 0 || invalid} />
        <Button label="Excluir favorita" kind="danger" onPress={() => void del()} busy={busy} />
        <Button label="Cancelar" kind="link" onPress={onClose} />
      </ScrollView>
    </Sheet>
  );
}
