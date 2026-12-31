import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@/auth";
import { confirmDiscard } from "@/useDiscardGuard";
import { Icon, Sheet } from "@/ui";
import { usePalette } from "@/theme";

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** Só aparece uma vez por abertura do app. */
let shownThisLaunch = false;

interface Pending {
  storageKey: string;
  kind: "recipe" | "food";
  rest: string;
  at: number;
  name: string;
  detail: string;
}

const isEdit = (rest: string) => rest !== "new" && !rest.startsWith("copy:") && !rest.startsWith("entry:");

function dayLabel(at: number) {
  const d = new Date(at);
  const today = new Date();
  const same = d.toDateString() === today.toDateString();
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const yesterday = new Date(today.getTime() - 86400000).toDateString() === d.toDateString();
  return same ? `hoje, ${hm}` : yesterday ? `ontem, ${hm}` : `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}, ${hm}`;
}

async function loadPending(userId: string): Promise<Pending[]> {
  const prefix = `fh:draft:${userId}:`;
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
  const out: Pending[] = [];
  for (const [storageKey, raw] of await AsyncStorage.multiGet(keys)) {
    try {
      const saved = raw ? (JSON.parse(raw) as { at: number; draft: unknown }) : null;
      if (!saved) continue;
      if (Date.now() - saved.at > MAX_AGE_MS) {
        void AsyncStorage.removeItem(storageKey);
        continue;
      }
      const screen = storageKey.slice(prefix.length);
      const i = screen.indexOf(":");
      const kind = screen.slice(0, i);
      if (kind !== "recipe" && kind !== "food") continue;
      const rest = screen.slice(i + 1);
      const d = saved.draft as any;
      const name = String((kind === "recipe" ? d?.name : d?.[0]) ?? "").trim();
      const n = kind === "recipe" ? (d?.ingredients?.length ?? 0) : 0;
      const when = dayLabel(saved.at);
      const detail = isEdit(rest) ? `Editad${kind === "recipe" ? "a" : "o"} ${when}` : `Nov${kind === "recipe" ? "a" : "o"}${n ? ` · ${n} ingrediente${n === 1 ? "" : "s"}` : ""} · ${when}`;
      out.push({ storageKey, kind, rest, at: saved.at, name: name || "Sem nome", detail });
    } catch {
      /* rascunho ilegível: ignora */
    }
  }
  return out.sort((a, b) => b.at - a.at);
}

/** Ao abrir o app, lista os rascunhos de criação e as edições que ficaram sem salvar. */
export function PendingDraftsSheet() {
  const c = usePalette();
  const { user } = useAuth();
  const userId = user?._id ?? null;
  const [items, setItems] = useState<Pending[]>([]);
  const [open, setOpen] = useState(false);
  const checked = useRef(false);

  useEffect(() => {
    if (!userId || checked.current || shownThisLaunch) return;
    checked.current = true;
    void loadPending(userId).then((list) => {
      if (!list.length) return;
      shownThisLaunch = true;
      setItems(list);
      setOpen(true);
    });
  }, [userId]);

  const close = useCallback(() => setOpen(false), []);
  const remove = (p: Pending) =>
    confirmDiscard(() => {
      void AsyncStorage.removeItem(p.storageKey);
      setItems((cur) => {
        const next = cur.filter((x) => x.storageKey !== p.storageKey);
        if (!next.length) setOpen(false);
        return next;
      });
    });
  const resume = (p: Pending) => {
    setOpen(false);
    const params: Record<string, string> = {};
    let id = p.rest;
    if (p.rest.startsWith("copy:")) {
      id = "new";
      params.copyOf = p.rest.slice(5);
    } else if (p.rest.startsWith("entry:")) {
      id = "new";
      params.fromEntry = p.rest.slice(6);
    } else if (p.rest !== "new") {
      params.edit = "1";
    }
    router.push({ pathname: p.kind === "recipe" ? "/recipe/[id]" : "/food/[id]", params: { id, ...params } } as never);
  };

  const section = (title: string, list: Pending[]) =>
    list.length > 0 && (
      <View style={{ gap: 6, marginTop: 8 }}>
        <Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 0.6, color: c.textMuted }}>{title.toUpperCase()}</Text>
        {list.map((p) => (
          <View key={p.storageKey} style={{ flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 10 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ alignSelf: "flex-start", backgroundColor: c.primarySoft ?? c.surfaceAlt, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                <Text style={{ fontSize: 10, fontWeight: "700", color: c.primary }}>{p.kind === "recipe" ? "Receita" : "Alimento"}</Text>
              </View>
              <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }} numberOfLines={1}>{p.name}</Text>
              <Text style={{ fontSize: 12, color: c.textMuted }}>{p.detail}</Text>
            </View>
            <Pressable onPress={() => resume(p)} accessibilityRole="button" accessibilityLabel={`Continuar ${p.name}`} style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: c.primarySoft ?? c.surfaceAlt }}>
              <Icon name="edit" size={18} color={c.primary} />
            </Pressable>
            <Pressable onPress={() => remove(p)} accessibilityRole="button" accessibilityLabel={`Descartar ${p.name}`} style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: c.surfaceAlt }}>
              <Icon name="trash" size={18} color={c.negative} />
            </Pressable>
          </View>
        ))}
      </View>
    );

  return (
    <Sheet visible={open} onClose={close} title="Você tem itens pendentes">
      <Text style={{ fontSize: 13, color: c.textMuted }}>Alterações que ficaram sem salvar.</Text>
      {section("Edições", items.filter((p) => isEdit(p.rest)))}
      {section("Criações", items.filter((p) => !isEdit(p.rest)))}
      <Pressable onPress={close} accessibilityRole="button" style={{ alignSelf: "flex-end", padding: 10, marginTop: 6 }}>
        <Text style={{ fontSize: 14, color: c.textMuted }}>Agora não</Text>
      </Pressable>
    </Sheet>
  );
}
