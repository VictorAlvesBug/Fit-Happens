import { SelectionHeader } from "@/components/SelectionHeader";
import { MarkdownText } from "@/components/Markdown";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, FlatList, Platform, PanResponder, Pressable, ScrollView, StyleSheet, Text, Vibration, View, type GestureResponderHandlers } from "react-native";
import { entryIngredient, setRecipeDraft } from "@/items";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import {
  goalsAt,
  goalsForDate,
  sortMealsByOrder,
  remaining,
  sumNutrients,
  type DiaryEntry,
  type FavoriteMeal,
  type MacroGoals,
  type MealSlot,
  type Nutrients,
  type UserSettings,
} from "@fit-happens/shared";
import { useAuth } from "@/auth";
import {
  CalendarSheet,
  Checkbox,
  ConfirmDeleteSheet,
  CopyMealsSheet,
  DestinationSheet,
  NoteSheet,
  type DestinationMode,
} from "@/components/DiarySheets";
import { FavoriteMealStrip, LaunchFavoriteMealSheet, SaveFavoriteMealSheet } from "@/components/FavoriteMealSheets";
import { firstEmptyMealId as firstEmptyMealId_ } from "@/favoriteMealsLogic";
import { MacroViewToggle, macroText, macroViewOf } from "@/components/MacroViewToggle";
import { OfflineQueueBanner } from "@/components/OfflineQueueBanner";
import { UpdateBanner } from "@/components/UpdateBanner";
import { useDiary } from "@/diary";
import { streakBanner, useStreak } from "@/streak";
import { setFlash, takePendingDiaryDate, takePendingFlash, useFlashId } from "@/diaryNav";
import { FlashView } from "@/components/FlashView";
import { errorMessage, useDeleteWithUndo } from "@/diaryActions";
import { addDays, dayName, entryNutrients, fmt, macroLine, nameWithoutBrand, originParts, originText, quantityLabel, shortDate, todayISO } from "@/format";
import { useAppWidth, useIsWide } from "@/useAppWidth";
import { usePalette, type Palette } from "@/theme";
import { useShowItemMacros } from "@/plan";
import { Icon, InfoTip, Tag, useToast, SkeletonCard } from "@/ui";
import { NavPressable } from "@/components/NavPressable";

/**
 * Diário:
 * - arrastar para os lados ou ‹ › troca o dia; tocar na data abre o calendário;
 * - resumo: calorias consumidas / meta e macros restantes ou excedidos;
 * - cada refeição mostra o próprio saldo (com meta: faltam/passou por macro);
 * - tocar num item abre o item; segurar entra em "Selecionar vários";
 * - dia vazio oferece copiar de outro dia; nota do dia no fim.
 */

const DAYS_BEFORE = 365;
const DAYS_AFTER = 30;

function buildDays(before = DAYS_BEFORE): string[] {
  const today = todayISO();
  return Array.from({ length: before + DAYS_AFTER + 1 }, (_, i) => addDays(today, i - before));
}

/** Dias entre duas datas ISO (b - a). */
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

type Styles = ReturnType<typeof styles>;

export default function DiaryScreen() {
  const c = usePalette();
  const s = useMemo(() => styles(c), [c]);
  const width = useAppWidth();
  // Janela de dias: 1 ano para trás; cresce quando se abre um dia mais antigo (ex.: "Onde foi usado").
  const [before, setBefore] = useState(DAYS_BEFORE);
  const days = useMemo(() => buildDays(before), [before]);
  const [index, setIndex] = useState(DAYS_BEFORE);
  const [jump, setJump] = useState<string | null>(null);
  const listRef = useRef<FlatList<string>>(null);
  // Altura da lista de dias. Na web a célula do FlatList não limita a altura da página do dia e o conteúdo
  // ficava cortado sem rolar; com a altura explícita o ScrollView do dia rola.
  const [listH, setListH] = useState(0);
  const settings = useAuth().user!.settings;
  const diary = useDiary();
  const { entriesByDate, errorByDate, notesByDate, load, selection, setSelection } = diary;
  const toast = useToast();
  const deleteWithUndo = useDeleteWithUndo();
  const date = days[index]!;
  const meals = useMemo(() => [...settings.mealSlots].sort((a, b) => a.order - b.order), [settings.mealSlots]);

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [destination, setDestination] = useState<DestinationMode | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Lixeira de uma linha: exclui só aquele lançamento (null = exclusão da seleção).
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const [favoriteOpen, setFavoriteOpen] = useState(false);
  // Favorita escolhida na faixa de uma refeição vazia: abre o lançamento naquele dia e refeição.
  const [launchFavorite, setLaunchFavorite] = useState<{ meal: FavoriteMeal; date: string; mealSlotId: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Carrega o dia visível e os vizinhos (para o arrastar já mostrar os dados).
  // O dia visível sempre vem de novo da API, em segundo plano: assim aparece o
  // que foi lançado por outro aparelho ou por outra tela.
  useEffect(() => {
    for (const offset of [0, -1, 1]) {
      const d = days[index + offset];
      if (d) void load(d, offset === 0, 60_000);
    }
  }, [index, days, load]);
  const visibleRef = useRef(date);
  visibleRef.current = date;
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      // Pedido para abrir um dia específico (ex.: tocar num dia em "Onde foi usado").
      const wanted = takePendingDiaryDate();
      if (wanted) {
        const need = -daysBetween(todayISO(), wanted) + 7; // dias para trás, com folga
        if (need > before) {
          const next = Math.min(need, 3650);
          setIndex((i) => i + (next - before)); // os índices andam junto com o começo da janela
          setBefore(next);
        }
        setJump(wanted);
        const flash = takePendingFlash();
        if (flash) {
          setFlash(flash);
          setTimeout(() => setFlash(null), 4000);
        }
      }
      // Ao voltar para a aba (o primeiro foco já é coberto pelo efeito acima).
      if (focusedOnce.current) void load(visibleRef.current, true);
      focusedOnce.current = true;
    }, [load, before]),
  );
  // Abre o dia pedido assim que ele existe na janela.
  useEffect(() => {
    if (!jump) return;
    const i = days.indexOf(jump);
    if (i < 0) return;
    setJump(null);
    setSelection(null);
    setIndex(i);
    requestAnimationFrame(() => listRef.current?.scrollToIndex({ index: i, animated: false }));
  }, [jump, days, setSelection]);
  useEffect(() => {
    if (copyFrom) void load(copyFrom);
  }, [copyFrom, load]);

  const goTo = useCallback(
    (target: string) => {
      const i = days.indexOf(target);
      if (i < 0) return;
      setSelection(null);
      setIndex(i);
      listRef.current?.scrollToIndex({ index: i, animated: Math.abs(i - index) <= 1 });
    },
    [days, index, setSelection],
  );

  const dayEntries = entriesByDate[date];
  const selected = useMemo(
    () => (selection ? (dayEntries ?? []).filter((e) => selection.includes(e._id)) : []),
    [selection, dayEntries],
  );
  // A soma da barra de cima é calculada depois da marcação: até ficar pronta, a barra mostra um espaço cinza.
  const deferredSelected = useDeferredValue(selected);
  const sumPending = deferredSelected !== selected;
  const selectedSum = useMemo(() => sumNutrients(deferredSelected.map(entryNutrients)), [deferredSelected]);
  const allSelected = (dayEntries?.length ?? 0) > 0 && selected.length === dayEntries!.length;
  const bottomInset = useSafeAreaInsets().bottom;

  // Sair da aba cancela a seleção: o menu de baixo não pode ficar escondido em outras telas.
  const navigation = useNavigation();
  useEffect(() => navigation.addListener("blur", () => setSelection(null)), [navigation, setSelection]);

  // Voltar do Android durante a seleção só desfaz a seleção (não sai da tela).
  useEffect(() => {
    if (!selection) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setSelection(null);
      return true;
    });
    return () => sub.remove();
  }, [selection, setSelection]);

  // Referência ao valor atual: o toque numa linha marca na hora e as linhas que não mudaram nem redesenham.
  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const toggle = useCallback(
    (id: string) => {
      const cur = selectionRef.current ?? [];
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      selectionRef.current = next;
      setSelection(next); // sem itens marcados continua no modo de seleção (Voltar cancela)
    },
    [setSelection],
  );

  // Caixa da refeição: marca ou desmarca de uma vez todos os itens dela.
  const setMany = useCallback(
    (ids: string[], on: boolean) => {
      const next = new Set(selectionRef.current ?? []);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      const arr = [...next];
      selectionRef.current = arr;
      setSelection(arr);
    },
    [setSelection],
  );

  const run = async (action: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    try {
      await action();
      after?.();
    } catch (e) {
      toast({ message: errorMessage(e), kind: "error" });
    } finally {
      setBusy(false);
    }
  };

  const onDestination = (mode: DestinationMode, target: { date: string; mealSlotId: string }, keepSelection = false) => {
    const ids = selected.map((e) => e._id);
    void run(
      () => (mode === "move" ? diary.moveMany(ids, target) : diary.copy(ids, target)),
      () => {
        setDestination(null);
        if (!keepSelection) setSelection(null);
        const where = `${meals.find((m) => m.id === target.mealSlotId)?.name ?? ""} de ${dayName(target.date)}`;
        toast({ message: `${ids.length === 1 ? "1 item" : `${ids.length} itens`} ${mode === "move" ? "movido(s)" : "copiado(s)"} para ${where}` });
      },
    );
  };

  // Arrastar a alça de uma linha move só aquele item (vários itens: selecionar e usar Mover).
  const moveOne = (id: string, target: { date: string; mealSlotId: string }, beforeId: string | null) =>
    void run(
      () => diary.moveMany([id], target, beforeId),
      () => toast({ message: `1 item movido para ${meals.find((m) => m.id === target.mealSlotId)?.name ?? ""} de ${dayName(target.date)}` }),
    );

  // Excluir sempre pede confirmação, também com um só item selecionado.
  const onDelete = () => {
    setDeleteIds(null);
    setConfirmDelete(true);
  };
  const deleteOne = useCallback((id: string) => {
    setDeleteIds([id]);
    setConfirmDelete(true);
  }, []);
  const toDelete = useMemo(() => (deleteIds ? (dayEntries ?? []).filter((e) => deleteIds.includes(e._id)) : selected), [deleteIds, dayEntries, selected]);
  // Agrupar nunca fica apagado: se algum item selecionado não pode virar ingrediente, o aviso diz qual e por quê.
  const onGroup = () => {
    const blocked = selected.find((e) => e.type === "quick" || e.foodStatus === "deleted" || e.recipeStatus === "deleted");
    if (!blocked) {
      // Abre a tela de receita nova, sem nome, só com os ingredientes; os itens só saem do Diário ao salvar.
      setRecipeDraft({ ingredients: selected.map(entryIngredient), replaceEntries: selected });
      setSelection(null);
      return router.push({ pathname: "/recipe/[id]", params: { id: "new" } });
    }
    const name = blocked.snapshot?.name ?? "Item";
    toast({
      message:
        blocked.type === "quick"
          ? `"${name}" é uma adição rápida e não vira ingrediente. Desmarque-a para agrupar.`
          : `${blocked.type === "recipe" ? "A receita" : "O alimento"} original de "${name}" foi excluído. Desmarque o item para agrupar.`,
    });
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.background }}>
      {selection ? (
        <SelectionHeader
          count={selected.length}
          info={`Soma: ${fmt(selectedSum.kcal, 0)} kcal · C ${fmt(selectedSum.carbsTotal, 0)} g · G ${fmt(selectedSum.fat, 0)} g · P ${fmt(selectedSum.protein, 0)} g`}
          infoLoading={sumPending}
          allSelected={allSelected}
          onToggleAll={() => setSelection(allSelected ? [] : (dayEntries ?? []).map((e) => e._id))}
          onCancel={() => setSelection(null)}
        />
      ) : (
        <View style={s.header}>
          <Pressable onPress={() => goTo(addDays(date, -1))} hitSlop={10} accessibilityLabel="Dia anterior" style={s.headerBtn}>
            <Icon name="chevronLeft" size={24} color={c.text} />
          </Pressable>
          <Pressable onPress={() => setCalendarOpen(true)} accessibilityRole="button" accessibilityLabel="Escolher dia" style={{ flex: 1, alignItems: "center" }}>
            <Text style={s.headerTitle}>{dayName(date)} ▾</Text>
            <Text style={s.headerSub}>{shortDate(date)}</Text>
          </Pressable>
          <Pressable onPress={() => goTo(addDays(date, 1))} hitSlop={10} accessibilityLabel="Próximo dia" style={s.headerBtn}>
            <Icon name="chevronRight" size={24} color={c.text} />
          </Pressable>
        </View>
      )}

      <UpdateBanner />
      <OfflineQueueBanner />

      {Platform.OS === "web" ? (
        // Na web não há deslize: só o dia aberto é desenhado (o pager horizontal ficava preto e trocava só o cabeçalho).
        <View style={{ flex: 1 }} onLayout={(e) => setListH(e.nativeEvent.layout.height)}>
          {listH > 0 && (
            <DayPage
              key={date}
              date={date}
              width={width}
              height={listH}
              s={s}
              c={c}
              settings={settings}
              meals={meals}
              entries={entriesByDate[date]}
              error={errorByDate[date]}
              note={notesByDate[date] ?? ""}
              selection={selection}
              onRetry={() => load(date, true)}
              onToggle={toggle}
              onSetMany={setMany}
              onLongPress={(id) => setSelection([id])}
              onDeleteOne={deleteOne}
              onDropTo={(id, mealSlotId, beforeId) => moveOne(id, { date, mealSlotId }, beforeId)}
              onOpenNote={() => setNoteOpen(true)}
              onCopyFrom={(from) => setCopyFrom(from)}
              onPickFavorite={(meal, mealSlotId) => setLaunchFavorite({ meal, date, mealSlotId })}
            />
          )}
        </View>
      ) : (
      <FlatList
        ref={listRef}
        data={days}
        horizontal
        pagingEnabled
        scrollEnabled={!selection}
        initialScrollIndex={DAYS_BEFORE}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(d) => d}
        windowSize={3}
        onLayout={(e) => setListH(e.nativeEvent.layout.height)}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / width);
          if (i !== index) {
            setSelection(null);
            setIndex(i);
          }
        }}
        extraData={[settings, entriesByDate, errorByDate, notesByDate, selection]}
        renderItem={({ item: d }) => (
          <DayPage
            date={d}
            width={width}
            height={Platform.OS === "web" && listH > 0 ? listH : undefined}
            s={s}
            c={c}
            settings={settings}
            meals={meals}
            entries={entriesByDate[d]}
            error={errorByDate[d]}
            note={notesByDate[d] ?? ""}
            selection={d === date ? selection : null}
            onRetry={() => load(d, true)}
            onToggle={toggle}
            onSetMany={setMany}
            onLongPress={(id) => setSelection([id])}
            onDeleteOne={deleteOne}
            onDropTo={(id, mealSlotId, beforeId) => moveOne(id, { date: d, mealSlotId }, beforeId)}
            onOpenNote={() => setNoteOpen(true)}
            onCopyFrom={(from) => setCopyFrom(from)}
            onPickFavorite={(meal, mealSlotId) => setLaunchFavorite({ meal, date: d, mealSlotId })}
          />
        )}
      />
      )}

      {selection && (
        <View style={[s.selectionBar, { paddingBottom: 6 + bottomInset }]}>
          <BarButton icon="move" label="Mover" onPress={() => setDestination("move")} disabled={!selected.length} c={c} s={s} />
          <BarButton icon="copy" label="Copiar" onPress={() => setDestination("copy")} disabled={!selected.length} c={c} s={s} />
          <BarButton icon="group" label="Agrupar" onPress={onGroup} disabled={!selected.length} c={c} s={s} />
          <BarButton icon="star" label="Favoritar" onPress={() => setFavoriteOpen(true)} disabled={!selected.length} c={c} s={s} />
          <BarButton icon="trash" label="Excluir" onPress={onDelete} disabled={!selected.length || busy} danger c={c} s={s} />
        </View>
      )}

      <CalendarSheet
        visible={calendarOpen}
        value={date}
        onClose={() => setCalendarOpen(false)}
        onPick={(d) => {
          setCalendarOpen(false);
          goTo(d);
        }}
      />
      <DestinationSheet
        visible={destination != null}
        mode={destination ?? "move"}
        count={selected.length}
        meals={meals}
        defaultDate={date}
        defaultMeal={selected[0]?.mealSlotId ?? meals[0]?.id ?? ""}
        busy={busy}
        onClose={() => setDestination(null)}
        onConfirm={onDestination}
      />
      <ConfirmDeleteSheet
        visible={confirmDelete}
        entries={toDelete}
        busy={busy}
        onClose={() => {
          setConfirmDelete(false);
          setDeleteIds(null);
        }}
        onConfirm={() =>
          void run(
            () => deleteWithUndo(toDelete),
            () => {
              setConfirmDelete(false);
              setDeleteIds(null);
              setSelection(null);
            },
          )
        }
      />
      <SaveFavoriteMealSheet
        visible={favoriteOpen}
        entries={selected}
        meals={meals}
        onClose={() => setFavoriteOpen(false)}
        onSaved={() => {
          setFavoriteOpen(false);
          setSelection(null);
        }}
      />
      <LaunchFavoriteMealSheet
        meal={launchFavorite?.meal ?? null}
        date={launchFavorite?.date ?? date}
        mealSlotId={launchFavorite?.mealSlotId ?? ""}
        mealName={meals.find((m) => m.id === launchFavorite?.mealSlotId)?.name ?? "refeição"}
        onClose={() => setLaunchFavorite(null)}
        onDone={() => setLaunchFavorite(null)}
      />
      <NoteSheet
        visible={noteOpen}
        date={date}
        initial={notesByDate[date] ?? ""}
        busy={busy}
        onClose={() => setNoteOpen(false)}
        onSave={(text) => void run(() => diary.saveNote(date, text), () => setNoteOpen(false))}
      />
      <CopyMealsSheet
        visible={copyFrom != null}
        from={copyFrom ?? date}
        to={date}
        meals={meals}
        entries={copyFrom ? entriesByDate[copyFrom] : undefined}
        busy={busy}
        onChangeFrom={setCopyFrom}
        onClose={() => setCopyFrom(null)}
        onConfirm={(mealSlotIds) =>
          void run(
            () => diary.copyMeals(copyFrom!, date, mealSlotIds),
            () => {
              setCopyFrom(null);
              toast({ message: "Refeições copiadas" });
            },
          )
        }
      />
    </SafeAreaView>
  );
}

function BarButton({
  icon,
  label,
  onPress,
  disabled,
  danger,
  c,
  s,
}: {
  icon: "move" | "copy" | "group" | "star" | "trash";
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  c: Palette;
  s: Styles;
}) {
  const color = danger ? c.negative : c.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={[s.barButton, disabled && { opacity: 0.35 }]}
    >
      <Icon name={icon} size={22} color={color} />
      <Text style={[s.barLabel, { color }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const DayPage = memo(function DayPage({
  date,
  width,
  height,
  s,
  c,
  settings,
  meals,
  entries,
  error,
  note,
  selection,
  onRetry,
  onToggle,
  onSetMany,
  onLongPress,
  onDeleteOne,
  onDropTo,
  onOpenNote,
  onCopyFrom,
  onPickFavorite,
}: {
  date: string;
  width: number;
  height?: number;
  s: Styles;
  c: Palette;
  settings: UserSettings;
  meals: MealSlot[];
  entries: DiaryEntry[] | undefined;
  error: string | undefined;
  note: string;
  selection: string[] | null;
  onRetry: () => void;
  onToggle: (id: string) => void;
  onSetMany: (ids: string[], on: boolean) => void;
  onLongPress: (id: string) => void;
  onDeleteOne: (id: string) => void;
  /** Soltou um item (arrastado pela alça da linha) sobre uma refeição. */
  /** `beforeId`: o item foi solto antes deste (nulo = no fim da refeição). */
  onDropTo: (entryId: string, mealSlotId: string, beforeId: string | null) => void;
  onOpenNote: () => void;
  onCopyFrom: (from: string) => void;
  onPickFavorite: (meal: FavoriteMeal, mealSlotId: string) => void;
}) {
  const list = entries ?? [];

  // ----- Arrastar um item (pela alça da linha) para outra refeição -----
  const rootRef = useRef<View>(null);
  const cardRefs = useRef(new Map<string, View | null>());
  // Posições da tela "sem o item arrastado e sem o vão", em coordenadas do conteúdo (não mudam ao rolar).
  const rects = useRef<{ id: string; y1: number; y2: number }[]>([]);
  const dragReady = useRef(false);
  const dragGeom = useRef({ h: 0, w: 0, x: 0 });
  const rootY = useRef(0);
  const rowRefs = useRef(new Map<string, View | null>());
  const rowRects = useRef<{ id: string; mealId: string; y1: number; y2: number }[]>([]);
  const [drag, setDrag] = useState<{ y: number; over: string | null; before: string | null; h: number; w: number; x: number } | null>(null);
  const dragId = useRef<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const wide = useIsWide();
  const scrollY = useRef(0);
  const rootH = useRef(0);
  const dragYRef = useRef(0);
  const dropRef = useRef(onDropTo);
  dropRef.current = onDropTo;
  // O PanResponder é criado uma vez: a lista atual vem por ref (senão a refeição de cada linha ficava desconhecida).
  const listRef = useRef(list);
  listRef.current = list;
  /**
   * Mede a raiz, os cartões das refeições e as linhas (uma vez, com a linha arrastada ainda no lugar)
   * e guarda as posições da lista sem ela e sem o vão, em coordenadas do conteúdo.
   */
  const measureCards = (): Promise<void> => {
    const root = new Promise<void>((resolve) => {
      if (!rootRef.current) return resolve();
      rootRef.current.measureInWindow((_x, top, _w, h) => {
        rootY.current = top;
        rootH.current = h;
        resolve();
      });
    });
    const mealOf = new Map(listRef.current.map((e) => [e._id, e.mealSlotId]));
    const rows = [...rowRefs.current]
      .filter(([, v]) => !!v)
      .map(
        ([id, view]) =>
          new Promise<{ id: string; mealId: string; x: number; w: number; y1: number; y2: number }>((resolve) => {
            view!.measureInWindow((x, top, w, h) => resolve({ id, mealId: mealOf.get(id) ?? "", x, w, y1: top, y2: top + h }));
          }),
      );
    const cards = [...cardRefs.current]
      .filter(([, v]) => !!v)
      .map(
        ([id, view]) =>
          new Promise<{ id: string; y1: number; y2: number }>((resolve) => {
            view!.measureInWindow((_x, top, _w, h) => resolve({ id, y1: top, y2: top + h }));
          }),
      );
    return Promise.all([root, Promise.all(rows), Promise.all(cards)]).then(([, rowList, cardList]) => {
      const dragged = rowList.find((r) => r.id === dragId.current);
      if (!dragged) return;
      const h = dragged.y2 - dragged.y1;
      dragGeom.current = { h, w: dragged.w, x: dragged.x };
      const sy = scrollY.current;
      const up = (y: number) => (y > dragged.y1 ? y - h : y) + sy;
      rowRects.current = rowList.filter((r) => r.id !== dragged.id).map((r) => ({ id: r.id, mealId: r.mealId, y1: up(r.y1), y2: up(r.y2) }));
      rects.current = cardList.map((r) => ({ id: r.id, y1: up(r.y1), y2: up(r.y2) }));
      dragReady.current = true;
    });
  };
  // A refeição sobre a qual o dedo está agora (a que mostra o vão). As posições medidas não têm o vão; na tela, a refeição
  // com o vão é `h` mais alta. Por isso ela vale também até `h` abaixo do fim medido: sem isso, o vão abria ao entrar na refeição,
  // a refeição subia `h` e o dedo, no fim dela, ficava "fora", fechava o vão e a soltura não valia (refeição logo abaixo da origem).
  const overNow = useRef<string | null>(null);
  const overAt = (pageY: number) => {
    const y = pageY + scrollY.current;
    const cur = overNow.current ? rects.current.find((r) => r.id === overNow.current) : undefined;
    if (cur && y >= cur.y1 && y <= cur.y2 + dragGeom.current.h) return cur.id;
    return rects.current.find((r) => y >= r.y1 && y <= r.y2)?.id ?? null;
  };
  // Posição dentro da refeição: antes do primeiro item cuja metade de baixo ainda está abaixo do dedo (nulo = no fim).
  const beforeAt = (pageY: number, mealId: string | null) => {
    if (!mealId) return null;
    const y = pageY + scrollY.current;
    const rows = rowRects.current.filter((r) => r.mealId === mealId && r.id !== dragId.current).sort((a, b) => a.y1 - b.y1);
    return rows.find((r) => y < (r.y1 + r.y2) / 2)?.id ?? null;
  };
  const dragState = (y: number) => {
    const over = overAt(y);
    overNow.current = over;
    return { y, over, before: beforeAt(y, over), ...dragGeom.current };
  };
  // O arrasto só começa depois de segurar a alça por um instante (mexer antes disso cancela e deixa a lista rolar).
  const armed = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStartY = useRef(0);
  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => !armed.current,
        onPanResponderGrant: (e) => {
          const y = e.nativeEvent.pageY;
          dragYRef.current = y;
          holdStartY.current = y;
          armed.current = false;
          clearHold();
          holdTimer.current = setTimeout(() => {
            holdTimer.current = null;
            armed.current = true;
            Vibration.vibrate(15);
            dragReady.current = false;
            overNow.current = null;
            const id = dragId.current;
            void measureCards().then(() => {
              if (!armed.current || dragId.current !== id || !dragReady.current) return;
              setDrag(dragState(dragYRef.current));
            });
          }, HOLD_TO_DRAG_MS);
        },
        onPanResponderMove: (e) => {
          const y = e.nativeEvent.pageY;
          dragYRef.current = y;
          if (!armed.current) {
            // Mexeu antes da hora: não é um arrasto, cancela (a lista pode rolar).
            if (Math.abs(y - holdStartY.current) > 10) {
              clearHold();
              dragId.current = null;
            }
            return;
          }
          if (dragReady.current) setDrag(dragState(y));
        },
        onPanResponderRelease: (e) => {
          clearHold();
          const wasArmed = armed.current;
          armed.current = false;
          const id = dragId.current;
          dragId.current = null;
          if (!wasArmed || !dragReady.current) {
            setDrag(null);
            return;
          }
          const over = overAt(e.nativeEvent.pageY);
          const before = beforeAt(e.nativeEvent.pageY, over);
          setDrag(null);
          if (over && id) dropRef.current(id, over, before);
        },
        onPanResponderTerminate: () => {
          clearHold();
          armed.current = false;
          dragId.current = null;
          setDrag(null);
        },
      }),
    [],
  );
  // Perto da borda de cima/baixo, a lista rola sozinha para alcançar refeições fora da tela.
  const dragging = drag != null;
  useEffect(() => {
    if (!dragging) return;
    const t = setInterval(() => {
      const y = dragYRef.current - rootY.current;
      const edge = 90;
      let delta = 0;
      if (y < edge) delta = -Math.round(((edge - y) / edge) * 18 + 4);
      else if (rootH.current > 0 && y > rootH.current - edge) delta = Math.round(((y - (rootH.current - edge)) / edge) * 18 + 4);
      if (delta) {
        scrollY.current = Math.max(0, scrollY.current + delta);
        scrollRef.current?.scrollTo({ y: scrollY.current, animated: false });
        if (dragReady.current) setDrag(dragState(dragYRef.current));
      }
    }, 40);
    return () => clearInterval(t);
  }, [dragging]);

  const authUser = useAuth().user;
  const ghostEntry = drag ? list.find((e) => e._id === dragId.current) : undefined;
  const consumed = sumNutrients(list.map(entryNutrients));
  // Metas que valiam naquele dia: dias antigos usam a meta da época, não a de hoje.
  const goalsOnDate = useMemo(() => goalsAt(settings, date), [settings, date]);
  const mealsOnDate = useMemo(
    () =>
      // Também a ordem é a que valia naquele dia.
      sortMealsByOrder(meals, goalsOnDate.mealOrder).map((m) => {
        const { goals: _atual, ...rest } = m;
        const goals = goalsOnDate.mealGoals[m.id];
        return goals ? { ...rest, goals } : rest;
      }),
    [meals, goalsOnDate],
  );
  const firstEmptyMealId = useMemo(
    () => firstEmptyMealId_(mealsOnDate.map((m) => m.id), list.map((e) => e.mealSlotId)),
    [mealsOnDate, list],
  );
  const goals = goalsForDate(goalsOnDate.goals, date);
  const today = todayISO();
  const copySource = date === today ? addDays(today, -1) : today;

  return (
    <View ref={rootRef} style={{ width, height }} collapsable={false}>
    <ScrollView
      ref={scrollRef}
      style={{ width }}
      contentContainerStyle={[s.page, wide && s.pageWide]}
      scrollEnabled={!drag}
      scrollEventThrottle={16}
      onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
    >
      {/* Layout largo (web ≥ 900 px): refeições à esquerda; resumo, Nutrientes e Nota do dia à direita, fixos ao rolar. */}
      {wide ? (
        <>
          <View style={s.colLeft}>
      {error && !entries && (
        <Pressable onPress={onRetry} style={s.errorBox}>
          <Text style={s.errorText}>{error}</Text>
          <Text style={s.retry}>Tentar de novo</Text>
        </Pressable>
      )}
      {/* Carregando: um esqueleto por refeição no lugar dos cartões (as refeições vazias só aparecem depois que o dia chega). */}
      {!entries && !error && mealsOnDate.map((m) => <SkeletonCard key={m.id} lines={2} />)}

      {entries && list.length === 0 && (
        <View style={s.emptyCard}>
          <Text style={s.emptyTitle}>Nada lançado neste dia ainda</Text>
          <Text style={s.emptyText}>Come parecido todo dia? Copie as refeições de outro dia e ajuste o que mudou.</Text>
          <View style={{ flexDirection: "row", gap: 16, marginTop: 4 }}>
            <Pressable onPress={() => onCopyFrom(copySource)} hitSlop={8} accessibilityRole="button">
              <Text style={s.link}>Copiar de {dayName(copySource)}</Text>
            </Pressable>
            <Pressable onPress={() => onCopyFrom(addDays(copySource, -1))} hitSlop={8} accessibilityRole="button">
              <Text style={s.link}>Copiar de outro dia</Text>
            </Pressable>
          </View>
        </View>
      )}

      {entries && mealsOnDate.map((meal) => (
        <MealCard
          key={meal.id}
          meal={meal}
          showFavorites={meal.id === firstEmptyMealId}
          date={date}
          items={list.filter((e) => e.mealSlotId === meal.id)}
          settings={settings}
          selection={selection}
          onToggle={onToggle}
          onSetMany={onSetMany}
          onLongPress={onLongPress}
          onDeleteOne={onDeleteOne}
          dragHandlers={pan.panHandlers}
          onDragStart={(id) => (dragId.current = id)}
          dropTarget={drag?.over === meal.id}
          lineBefore={drag?.over === meal.id ? drag.before : undefined}
          gapH={drag?.h ?? 0}
          onPickFavorite={onPickFavorite}
          draggingId={drag ? dragId.current : null}
          rowRef={(id, v) => {
            if (v) rowRefs.current.set(id, v);
            else rowRefs.current.delete(id);
          }}
          cardRef={(v) => {
            if (v) cardRefs.current.set(meal.id, v);
            else cardRefs.current.delete(meal.id);
          }}
          c={c}
          s={s}
        />
      ))}

      {entries && !selection && <NoteCard note={note} onOpenNote={onOpenNote} c={c} s={s} />}
          </View>
          <View style={s.colRight}>
      {!entries && !error ? <SkeletonCard lines={3} /> : <Summary date={date} goals={goals} consumed={consumed} settings={settings} c={c} s={s} />}
      {/* Carregando: o cartão Nutrientes também aparece como esqueleto, como os outros. */}
      {!entries && !error ? (
        <SkeletonCard lines={1} />
      ) : (
        <>
        <NavPressable
          href={{ pathname: "/nutrientes", params: { date } }}
          accessibilityRole="button"
          accessibilityLabel="Nutrientes do dia"
          style={({ pressed }) => [s.card, { flexDirection: "row", alignItems: "center", gap: 10 }, pressed && { opacity: 0.8 }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: "700" }}>Nutrientes</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>Fibras, sódio, gorduras e demais nutrientes do dia</Text>
          </View>
          <Icon name="chevronRight" size={18} color={c.textSubtle} />
        </NavPressable>
        </>
      )}

          </View>
        </>
      ) : (
        <>
      {!entries && !error ? <SkeletonCard lines={3} /> : <Summary date={date} goals={goals} consumed={consumed} settings={settings} c={c} s={s} />}
      {/* Carregando: o cartão Nutrientes também aparece como esqueleto, como os outros. */}
      {!entries && !error ? (
        <SkeletonCard lines={1} />
      ) : (
        <>
        <NavPressable
          href={{ pathname: "/nutrientes", params: { date } }}
          accessibilityRole="button"
          accessibilityLabel="Nutrientes do dia"
          style={({ pressed }) => [s.card, { flexDirection: "row", alignItems: "center", gap: 10 }, pressed && { opacity: 0.8 }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: "700" }}>Nutrientes</Text>
            <Text style={{ color: c.textMuted, fontSize: 12 }}>Fibras, sódio, gorduras e demais nutrientes do dia</Text>
          </View>
          <Icon name="chevronRight" size={18} color={c.textSubtle} />
        </NavPressable>
        </>
      )}

      {error && !entries && (
        <Pressable onPress={onRetry} style={s.errorBox}>
          <Text style={s.errorText}>{error}</Text>
          <Text style={s.retry}>Tentar de novo</Text>
        </Pressable>
      )}
      {/* Carregando: um esqueleto por refeição no lugar dos cartões (as refeições vazias só aparecem depois que o dia chega). */}
      {!entries && !error && mealsOnDate.map((m) => <SkeletonCard key={m.id} lines={2} />)}

      {entries && list.length === 0 && (
        <View style={s.emptyCard}>
          <Text style={s.emptyTitle}>Nada lançado neste dia ainda</Text>
          <Text style={s.emptyText}>Come parecido todo dia? Copie as refeições de outro dia e ajuste o que mudou.</Text>
          <View style={{ flexDirection: "row", gap: 16, marginTop: 4 }}>
            <Pressable onPress={() => onCopyFrom(copySource)} hitSlop={8} accessibilityRole="button">
              <Text style={s.link}>Copiar de {dayName(copySource)}</Text>
            </Pressable>
            <Pressable onPress={() => onCopyFrom(addDays(copySource, -1))} hitSlop={8} accessibilityRole="button">
              <Text style={s.link}>Copiar de outro dia</Text>
            </Pressable>
          </View>
        </View>
      )}

      {entries && mealsOnDate.map((meal) => (
        <MealCard
          key={meal.id}
          meal={meal}
          showFavorites={meal.id === firstEmptyMealId}
          date={date}
          items={list.filter((e) => e.mealSlotId === meal.id)}
          settings={settings}
          selection={selection}
          onToggle={onToggle}
          onSetMany={onSetMany}
          onLongPress={onLongPress}
          onDeleteOne={onDeleteOne}
          dragHandlers={pan.panHandlers}
          onDragStart={(id) => (dragId.current = id)}
          dropTarget={drag?.over === meal.id}
          lineBefore={drag?.over === meal.id ? drag.before : undefined}
          gapH={drag?.h ?? 0}
          onPickFavorite={onPickFavorite}
          draggingId={drag ? dragId.current : null}
          rowRef={(id, v) => {
            if (v) rowRefs.current.set(id, v);
            else rowRefs.current.delete(id);
          }}
          cardRef={(v) => {
            if (v) cardRefs.current.set(meal.id, v);
            else cardRefs.current.delete(meal.id);
          }}
          c={c}
          s={s}
        />
      ))}

      {entries && !selection && <NoteCard note={note} onOpenNote={onOpenNote} c={c} s={s} />}
        </>
      )}
    </ScrollView>
      {drag && ghostEntry && (
        <View pointerEvents="none" style={[s.ghost, { top: drag.y - rootY.current - drag.h / 2, left: drag.x, width: drag.w, height: drag.h }]}>
          <EntryRow e={ghostEntry} c={c} s={s} user={authUser} selection={null} on={false} unsynced={false} open={false} floating />
        </View>
      )}
    </View>
  );
});

/** Nota do dia: inteira e formatada logo abaixo da última refeição; tocar abre a edição. */
function NoteCard({ note, onOpenNote, c, s }: { note: string; onOpenNote: () => void; c: Palette; s: ReturnType<typeof styles> }) {
  return (
    <Pressable onPress={onOpenNote} style={[s.noteCard, note ? { alignItems: "flex-start" } : null]} accessibilityRole="button" accessibilityLabel="Nota do dia">
      <Icon name="note" size={20} color={c.textMuted} />
      {note ? (
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ flex: 1, fontWeight: "700", color: c.text }}>Nota do dia</Text>
            <Text style={{ color: c.primary, fontWeight: "600", fontSize: 13 }}>Editar</Text>
          </View>
          <MarkdownText text={note} />
        </View>
      ) : (
        <>
          <Text style={{ flex: 1, color: c.text }}>
            <Text style={{ fontWeight: "700" }}>Nota do dia</Text>
            <Text style={{ color: c.textMuted }}> · toque para escrever</Text>
          </Text>
          <Icon name="chevronRight" size={18} color={c.textSubtle} />
        </>
      )}
    </Pressable>
  );
}

function Summary({
  date,
  goals,
  consumed,
  settings,
  c,
  s,
}: {
  date: string;
  goals: MacroGoals;
  consumed: Nutrients;
  settings: UserSettings;
  c: Palette;
  s: Styles;
}) {
  const left = remaining(goals, consumed, settings.carbDisplay);
  const view = macroViewOf(settings);
  const macros = [
    { key: "carbs", letter: "C", name: "Carboidratos", left: left.carbs ?? 0, goal: goals.carbs },
    { key: "fat", letter: "G", name: "Gorduras", left: left.fat ?? 0, goal: goals.fat },
    { key: "protein", letter: "P", name: "Proteínas", left: left.protein ?? 0, goal: goals.protein },
  ] as const;
  const wide = useIsWide(); // na tela larga cabe o nome por extenso (o celular segue com C, G e P)
  return (
    // Tocar no resumo abre as Metas (accessible={false} mantém os textos visíveis para leitores e testes).
    <View style={s.card}>
      {date === todayISO() && <StreakStrip c={c} />}
      <Pressable onPress={() => router.push("/metas")} accessible={false} focusable={false} style={({ pressed }) => pressed && { opacity: 0.8 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Text style={s.kcalBig} accessibilityLabel={`${fmt(consumed.kcal, 0)} de ${fmt(goals.kcal, 0)} quilocalorias`}>
          {fmt(consumed.kcal, 0)} <Text style={s.kcalGoal}>/ {fmt(goals.kcal, 0)} kcal</Text>
        </Text>
        <View style={{ alignSelf: "flex-start", marginTop: -8, marginRight: -8 }}>
          <MacroViewToggle view={view} />
        </View>
      </View>
      <Bar value={consumed.kcal} goal={goals.kcal} c={c} height={8} />
      <View style={{ flexDirection: "row", gap: 12, marginTop: 12, alignItems: "flex-start" }}>
        {macros.map((m) => {
          const t = macroText(view, m.goal - m.left, m.goal);
          const over = t.over;
          return (
            <View key={m.key} style={{ flex: 1, gap: 4 }}>
              {wide ? (
                <>
                  <Text style={{ color: over ? c.negative : c.text, fontSize: 14, fontWeight: "700" }}>{m.name}</Text>
                  <Text style={{ color: over ? c.negative : c.textMuted, fontSize: 12 }}>{`${t.main} ${t.sub}`}</Text>
                </>
              ) : (
                <>
                  <Text style={{ color: over ? c.negative : c.text, fontSize: 14 }}>
                    <Text style={{ fontWeight: "700" }}>{m.letter}</Text> {t.main}
                  </Text>
                  <Text style={{ color: over ? c.negative : c.textMuted, fontSize: 12 }}>{t.sub}</Text>
                </>
              )}
              <Bar value={m.goal - m.left} goal={m.goal} c={c} height={4} />
            </View>
          );
        })}
        {!wide && <InfoTip label="O que são C, G e P" text={"C = carboidratos totais\nG = gorduras\nP = proteínas"} />}
      </View>
      </Pressable>
    </View>
  );
}

/** Sequência de dias registrados: faixa no topo do resumo de hoje; toque abre a tela Sequência. */
function StreakStrip({ c }: { c: Palette }) {
  const { data } = useStreak();
  if (!data) return null;
  const b = streakBanner(data);
  const color = b.tone === "ok" ? c.positive : b.tone === "risk" ? c.warning : c.textMuted;
  return (
    <NavPressable href={"/sequencia"} accessibilityRole="button" accessibilityLabel={`Sequência: ${b.text}`} style={{ marginBottom: 10, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.border, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Text style={{ color, fontWeight: "700", fontSize: 14, flex: 1 }}>
        {b.tone !== "none" ? "🔥 " : ""}
        {b.text}
      </Text>
      <Icon name="chevronRight" size={16} color={c.textSubtle} />
    </NavPressable>
  );
}

function Bar({ value, goal, c, height }: { value: number; goal: number; c: Palette; height: number }) {
  const ratio = goal > 0 ? value / goal : 0;
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: c.surfaceAlt, overflow: "hidden", marginTop: 6 }}>
      <View
        style={{
          width: `${Math.min(100, Math.max(0, ratio * 100))}%`,
          height: "100%",
          borderRadius: height / 2,
          backgroundColor: ratio > 1 ? c.negative : c.primary,
        }}
      />
    </View>
  );
}

/** Tempo segurando a alça antes de o arrasto começar. */
const HOLD_TO_DRAG_MS = 350;

/**
 * Marcador de onde o item vai cair: bolinha e linha fina sobre o limite entre as linhas.
 * Não ocupa espaço (a lista não "pula"), então a posição do marcador bate com a do dedo.
 */
/** Vão cinza do tamanho do card arrastado: onde ele vai cair (fica logo abaixo do card flutuante, como uma sombra). */
function Gap({ h, c }: { h: number; c: Palette }) {
  return <View pointerEvents="none" style={{ height: h, borderRadius: 10, backgroundColor: c.border }} />;
}

function MealCard({
  meal,
  date,
  items,
  settings,
  selection,
  onToggle,
  onSetMany,
  onLongPress,
  onDeleteOne,
  dragHandlers,
  onDragStart,
  dropTarget,
  lineBefore,
  gapH,
  draggingId,
  rowRef,
  cardRef,
  onPickFavorite,
  showFavorites,
  c,
  s,
}: {
  showFavorites: boolean;
  meal: MealSlot;
  date: string;
  items: DiaryEntry[];
  settings: UserSettings;
  selection: string[] | null;
  onToggle: (id: string) => void;
  onSetMany: (ids: string[], on: boolean) => void;
  onLongPress: (id: string) => void;
  onDeleteOne: (id: string) => void;
  dragHandlers: GestureResponderHandlers;
  onDragStart: (entryId: string) => void;
  dropTarget: boolean;
  /** Linha azul: antes deste item (nulo = no fim da refeição); indefinido = sem linha. */
  lineBefore?: string | null;
  /** Altura do vão (a do card arrastado). */
  gapH: number;
  draggingId: string | null;
  onPickFavorite: (meal: FavoriteMeal, mealSlotId: string) => void;
  rowRef: (id: string, v: View | null) => void;
  cardRef: (v: View | null) => void;
  c: Palette;
  s: Styles;
}) {
  const flashId = useFlashId();
  const { unsyncedIds } = useDiary();
  const authUser = useAuth().user;
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  // Na seleção, refeição vazia aparece compacta: é onde dá para soltar os itens arrastados.
  if (selection && items.length === 0) {
    return (
      <View ref={cardRef} collapsable={false} style={[s.card, s.dropEmpty, dropTarget && s.dropTarget]}>
        <Text style={s.mealName}>{meal.name}</Text>
        <Text style={{ color: c.textMuted, fontSize: 13 }}>Arraste itens para cá</Text>
      </View>
    );
  }
  const allOn = !!selection && items.length > 0 && items.every((e) => selection.includes(e._id));
  const someOn = !!selection && items.some((e) => selection.includes(e._id));
  const total = sumNutrients(items.map(entryNutrients));
  const left = meal.goals ? remaining(meal.goals, total, settings.carbDisplay) : null;
  const view = macroViewOf(settings, "mealMacroView");
  const macros = [
    { letter: "C", value: total.carbsTotal, left: left?.carbs, goal: meal.goals?.carbs },
    { letter: "G", value: total.fat, left: left?.fat, goal: meal.goals?.fat },
    { letter: "P", value: total.protein, left: left?.protein, goal: meal.goals?.protein },
  ];
  return (
    <View ref={cardRef} collapsable={false} style={[s.card, dropTarget && s.dropTarget]}>
      <View style={[s.mealHeader, !!selection && { alignItems: "center" }]}>
        {selection ? (
          <Pressable
            onPress={() => onSetMany(items.map((e) => e._id), !allOn)}
            hitSlop={8}
            accessibilityRole="checkbox"
            accessibilityLabel={`Selecionar todos os itens de ${meal.name}`}
            accessibilityState={{ checked: someOn && !allOn ? "mixed" : allOn }}
            style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}
          >
            <Checkbox on={allOn} mixed={someOn} c={c} />
            <Text style={s.mealName}>{meal.name}</Text>
          </Pressable>
        ) : (
          <Text style={s.mealName}>{meal.name}</Text>
        )}
        <Text style={s.mealKcal}>
          {fmt(total.kcal, 0)}
          {meal.goals?.kcal != null ? ` / ${fmt(meal.goals.kcal, 0)}` : ""} kcal
        </Text>
      </View>
      {(items.length > 0 || left) && (
        <View style={s.macroChips}>
          <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {macros.map((m) =>
            m.left != null ? (
              <View
                key={m.letter}
                style={[s.macroChip, { backgroundColor: Math.round(m.left) > 0 ? c.positiveSoft : c.negativeSoft }]}
              >
                {/* Um só verde e um só vermelho; o zero conta como vermelho. Só o valor, sem sinal nem palavras. */}
                <Text style={{ fontSize: 12, color: Math.round(m.left) > 0 ? c.positive : c.negative }}>
                  <Text style={{ fontWeight: "700" }}>{m.letter}</Text>{" "}
                  {view === "portion" ? `${fmt(m.goal! - m.left, 0)} / ${fmt(m.goal!, 0)} g` : `${fmt(Math.abs(m.left), 0)} g`}
                </Text>
              </View>
            ) : (
              <Text key={m.letter} style={{ fontSize: 12, color: c.textMuted }}>
                <Text style={{ fontWeight: "700" }}>{m.letter}</Text> {fmt(m.value, 0)} g
              </Text>
            ),
          )}
          </View>
          {left && <MacroViewToggle view={view} field="mealMacroView" />}
        </View>
      )}
      {items.map((e) => {
        const on = !!selection?.includes(e._id);
        const unsynced = unsyncedIds.has(e._id);
        const rec = e.type === "recipe" ? e.snapshot.recipe : undefined;
        const open = !!rec && expanded.has(e._id);
        const share = rec && rec.totalWeightG > 0 ? e.grams / rec.totalWeightG : 0;
        // Na seleção, tocar na linha marca/desmarca (não abre o item).
        const press = () => (selection ? onToggle(e._id) : router.push({ pathname: "/entry/[id]", params: { id: e._id } }));
        const longPress = () => (selection ? onToggle(e._id) : onLongPress(e._id));
        const row = (
          <View key={e._id} ref={(v) => rowRef(e._id, v)} collapsable={false} style={draggingId === e._id ? { display: "none" } : undefined}>
            {lineBefore === e._id && <Gap h={gapH} c={c} />}
            <EntryRow
              e={e}
              c={c}
              s={s}
              user={authUser}
              selection={selection}
              on={on}
              unsynced={unsynced}
              open={open}
              press={press}
              longPress={longPress}
              onToggle={onToggle}
              onDeleteOne={onDeleteOne}
              dragHandlers={dragHandlers}
              onDragStart={onDragStart}
              onToggleExpanded={toggleExpanded}
            />
            {open && (
              // O conteúdo é da receita: tocar ou segurar age como na linha dela.
              <Pressable onPress={press} onLongPress={longPress} delayLongPress={350} style={s.ingredients} accessibilityRole="button">
                {rec.ingredients.map((i, n) => (
                  <View key={`${i.refId}-${n}`} style={s.ingredientRow}>
                    <Text style={s.ingredientGrams}>{fmt(i.grams * share)} g</Text>
                    <Text style={s.ingredientName} numberOfLines={1} ellipsizeMode="tail">
                      {i.name}
                    </Text>
                  </View>
                ))}
              </Pressable>
            )}
          </View>
        );
        // Só o item que pisca ganha a animação; os demais continuam leves (a seleção refaz todos os itens).
        return flashId === e._id ? (
          <FlashView key={e._id} active>
            {row}
          </FlashView>
        ) : (
          row
        );
      })}
      {lineBefore === null && <Gap h={gapH} c={c} />}
      {!selection && showFavorites && items.length === 0 && <FavoriteMealStrip mealSlotId={meal.id} onPick={(m) => onPickFavorite(m, meal.id)} onMore={() => router.push({ pathname: "/add", params: { date, meal: meal.id, tab: "meals" } })} />}
      {!selection && (
        <Pressable
          hitSlop={8}
          onPress={() => router.push({ pathname: "/add", params: { date, meal: meal.id } })}
          accessibilityRole="button"
          accessibilityLabel={`Adicionar em ${meal.name}`}
        >
          <Text style={s.add}>+ Adicionar</Text>
        </Pressable>
      )}
    </View>
  );
}

/** Na web o mouse não dispara onTouchStart: marca a linha em onMouseDown e evita a seleção de texto (o navegador cancelaria o arrasto). */
const mouseDownProps = (id: string, start?: (id: string) => void) =>
  ({
    onMouseDown: (ev: { preventDefault?: () => void }) => {
      start?.(id);
      ev.preventDefault?.();
    },
  }) as object;

/** Uma linha do Diário. O card flutuante do arrasto usa este mesmo componente (`floating`), então fica idêntico ao repousado. */
const EntryRow = memo(EntryRowImpl, (a, b) =>
  a.e === b.e && a.on === b.on && a.unsynced === b.unsynced && a.open === b.open && !!a.selection === !!b.selection && a.c === b.c && a.s === b.s && a.user === b.user && a.floating === b.floating);

function EntryRowImpl({
  e,
  c,
  s,
  user: authUser,
  selection,
  on,
  unsynced,
  open,
  floating,
  press,
  longPress,
  onToggle,
  onDeleteOne,
  dragHandlers,
  onDragStart,
  onToggleExpanded,
}: {
  e: DiaryEntry;
  c: Palette;
  s: Styles;
  user: { _id: string; name: string } | null | undefined;
  selection: string[] | null;
  on: boolean;
  unsynced: boolean;
  open: boolean;
  floating?: boolean;
  press?: () => void;
  longPress?: () => void;
  onToggle?: (id: string) => void;
  onDeleteOne?: (id: string) => void;
  dragHandlers?: GestureResponderHandlers;
  onDragStart?: (entryId: string) => void;
  onToggleExpanded?: (id: string) => void;
}) {
  const rec = e.type === "recipe" ? e.snapshot.recipe : undefined;
  const showMacros = useShowItemMacros();
  return (
            <Pressable
              style={({ pressed }) => [s.item, pressed && { opacity: 0.6 }]}
              onPress={press}
              onLongPress={longPress}
              delayLongPress={350}
              accessibilityRole="button"
              accessibilityLabel={`${e.snapshot.name} · ${quantityLabel(e)}`}
            >
              {selection ? (
                <Pressable
                  onPress={() => onToggle?.(e._id)}
                  hitSlop={10}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`Selecionar ${e.snapshot.name}`}
                  accessibilityState={{ checked: on }}
                  style={{ minWidth: 36, minHeight: 44, alignItems: "center", justifyContent: "center" }}
                >
                  <Checkbox on={on} c={c} />
                </Pressable>
              ) : (
                // Alça à esquerda de toda linha: arrastar move só este item para outra refeição.
                <View
                  {...dragHandlers}
                  onTouchStart={() => onDragStart?.(e._id)}
                  {...mouseDownProps(e._id, onDragStart)}
                  style={s.dragHandle}
                  accessible
                  accessibilityLabel={`Arrastar ${e.snapshot.name}`}
                  hitSlop={8}
                >
                  <Icon name="menu" size={18} color={c.textSubtle} />
                </View>
              )}
              {/* Todos os itens reservam o espaço da seta, para os nomes ficarem alinhados. */}
              <View style={s.expandSlot}>
                {rec && (
                  <Pressable
                    onPress={() => onToggleExpanded?.(e._id)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`${open ? "Recolher" : "Ver"} ingredientes de ${e.snapshot.name}`}
                    accessibilityState={{ expanded: open }}
                    style={s.expandBtn}
                  >
                    <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
                      <Icon name="chevronRight" size={16} color={c.textMuted} />
                    </View>
                  </Pressable>
                )}
              </View>
              <View style={{ flex: 1 }}>
                {/* Receita lançada com composição diferente da salva: etiqueta "Personalizado" (lápis) logo acima do nome. */}
                {e.recipeStatus === "custom" && (
                  <View style={{ flexDirection: "row", marginBottom: 2 }}>
                    <Tag label="Personalizado" tone="info" icon="edit" />
                  </View>
                )}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  {/* Alteração ainda sem conexão: relógio pequeno antes do nome e texto mais fraco. */}
                  {unsynced && <Icon name="clock" size={12} color={c.textSubtle} />}
                  {e.quick && <Icon name="bolt" size={14} color={c.primary} />}
                  <Text style={[s.itemName, unsynced && { color: c.textSubtle }]} numberOfLines={2}>
                    {nameWithoutBrand(e.snapshot.name, e.origin?.brand)}
                  </Text>
                </View>
                {/* 2ª linha: peso e origem, separados por ponto (ex.: "200 g · Nativo · Do Bem"); 3ª: calorias, C, G e P desse peso. Adição rápida só tem a 3ª. */}
                {!e.quick && (
                  <Text style={[s.itemQty, unsynced && { color: c.textSubtle }]} numberOfLines={1}>
                    {[`${fmt(e.grams)} g`, originText(originParts(e.type, e.origin, authUser))].filter(Boolean).join(" · ")}
                  </Text>
                )}
                <Text style={[s.itemQty, unsynced && { color: c.textSubtle }]} numberOfLines={1}>
                  {fmt(entryNutrients(e).kcal, 0)} kcal{showMacros ? ` · ${e.quick ? quantityLabel(e) : macroLine(entryNutrients(e))}` : ""}
                </Text>
              </View>
              {/* Lixeira em todo lançamento (some na seleção): pede confirmação antes de apagar. */}
              {!selection && (
                <Pressable
                  onPress={() => onDeleteOne?.(e._id)}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={`Excluir ${e.snapshot.name}`}
                  style={s.trashBtn}
                >
                  <Icon name="trash" size={18} color={c.negative} />
                </Pressable>
              )}
            </Pressable>
  );
}

const styles = (c: Palette) =>
  StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingVertical: 6, gap: 4, minHeight: 56 },
    headerBtn: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
    headerTitle: { color: c.text, fontSize: 17, fontWeight: "700" },
    headerSub: { color: c.textMuted, fontSize: 12, marginTop: 1 },
    page: { padding: 16, paddingTop: 4, gap: 12, paddingBottom: 96 },
    // Layout largo: duas colunas; a da direita acompanha a rolagem (sticky só existe na web).
    pageWide: { flexDirection: "row", alignItems: "flex-start", gap: 20, paddingTop: 12 },
    colLeft: { flex: 1, minWidth: 0, gap: 12 },
    colRight: { width: 400, gap: 12, ...({ position: "sticky", top: 12 } as object) },
    card: { backgroundColor: c.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: c.border },
    kcalBig: { color: c.text, fontSize: 28, fontWeight: "700" },
    kcalGoal: { color: c.textMuted, fontSize: 15, fontWeight: "400" },
    mealHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" },
    mealName: { color: c.text, fontSize: 16, fontWeight: "600" },
    mealKcal: { color: c.textMuted, fontSize: 14 },
    macroChips: { flexDirection: "row", gap: 8, marginTop: 8, alignItems: "center" },
    macroChip: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
    item: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 48,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
    itemName: { color: c.text, fontSize: 14, flex: 1 },
    itemQty: { color: c.textMuted, fontSize: 13, marginTop: 1 },
    expandSlot: { width: 22, alignItems: "center", justifyContent: "center", marginRight: -6 },
    expandBtn: { width: 22, height: 32, alignItems: "center", justifyContent: "center" },
    ingredients: {
      paddingLeft: 28,
      paddingBottom: 8,
      gap: 3,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.border,
    },
    ingredientRow: { flexDirection: "row", gap: 10, alignItems: "baseline" },
    ingredientGrams: { width: 64, color: c.textMuted, fontSize: 13, textAlign: "right" },
    ingredientName: { flex: 1, color: c.textMuted, fontSize: 13 },
    trashBtn: { minWidth: 40, minHeight: 44, alignItems: "center", justifyContent: "center", marginRight: -6 },
    dragHandle: { width: 28, height: 40, alignItems: "center", justifyContent: "center", marginLeft: -6 },
    dropTarget: { borderColor: c.primary, borderWidth: 2 },
    dropEmpty: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 12 },
    ghost: {
      position: "absolute",
      justifyContent: "center",
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.primary,
      borderRadius: 10,
      elevation: 10,
      shadowColor: "#000",
      shadowOpacity: 0.25,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
    },
    ghostText: { flex: 1, color: c.text, fontWeight: "600", fontSize: 14 },
    add: { color: c.primary, marginTop: 10, fontWeight: "600" },
    link: { color: c.primary, fontWeight: "600" },
    emptyCard: { borderRadius: 16, padding: 16, borderWidth: 1, borderStyle: "dashed", borderColor: c.borderStrong, gap: 6 },
    emptyTitle: { color: c.text, fontWeight: "700", fontSize: 15 },
    emptyText: { color: c.textMuted, fontSize: 13, lineHeight: 19 },
    noteCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: c.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: c.border,
    },
    errorBox: { backgroundColor: c.surface, borderRadius: 12, padding: 12, alignItems: "center", gap: 4 },
    errorText: { color: c.negative, textAlign: "center" },
    retry: { color: c.primary, fontWeight: "600" },
    selectionBar: {
      flexDirection: "row",
      justifyContent: "space-around",
      backgroundColor: c.surface,
      borderTopWidth: 1,
      borderTopColor: c.border,
      paddingVertical: 6,
    },
    barButton: { alignItems: "center", justifyContent: "center", flex: 1, minWidth: 0, minHeight: 52, gap: 2 },
    barLabel: { fontSize: 11, fontWeight: "600" },
  });
