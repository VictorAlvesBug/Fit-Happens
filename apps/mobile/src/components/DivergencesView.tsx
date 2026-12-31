import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Divergences, DiffRow } from "@/divergences";
import { usePalette } from "@/theme";
import { useIsWide } from "@/useAppWidth";

/**
 * "+ Ver divergências (N)" da tarja do lançamento: tabela com o que é diferente entre este lançamento
 * (esquerda) e o original salvo (direita). Recolhida por padrão, no estilo de "+ Outros nutrientes".
 */
export function DivergencesView({ data, savedLabel }: { data: Divergences; savedLabel: string }) {
  const c = usePalette();
  const wide = useIsWide();
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  if (data.count === 0) return null;
  const colW = wide ? 120 : 78;
  const head = { color: c.textMuted, fontSize: 10.5, fontWeight: "700" as const, textAlign: "right" as const, width: colW, textTransform: "uppercase" as const };
  const row = (r: DiffRow) => (
    <View key={`${r.key}:${r.label}`} style={{ flexDirection: "row", alignItems: "baseline", gap: 8, paddingVertical: 4, borderTopWidth: 1, borderTopColor: c.border }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.text, fontSize: 13 }}>{r.label}</Text>
        {r.note ? <Text style={{ color: c.textMuted, fontSize: 11 }}>{r.note}</Text> : null}
      </View>
      <Text style={{ color: c.text, fontSize: 13, width: colW, textAlign: "right" }}>{r.mine}</Text>
      <Text style={{ color: c.text, fontSize: 13, width: colW, textAlign: "right", fontWeight: "700" }}>{r.saved}</Text>
    </View>
  );
  return (
    <View style={{ gap: 6 }}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" style={{ minHeight: 36, justifyContent: "center" }}>
        <Text style={{ color: c.primary, fontSize: 13, fontWeight: "700" }}>{open ? "− Ocultar divergências" : `+ Ver divergências (${data.count})`}</Text>
      </Pressable>
      {open && (
        <View style={{ backgroundColor: c.surface, borderRadius: 10, padding: 10, gap: 2 }}>
          <View style={{ flexDirection: "row", gap: 8, paddingBottom: 2 }}>
            <View style={{ flex: 1 }} />
            <Text style={head}>Este lançamento</Text>
            <Text style={head}>{savedLabel}</Text>
          </View>
          {data.sections.map((s) => (
            <View key={s.title}>
              <Text style={{ color: c.warning, fontSize: 11, fontWeight: "700", textTransform: "uppercase", marginTop: 6, marginBottom: 2 }}>{s.title}</Text>
              {s.rows.map(row)}
            </View>
          ))}
          {data.more.length > 0 && (
            <>
              <Pressable onPress={() => setMore((m) => !m)} accessibilityRole="button" style={{ minHeight: 32, justifyContent: "center" }}>
                <Text style={{ color: c.primary, fontSize: 12, fontWeight: "700" }}>
                  {more ? `− ${data.moreTitle}` : `+ ${data.moreTitle} (${data.more.length})`}
                </Text>
              </Pressable>
              {more && data.more.map(row)}
            </>
          )}
        </View>
      )}
    </View>
  );
}
