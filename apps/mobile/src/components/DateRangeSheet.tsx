import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { brDate } from "@/format";
import { usePalette } from "@/theme";
import { Button, Sheet, type Anchor } from "@/ui";
import { CalendarPicker } from "./DiarySheets";

const daysInclusive = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000) + 1;

/** Faixa de datas livre: um calendário só, que pinta a faixa. Toca o primeiro dia, depois o último (e de novo, intercalando). */
export function DateRangeSheet({
  visible,
  value,
  onClose,
  onApply,
  title = "Período personalizado",
  applyLabel = "Ver período",
  anchor,
}: {
  visible: boolean;
  value: { from: string; to: string };
  onClose: () => void;
  onApply: (r: { from: string; to: string }) => void;
  title?: string;
  applyLabel?: string;
  anchor?: Anchor | null;
}) {
  const c = usePalette();
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  /** Qual ponta o próximo toque define: o primeiro dia ("from") ou o último ("to"). */
  const [editing, setEditing] = useState<"from" | "to">("from");
  /** Último dia tocado: o calendário abre no mês dele. */
  const [focus, setFocus] = useState(value.from);
  /** Tocou direto no campo De/Até: o próximo dia muda só aquela ponta, sem limpar a outra. */
  const [direct, setDirect] = useState(false);
  useEffect(() => {
    if (visible) {
      setFrom(value.from);
      setTo(value.to);
      setEditing("from");
      setFocus(value.from);
      setDirect(false);
    }
  }, [visible, value.from, value.to]);
  const invalid = from > to;
  const pick = (d: string) => {
    setFocus(d);
    if (direct) {
      // Campo De/Até tocado de propósito: muda só aquela ponta (a outra acompanha se ficasse invertida).
      if (editing === "from") {
        setFrom(d);
        if (d > to) setTo(d);
      } else {
        setTo(d);
        if (d < from) setFrom(d);
      }
      setDirect(false);
      setEditing("from");
    } else if (editing === "from") {
      // Começa uma faixa nova: o primeiro toque limpa a anterior e o próximo define o último dia.
      setFrom(d);
      setTo(d);
      setEditing("to");
    } else if (d < from) {
      // Tocou antes do primeiro dia: ele vira o novo primeiro dia e continua esperando o último.
      setFrom(d);
      setTo(d);
    } else {
      setTo(d);
      setEditing("from");
    }
  };
  const box = (which: "from" | "to", label: string, iso: string) => (
    <Pressable
      onPress={() => {
        setEditing(which);
        setDirect(true);
        setFocus(which === "from" ? from : to);
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${brDate(iso)}`}
      accessibilityState={{ selected: editing === which }}
      style={{ flex: 1, borderWidth: 2, borderRadius: 12, padding: 10, borderColor: editing === which ? c.primary : c.border, backgroundColor: c.surface }}
    >
      <Text style={{ color: c.textMuted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: "700" }}>{brDate(iso)}</Text>
    </Pressable>
  );
  return (
    <Sheet visible={visible} onClose={onClose} anchor={anchor} title={title}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {box("from", "De", from)}
        {box("to", "Até", to)}
      </View>
      <CalendarPicker value={focus} onChange={pick} range={{ from, to }} />
      {invalid ? (
        <Text style={{ color: c.negative, fontSize: 13 }}>O primeiro dia precisa ser antes do último.</Text>
      ) : (
        <Text style={{ color: c.textMuted, fontSize: 13 }}>
          {editing === "to" ? "Agora toque no último dia" : `${daysInclusive(from, to)} ${daysInclusive(from, to) === 1 ? "dia selecionado" : "dias selecionados"}. Toque num dia para começar outra faixa`}
        </Text>
      )}
      <Button label={applyLabel} onPress={() => onApply({ from, to })} disabled={invalid} />
    </Sheet>
  );
}
