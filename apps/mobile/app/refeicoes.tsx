import { useEffect, useMemo, useRef, useState } from "react";
import { useDiscardGuard } from "@/useDiscardGuard";
import { Pressable, ScrollView, Text, View, type AccessibilityActionEvent } from "react-native";
import { TextInput } from "@/components/TextInput";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  adjustLastMeal,
  distributeMealGoals,
  hasMealGoals,
  roundGoals,
  scaleGoals,
  sumMealGoals,
  type MacroGoals,
  type MealSlot,
  type User,
} from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { GoalEditor, goalsLine, ToggleRow } from "@/components/GoalEditor";
import { errorMessage } from "@/diaryActions";
import { fmt, todayISO } from "@/format";
import { leaveScreen, mealSlotsFor } from "@/goals";
import { usePalette, type Palette } from "@/theme";
import { Button, Card, Icon, Radio, Sheet, KeyboardSpacer, useToast } from "@/ui";
import { useHoldReorder } from "@/useHoldReorder";

/**
 * Refeições: renomear, reordenar, adicionar e remover; com metas por refeição,
 * cada uma tem kcal e divisão C/G/P, e a soma deve fechar com a meta do dia.
 *
 * Remover uma refeição com lançamentos não apaga nada: os lançamentos dela (de
 * todos os dias) vão para outra refeição, escolhida na confirmação.
 */

const ZERO: MacroGoals = { kcal: 0, carbs: 0, fat: 0, protein: 0 };

export default function RefeicoesScreen() {
  const c = usePalette();
  const { user, setUser, call } = useAuth();
  const settings = user!.settings;
  const toast = useToast();
  const daily = settings.goals.daily;
  const weekdayMode = Object.keys(settings.goals.byWeekday ?? {}).length > 0;
  const initial = useMemo(() => [...settings.mealSlots].sort((a, b) => a.order - b.order), [settings.mealSlots]);

  const [slots, setSlots] = useState<MealSlot[]>(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  /** Refeição removida → para onde vão os lançamentos dela. */
  const [moves, setMoves] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<MealSlot | null>(null);
  const [busy, setBusy] = useState(false);
  const mealOn = hasMealGoals(slots);
  // Avisa antes de sair com mudanças nas refeições ainda não salvas.
  const snapshot = JSON.stringify({ slots, moves });
  const base = useRef<string | null>(null);
  if (base.current === null) base.current = snapshot;
  const allowLeaving = useDiscardGuard(snapshot !== base.current);

  useEffect(() => {
    call<{ counts: Record<string, number> }>("/api/me/meals")
      .then((r) => setCounts(r.counts))
      .catch(() => {});
  }, [call]);

  const patchSlot = (id: string, patch: Partial<MealSlot>) => setSlots((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const moveTo = (from: number, to: number) =>
    setSlots((list) => {
      if (to < 0 || to >= list.length || from === to) return list;
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item!);
      return next;
    });

  const rootRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const reorder = useHoldReorder({
    count: slots.length,
    rootRef,
    getScrollY: () => scrollY.current,
    scrollBy: (dy) => {
      scrollY.current = Math.max(0, scrollY.current + dy);
      scrollRef.current?.scrollTo({ y: scrollY.current, animated: false });
    },
    // `to` vem como posição entre os demais itens (sem o arrastado).
    onMove: moveTo,
  });
  const onHandleAction = (index: number) => (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === "moveUp") moveTo(index, index - 1);
    else if (e.nativeEvent.actionName === "moveDown") moveTo(index, index + 1);
  };

  const add = () => {
    const id = `m${Date.now().toString(36)}`;
    setSlots((list) => [...list, { id, name: "Nova refeição", order: list.length, ...(mealOn ? { goals: { ...ZERO } } : {}) }]);
    setOpen(id);
  };

  const remove = (slot: MealSlot, target?: string) => {
    setSlots((list) => list.filter((s) => s.id !== slot.id));
    if (target) setMoves((m) => ({ ...m, [slot.id]: target }));
    setOpen(null);
    setConfirm(null);
  };

  const askRemove = (slot: MealSlot) => {
    // Lançamentos já salvos nesta refeição, mais os de refeições removidas que viriam para ela.
    const pending = (counts[slot.id] ?? 0) + Object.entries(moves).filter(([, to]) => to === slot.id).reduce((n, [from]) => n + (counts[from] ?? 0), 0);
    if (pending > 0) setConfirm(slot);
    else remove(slot);
  };

  /** Segue a cadeia de destinos (A → B, depois B removida → C) até uma refeição que ficou. */
  const resolveMoves = (kept: MealSlot[]) => {
    const ids = new Set(kept.map((s) => s.id));
    const out: Record<string, string> = {};
    for (const from of Object.keys(moves)) {
      let to = moves[from]!;
      for (let i = 0; i < 20 && !ids.has(to) && moves[to]; i++) to = moves[to]!;
      if (ids.has(to)) out[from] = to;
    }
    return out;
  };

  const save = async () => {
    const final = slots.map((s, i) => ({ ...s, name: s.name.trim(), order: i, ...(s.goals ? { goals: roundGoals({ ...ZERO, ...s.goals }) } : {}) }));
    if (final.some((s) => !s.name)) {
      toast({ message: "Dê um nome para cada refeição." });
      return;
    }
    const before = settings.mealSlots;
    setBusy(true);
    try {
      const res = await call<{ user: User; moved: number }>("/api/me/meals", {
        method: "PUT",
        body: { mealSlots: final, moveEntries: resolveMoves(final), goalsFrom: todayISO() },
      });
      setUser(res.user);
      allowLeaving();
      leaveScreen();
      toast({
        message: res.moved ? `Refeições salvas. ${res.moved === 1 ? "1 lançamento movido" : `${res.moved} lançamentos movidos`}.` : "Refeições salvas",
        duration: 10000,
        // Desfazer só quando nenhum lançamento mudou de refeição.
        action: res.moved
          ? undefined
          : {
              label: "Desfazer",
              onPress: () => {
                call<{ user: User }>("/api/me/meals", { method: "PUT", body: { mealSlots: before, goalsFrom: todayISO() } })
                  .then((r) => setUser(r.user))
                  .catch((e) => toast({ message: errorMessage(e), kind: "error" }));
              },
            },
      });
    } catch (e) {
      toast({ message: errorMessage(e), kind: "error" });
    } finally {
      setBusy(false);
    }
  };

  const sum = sumMealGoals(slots);
  const diff = {
    kcal: Math.round(sum.kcal - daily.kcal),
    carbs: Math.round(sum.carbs - daily.carbs),
    fat: Math.round(sum.fat - daily.fat),
    protein: Math.round(sum.protein - daily.protein),
  };
  const matches = !diff.kcal && !diff.carbs && !diff.fat && !diff.protein;
  const signed = (n: number) => (n > 0 ? `+${fmt(n, 0)}` : fmt(n, 0));

  return (
    <SafeAreaView ref={rootRef} edges={["bottom"]} style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        ref={scrollRef}
        onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        scrollEnabled={!reorder.drag}
        contentContainerStyle={{ padding: 12, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 6 }}>
            <ToggleRow
              value={mealOn}
              disabled={weekdayMode}
              label="Metas por refeição"
              onChange={(on) => setSlots((list) => mealSlotsFor(on, daily, list))}
            />
          <Text style={{ fontSize: 12, lineHeight: 18, color: c.textMuted }}>
            {weekdayMode
              ? "Sua meta muda por dia da semana. Metas por refeição usam a mesma meta todo dia: escolha “Igual todo dia” em Metas para ligar."
              : "Ligado: todas as refeições têm meta e a soma fecha a meta do dia. Desligado: nenhuma tem."}
          </Text>
        </Card>

        {mealOn && (
          <View style={{ gap: 6, paddingHorizontal: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 13, color: c.textMuted }}>Soma das refeições</Text>
              <Text style={{ fontSize: 13, fontWeight: "600", color: matches ? c.positive : c.warning }}>
                {fmt(sum.kcal, 0)} de {fmt(daily.kcal, 0)} kcal
              </Text>
            </View>
            {!matches && (
              <>
                <Text style={{ fontSize: 12, color: c.warning }}>
                  Diferença: {signed(diff.kcal)} kcal · C {signed(diff.carbs)} g · G {signed(diff.fat)} g · P {signed(diff.protein)} g
                </Text>
                <View style={{ flexDirection: "row", gap: 16 }}>
                  <LinkButton label="Ajustar a última refeição" onPress={() => setSlots((l) => adjustLastMeal(daily, l))} c={c} />
                  <LinkButton label="Distribuir automaticamente" onPress={() => setSlots((l) => distributeMealGoals(daily, l))} c={c} />
                </View>
              </>
            )}
          </View>
        )}

        <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 4 }}>
          {slots.map((slot, i) => {
            const expanded = open === slot.id;
            const last = i === slots.length - 1;
            return (
              <View key={slot.id} ref={reorder.rowRef(i)} collapsable={false} style={reorder.drag?.from === i ? { display: "none" } : undefined}>
              {reorder.drag?.gapBefore === i && <Gap h={reorder.drag.h} />}
              <View style={{ borderBottomWidth: last ? 0 : 1, borderBottomColor: c.surfaceAlt, paddingVertical: expanded ? 10 : 0, gap: 10 }}>
                <Pressable
                  onPress={() => setOpen(expanded ? null : slot.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52 }}
                >
                  {slots.length > 1 && (
                    <View
                      {...reorder.handleProps(i)}
                      accessible
                      accessibilityLabel={`Reordenar ${slot.name || "refeição"}`}
                      accessibilityHint="Segure e arraste, ou use as ações para mover para cima ou para baixo"
                      accessibilityActions={[
                        ...(i > 0 ? [{ name: "moveUp", label: "Mover para cima" }] : []),
                        ...(!last ? [{ name: "moveDown", label: "Mover para baixo" }] : []),
                      ]}
                      onAccessibilityAction={onHandleAction(i)}
                      hitSlop={8}
                      style={{ width: 28, height: 40, alignItems: "center", justifyContent: "center", marginLeft: -6 }}
                    >
                      <Icon name="menu" size={18} color={c.textSubtle} />
                    </View>
                  )}
                  <Text style={{ flex: 1, fontSize: 15, color: c.text, fontWeight: expanded ? "600" : "400" }}>{slot.name || "Sem nome"}</Text>
                  {mealOn && !expanded && slot.goals && <Text style={{ fontSize: 12, color: c.textMuted }}>{goalsLine(slot.goals)}</Text>}
                  <Text style={{ color: c.textMuted }}>{expanded ? "▴" : "▾"}</Text>
                </Pressable>
                {expanded && (
                  <View style={{ gap: 12, paddingBottom: 4 }}>
                    <View style={{ gap: 4 }}>
                      <Text style={{ fontSize: 11, color: c.textMuted }}>Nome</Text>
                      <TextInput
                        value={slot.name}
                        onChangeText={(t) => patchSlot(slot.id, { name: t })}
                        maxLength={60}
                        selectTextOnFocus
                        accessibilityLabel="Nome da refeição"
                        style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 10, minHeight: 44, fontSize: 14, color: c.text }}
                      />
                    </View>
                    {mealOn && slot.goals && (
                      <>
                        <GoalEditor
                          compact
                          value={{ ...ZERO, ...slot.goals }}
                          onChange={(g) => patchSlot(slot.id, { goals: g })}
                          kcalLabel={`Calorias de ${slot.name}`}
                        />
                        <LinkButton
                          label="Usar a mesma divisão do dia"
                          onPress={() => patchSlot(slot.id, { goals: scaleGoals(daily, slot.goals?.kcal ?? 0) })}
                          c={c}
                        />
                      </>
                    )}
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                      <SmallButton label="Remover refeição" onPress={() => askRemove(slot)} disabled={slots.length === 1} danger c={c} />
                    </View>
                    {slots.length === 1 && <Text style={{ fontSize: 12, color: c.textMuted }}>O diário precisa de pelo menos uma refeição.</Text>}
                  </View>
                )}
              </View>
              </View>
            );
          })}
          {reorder.drag?.gapBefore === slots.length && <Gap h={reorder.drag.h} />}
        </View>

        <Pressable
          onPress={add}
          disabled={slots.length >= 12}
          accessibilityRole="button"
          style={{ minHeight: 48, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: c.borderStrong, alignItems: "center", justifyContent: "center", opacity: slots.length >= 12 ? 0.5 : 1 }}
        >
          <Text style={{ fontSize: 14, fontWeight: "600", color: c.primary }}>+ Nova refeição</Text>
        </Pressable>
        <Text style={{ fontSize: 12, lineHeight: 18, color: c.textMuted, paddingHorizontal: 4 }}>
          Toque numa refeição para renomear ou remover. Segure a alça ☰ e arraste para mudar a ordem. Se a soma não fechar com a meta do dia, o app avisa e oferece ajustar a última
          refeição.
        </Text>
        <KeyboardSpacer />
      </ScrollView>
      <View style={{ padding: 12, paddingHorizontal: 16, backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border }}>
        <Button label="Salvar" busy={busy} onPress={() => void save()} />
      </View>

      {reorder.drag && slots[reorder.drag.from] && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: reorder.drag.y - reorder.drag.h / 2,
            left: reorder.drag.x,
            width: reorder.drag.w,
            height: reorder.drag.h,
            justifyContent: "center",
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: c.primary,
            borderRadius: 10,
            elevation: 10,
            shadowColor: "#000",
            shadowOpacity: 0.25,
            shadowRadius: 8,
            paddingHorizontal: 8,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Icon name="menu" size={18} color={c.textSubtle} />
            <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, color: c.text }}>
              {slots[reorder.drag.from]!.name || "Sem nome"}
            </Text>
          </View>
        </View>
      )}

      <RemoveSheet
        slot={confirm}
        count={confirm ? (counts[confirm.id] ?? 0) + Object.entries(moves).filter(([, to]) => to === confirm.id).reduce((n, [from]) => n + (counts[from] ?? 0), 0) : 0}
        others={slots.filter((s) => s.id !== confirm?.id)}
        onClose={() => setConfirm(null)}
        onConfirm={(target) => confirm && remove(confirm, target)}
      />
    </SafeAreaView>
  );
}

function RemoveSheet({
  slot,
  count,
  others,
  onClose,
  onConfirm,
}: {
  slot: MealSlot | null;
  count: number;
  others: MealSlot[];
  onClose: () => void;
  onConfirm: (target: string) => void;
}) {
  const c = usePalette();
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => setTarget(others[0]?.id ?? null), [slot?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!slot) return null;
  return (
    <Sheet visible onClose={onClose} title={`Remover ${slot.name}?`}>
      <Text style={{ fontSize: 14, lineHeight: 20, color: c.textMuted, paddingBottom: 6 }}>
        {slot.name} tem {count === 1 ? "1 lançamento" : `${count} lançamentos`} (somando todos os dias). Eles não serão apagados: vão para a refeição
        escolhida abaixo quando você salvar.
      </Text>
      {others.map((o) => (
        <Radio key={o.id} label={o.name} selected={o.id === target} onPress={() => setTarget(o.id)} />
      ))}
      <Button label="Remover e mover lançamentos" kind="danger" disabled={!target} onPress={() => target && onConfirm(target)} style={{ marginTop: 8 }} />
      <Button label="Cancelar" kind="link" onPress={onClose} />
    </Sheet>
  );
}

function Gap({ h }: { h: number }) {
  const c = usePalette();
  return <View pointerEvents="none" style={{ height: h, borderRadius: 10, backgroundColor: c.border }} />;
}

function LinkButton({ label, onPress, c }: { label: string; onPress: () => void; c: Palette }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={8} style={{ minHeight: 32, justifyContent: "center", alignSelf: "flex-start" }}>
      <Text style={{ color: c.primary, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

function SmallButton({ label, onPress, disabled, danger, c }: { label: string; onPress: () => void; disabled?: boolean; danger?: boolean; c: Palette }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({
        minHeight: 40,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: danger ? c.negativeSoft : c.border,
        justifyContent: "center",
        opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
      })}
    >
      <Text style={{ fontSize: 13, color: danger ? c.negative : c.text }}>{label}</Text>
    </Pressable>
  );
}
