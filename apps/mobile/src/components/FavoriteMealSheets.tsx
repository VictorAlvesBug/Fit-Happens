import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import type { DiaryEntry, FavoriteMeal, FavoriteMealItem, MealSlot } from "@fit-happens/shared";
import { TextInput } from "@/components/TextInput";
import { ApiError } from "@/api";
import { useDiary } from "@/diary";
import { errorMessage } from "@/diaryActions";
import { favoriteItemsFromEntries, favoriteMealKcal, findSameName, scaledItem, useFavoriteMeals } from "@/favoriteMeals";
import { dayName, fmt, quantityLabel, todayISO } from "@/format";
import { usePalette } from "@/theme";
import { Button, Sheet, useToast } from "@/ui";

/** "2 itens · 300 kcal". */
export const favoriteMealSummary = (m: Pick<FavoriteMeal, "items">) => `${m.items.length} ${m.items.length === 1 ? "item" : "itens"} · ${fmt(favoriteMealKcal(m), 0)} kcal`;

const itemLabel = (i: FavoriteMealItem) => quantityLabel({ grams: i.grams, ...(i.serving ? { serving: i.serving } : {}) });

/** Passo do ajuste: 1 porção (0,5 se a porção salva é fracionada) ou 10 g. */
const stepOf = (i: FavoriteMealItem) => (i.serving ? (Number.isInteger(i.serving.quantity) ? 1 : 0.5) : 10);
const qtyOf = (i: FavoriteMealItem) => (i.serving ? i.serving.quantity : i.grams);
const roundQty = (n: number) => Math.round(n * 100) / 100;

function Stepper({ item, qty, onChange }: { item: FavoriteMealItem; qty: number; onChange: (q: number) => void }) {
  const c = usePalette();
  const step = stepOf(item);
  const btn = {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Pressable onPress={() => onChange(Math.max(0, roundQty(qty - step)))} style={btn} accessibilityRole="button" accessibilityLabel={`Diminuir ${item.name}`}>
        <Text style={{ color: c.text, fontSize: 18 }}>−</Text>
      </Pressable>
      <Text style={{ minWidth: 46, textAlign: "center", color: c.text, fontSize: 14 }}>{fmt(qty, 2)}</Text>
      <Pressable onPress={() => onChange(roundQty(qty + step))} style={btn} accessibilityRole="button" accessibilityLabel={`Aumentar ${item.name}`}>
        <Text style={{ color: c.text, fontSize: 18 }}>+</Text>
      </Pressable>
    </View>
  );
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  const clean = name.trim();
  const replaces = !!findSameName(before, clean);
  const first = entries[0];
  const sameMeal = first && entries.every((e) => e.mealSlotId === first.mealSlotId && e.date === first.date);
  const where = sameMeal ? ` · do ${meals.find((m) => m.id === first.mealSlotId)?.name ?? "dia"} de ${dayName(first.date)}` : "";
  const total = items.reduce((t, i) => t + i.kcal, 0);

  const confirm = async () => {
    if (saving.current) return; // um segundo toque não salva de novo
    saving.current = true;
    setBusy(true);
    try {
      await fav.save(clean, items);
      toast({ message: `Salva em Refeições Favoritas: ${clean}` });
      onSaved();
    } catch (e) {
      saving.current = false; // deu erro: pode tentar de novo
      toast({ message: errorMessage(e) });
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
        <Text style={{ color: c.textMuted, fontSize: 13 }}>
          {items.length} {items.length === 1 ? "item" : "itens"} · {fmt(total, 0)} kcal{where}
        </Text>
        <View style={{ backgroundColor: c.surfaceAlt, borderRadius: 12, padding: 10, gap: 6 }}>
          {items.map((i, n) => (
            <View key={`${i.refId}-${n}`} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={{ flex: 1, color: c.text, fontSize: 13 }} numberOfLines={1}>
                {i.name}
                <Text style={{ color: c.textMuted }}> · {itemLabel(i)}</Text>
              </Text>
            </View>
          ))}
        </View>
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
 * Lançar uma refeição favorita: cada item já na quantidade salva, com ajuste antes de confirmar
 * (vale só para este lançamento). Os itens entram soltos no Diário, sem vínculo com a favorita.
 * Item que foi excluído depois de salvar é pulado, com aviso.
 */
export function LaunchFavoriteMealSheet({
  meal,
  date,
  mealSlotId,
  mealName,
  onClose,
  onDone,
}: {
  meal: FavoriteMeal | null;
  date: string;
  mealSlotId: string;
  mealName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const c = usePalette();
  const toast = useToast();
  const { add } = useDiary();
  const [qty, setQty] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setQty(meal ? meal.items.map(qtyOf) : []);
  }, [meal]);

  const rows = meal ? meal.items.map((item, n) => ({ item, now: scaledItem(item, qty[n] ?? qtyOf(item)) })) : [];
  const total = rows.reduce((t, r) => t + r.now.kcal, 0);
  const count = rows.filter((r) => r.now.grams > 0).length;

  const launch = async () => {
    if (!meal) return;
    setBusy(true);
    let done = 0;
    const missing: string[] = [];
    const failed: string[] = [];
    // Um de cada vez, para os itens ficarem na ordem da favorita.
    for (const { now } of rows) {
      if (now.grams <= 0) continue;
      try {
        await add({
          date,
          mealSlotId,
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
    const where = `${mealName}${date !== todayISO() ? ` de ${dayName(date)}` : ""}`;
    const parts = [done ? `${done} ${done === 1 ? "item lançado" : "itens lançados"} em ${where}` : "Nada foi lançado"];
    if (missing.length) parts.push(`${missing.join(", ")} não ${missing.length === 1 ? "foi lançado" : "foram lançados"} porque ${missing.length === 1 ? "foi excluído" : "foram excluídos"}`);
    if (failed.length) parts.push(failed[0]!);
    toast({ message: parts.join(". "), duration: missing.length || failed.length ? 10000 : 5000 });
    if (done) onDone();
    else if (!missing.length && !failed.length) onClose();
  };

  return (
    <Sheet visible={!!meal} onClose={onClose} title={meal?.name ?? ""}>
      <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: c.textMuted, fontSize: 13 }}>
          Lançar em {mealName}
          {date !== todayISO() ? ` · ${dayName(date)}` : ""}. Mude as quantidades se precisar: vale só para este lançamento.
        </Text>
        {rows.map(({ item, now }, n) => (
          <View key={`${item.refId}-${n}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6, opacity: now.grams > 0 ? 1 : 0.45 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 14 }} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={{ color: c.textMuted, fontSize: 12 }}>
                {item.serving ? `${item.serving.name} · ` : "g · "}
                {itemLabel(now)} · {fmt(now.kcal, 0)} kcal
              </Text>
            </View>
            <Stepper item={item} qty={qty[n] ?? qtyOf(item)} onChange={(v) => setQty((cur) => cur.map((x, i) => (i === n ? v : x)))} />
          </View>
        ))}
        <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 }}>
          <Text style={{ color: c.text, fontWeight: "700" }}>Total</Text>
          <Text style={{ color: c.text, fontWeight: "700" }}>{fmt(total, 0)} kcal</Text>
        </View>
        <Button label="Lançar tudo" onPress={() => void launch()} busy={busy} disabled={count === 0} />
        <Button label="Cancelar" kind="link" onPress={onClose} />
      </ScrollView>
    </Sheet>
  );
}

/** Quantas favoritas a faixa mostra; o resto fica em "Ver todas" (a busca, na aba Refeições Favoritas). */
const STRIP_MAX = 3;

/**
 * Favoritas na refeição vazia do Diário: um toque abre o lançamento. Os cards quebram em linhas (sem rolagem
 * lateral: ela brigava com o deslizar entre os dias, que também é lateral).
 */
export function FavoriteMealStrip({ onPick, onMore }: { onPick: (m: FavoriteMeal) => void; onMore: () => void }) {
  const c = usePalette();
  const { meals } = useFavoriteMeals();
  if (meals.length === 0) return null;
  const shown = meals.slice(0, STRIP_MAX);
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.textMuted, fontSize: 11, fontWeight: "700", letterSpacing: 0.4 }}>REFEIÇÕES FAVORITAS</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {shown.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => onPick(m)}
            accessibilityRole="button"
            accessibilityLabel={`Lançar ${m.name}, ${favoriteMealSummary(m)}`}
            style={({ pressed }) => ({ backgroundColor: c.surfaceAlt, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, opacity: pressed ? 0.6 : 1, maxWidth: "100%" })}
          >
            <Text style={{ color: c.text, fontSize: 13, fontWeight: "600" }} numberOfLines={1}>
              {m.name}
            </Text>
            <Text style={{ color: c.textMuted, fontSize: 11 }}>{favoriteMealSummary(m)}</Text>
          </Pressable>
        ))}
        {meals.length > STRIP_MAX && (
          <Pressable
            onPress={onMore}
            accessibilityRole="button"
            accessibilityLabel={`Ver todas as ${meals.length} refeições favoritas`}
            style={({ pressed }) => ({ borderWidth: 1, borderColor: c.border, borderRadius: 10, paddingHorizontal: 12, justifyContent: "center", minHeight: 44, opacity: pressed ? 0.6 : 1 })}
          >
            <Text style={{ color: c.primary, fontSize: 13, fontWeight: "600" }}>Ver todas ({meals.length})</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** Editar uma favorita (em Meus itens): nome, quantidades, tirar itens ou excluir. */
export function ManageFavoriteMealSheet({ meal, onClose }: { meal: FavoriteMeal | null; onClose: () => void }) {
  const c = usePalette();
  const toast = useToast();
  const fav = useFavoriteMeals();
  const [name, setName] = useState("");
  const [items, setItems] = useState<FavoriteMealItem[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setName(meal?.name ?? "");
    setItems(meal?.items ?? []);
  }, [meal]);
  const clean = name.trim();
  const clash = !!meal && !!findSameName(fav.meals, clean, meal.id);

  const save = async () => {
    if (!meal) return;
    setBusy(true);
    try {
      await fav.replace({ id: meal.id, name: clean, items });
      onClose();
    } catch (e) {
      toast({ message: errorMessage(e) });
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
        action: { label: "Desfazer", onPress: () => void fav.restore(meal, index).catch((e: unknown) => toast({ message: errorMessage(e) })) },
      });
    } catch (e) {
      toast({ message: errorMessage(e) });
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
        {items.map((item, n) => {
          const now = item;
          return (
            <View key={`${item.refId}-${n}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 14 }} numberOfLines={1}>
                  {now.name}
                </Text>
                <Text style={{ color: c.textMuted, fontSize: 12 }}>
                  {itemLabel(now)} · {fmt(now.kcal, 0)} kcal
                </Text>
              </View>
              <Stepper
                item={item}
                qty={qtyOf(now)}
                onChange={(v) => setItems((cur) => cur.map((x, i) => (i === n ? scaledItem(x, Math.max(v, stepOf(x))) : x)))}
              />
              <Pressable
                onPress={() => setItems((cur) => cur.filter((_, i) => i !== n))}
                disabled={items.length <= 1}
                accessibilityRole="button"
                accessibilityLabel={`Tirar ${now.name}`}
                hitSlop={6}
                style={{ opacity: items.length <= 1 ? 0.3 : 1 }}
              >
                <Text style={{ color: c.negative, fontSize: 20 }}>×</Text>
              </Pressable>
            </View>
          );
        })}
        {clash && <Text style={{ color: c.warning, fontSize: 12 }}>Já existe outra favorita com esse nome.</Text>}
        <Button label="Salvar" onPress={() => void save()} busy={busy} disabled={!clean || clash || items.length === 0} />
        <Button label="Excluir favorita" kind="danger" onPress={() => void del()} busy={busy} />
        <Button label="Cancelar" kind="link" onPress={onClose} />
      </ScrollView>
    </Sheet>
  );
}
