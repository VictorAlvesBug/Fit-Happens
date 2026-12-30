import { useRef, type ReactNode } from "react";
import { Linking, Platform, Pressable, Text, View, type NativeSyntheticEvent, type StyleProp, type TextInputSelectionChangeEventData, type TextStyle } from "react-native";
import { isSafeUrl, parseBlocks, tokenizeInline, type Block, type InlineToken } from "@fit-happens/shared";
import { usePalette, type Palette } from "@/theme";
import { TextInput } from "./TextInput";

/** Abre só endereços https, fora do app. */
const openUrl = (url: string) => {
  if (isSafeUrl(url)) void Linking.openURL(url).catch(() => {});
};

const SIZE = 15;
// # = 20, ## = 17, ### = 16 (texto comum = 15): cada nível um pouco menor, o último ainda acima do texto.
const titleStyle = (b: Block): TextStyle =>
  b.level === 3
    ? { fontSize: 16, fontWeight: "700", lineHeight: 23 }
    : b.kind === "title"
      ? { fontSize: 20, fontWeight: "700", lineHeight: 28 }
      : { fontSize: 17, fontWeight: "700", lineHeight: 24 };

// ---------- Leitura ----------

function Inline({ tokens, c }: { tokens: InlineToken[]; c: Palette }) {
  return (
    <>
      {tokens.map((t, i) => {
        if (t.type === "bold") return <Text key={i} style={{ fontWeight: "700" }}>{t.inner}</Text>;
        if (t.type === "link" || t.type === "url") {
          return (
            <Text key={i} onPress={() => openUrl(t.url)} accessibilityRole="link" style={{ color: c.primary, textDecorationLine: "underline" }}>
              {t.type === "link" ? t.label : t.raw}
            </Text>
          );
        }
        return t.raw;
      })}
    </>
  );
}

/** Texto em Markdown simples, formatado (título, negrito, lista e link https). `maxBlocks` corta a prévia. */
export function MarkdownText({ text, maxBlocks, color }: { text: string; maxBlocks?: number; color?: string }) {
  const c = usePalette();
  const blocks = parseBlocks(text);
  const shown = maxBlocks ? blocks.slice(0, maxBlocks) : blocks;
  const base = { fontSize: SIZE, lineHeight: 22, color: color ?? c.text };
  return (
    <View style={{ gap: 2 }}>
      {shown.map((b, i) => {
        if (b.kind === "blank") return <View key={i} style={{ height: 8 }} />;
        if (b.kind === "item") {
          return (
            <View key={i} style={{ flexDirection: "row", gap: 8, paddingLeft: 4 }}>
              <Text style={base}>•</Text>
              <Text style={[base, { flex: 1 }]}>
                <Inline tokens={b.tokens} c={c} />
              </Text>
            </View>
          );
        }
        return (
          <Text key={i} style={[base, b.kind === "para" ? null : titleStyle(b)]}>
            <Inline tokens={b.tokens} c={c} />
          </Text>
        );
      })}
      {maxBlocks != null && blocks.length > maxBlocks && <Text style={{ color: c.textMuted, fontSize: 13 }}>…</Text>}
    </View>
  );
}

// ---------- Edição ----------

/** Pedaços da linha como no campo: os símbolos continuam lá, só esmaecidos; o texto já aparece em negrito, título e azul. */
function editorSpans(value: string, c: Palette): ReactNode[] {
  const faint: StyleProp<TextStyle> = { color: c.textSubtle };
  const out: ReactNode[] = [];
  parseBlocks(value).forEach((b, li) => {
    if (li > 0) out.push("\n");
    const inline = (tokens: InlineToken[], extra?: TextStyle) =>
      tokens.map((t, i) => {
        const k = `${li}-${i}`;
        if (t.type === "bold") {
          return (
            <Text key={k} style={extra}>
              <Text style={faint}>**</Text>
              <Text style={{ fontWeight: "700" }}>{t.inner}</Text>
              <Text style={faint}>**</Text>
            </Text>
          );
        }
        if (t.type === "link") {
          const m = /^\[([^\]]*)\]\((.*)\)$/.exec(t.raw);
          return (
            <Text key={k}>
              <Text style={faint}>[</Text>
              <Text style={{ color: c.primary }}>{m?.[1] ?? t.label}</Text>
              <Text style={faint}>]({m?.[2] ?? t.url})</Text>
            </Text>
          );
        }
        if (t.type === "url") return <Text key={k} style={{ color: c.primary }}>{t.raw}</Text>;
        return <Text key={k} style={extra}>{t.raw}</Text>;
      });
    if (b.kind === "title" || b.kind === "subtitle") {
      out.push(
        <Text key={`l${li}`}>
          <Text style={faint}>{b.marker}</Text>
          <Text style={titleStyle(b)}>{inline(b.tokens)}</Text>
        </Text>,
      );
    } else if (b.kind === "item") {
      out.push(
        <Text key={`l${li}`}>
          <Text style={faint}>{b.marker}</Text>
          {inline(b.tokens)}
        </Text>,
      );
    } else {
      out.push(<Text key={`l${li}`}>{inline(tokenizeInline(b.raw))}</Text>);
    }
  });
  return out;
}

type Sel = { start: number; end: number };

/** Alterações da barra de botões (T, B, link, lista) sobre o texto e a seleção. */
export function applyMarkdown(action: "title" | "bold" | "link" | "list", text: string, sel: Sel): string {
  const lineStart = text.lastIndexOf("\n", Math.max(0, sel.start) - 1) + 1;
  const prefix = (marker: string, others: RegExp) => {
    const line = text.slice(lineStart, text.indexOf("\n", lineStart) === -1 ? text.length : text.indexOf("\n", lineStart));
    const without = line.replace(others, "");
    const next = line.startsWith(marker) ? without : marker + without;
    return text.slice(0, lineStart) + next + text.slice(lineStart + line.length);
  };
  if (action === "title") return prefix("# ", /^(#{1,3} +|[-*] +)/);
  if (action === "list") return prefix("- ", /^(#{1,3} +|[-*] +)/);
  const selected = text.slice(sel.start, sel.end);
  if (action === "bold") return text.slice(0, sel.start) + `**${selected || "negrito"}**` + text.slice(sel.end);
  return text.slice(0, sel.start) + `[${selected || "texto"}](https://)` + text.slice(sel.end);
}

/**
 * Campo de texto em Markdown simples: a formatação aparece no próprio campo (símbolos esmaecidos, texto em negrito,
 * título e azul), com os botões T, B, link e lista em cima. O texto fica nos filhos do campo (sem `value`), que é como
 * o React Native desenha texto formatado dentro de um TextInput.
 */
export function MarkdownInput({
  value,
  onChangeText,
  maxLength,
  placeholder,
  a11y,
  autoFocus,
  minHeight = 160,
  maxHeight = 320,
  toolbar = true,
  borderColor,
  onCaret,
}: {
  value: string;
  onChangeText: (t: string) => void;
  maxLength?: number;
  placeholder?: string;
  a11y: string;
  autoFocus?: boolean;
  minHeight?: number;
  maxHeight?: number;
  toolbar?: boolean;
  borderColor?: string;
  /** Chamado quando o cursor muda de lugar; `atEnd` = está no fim do texto. */
  onCaret?: (atEnd: boolean) => void;
}) {
  const c = usePalette();
  const sel = useRef<Sel>({ start: value.length, end: value.length });
  const onSel = (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
    sel.current = e.nativeEvent.selection;
    onCaret?.(e.nativeEvent.selection.end >= value.length);
  };
  const act = (a: "title" | "bold" | "link" | "list") => {
    const next = applyMarkdown(a, value, sel.current);
    onChangeText(maxLength ? [...next].slice(0, maxLength).join("") : next);
  };
  const btn = (label: string, a: Parameters<typeof applyMarkdown>[0], a11yLabel: string, bold?: boolean) => (
    <Pressable
      key={a}
      onPress={() => act(a)}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={{ minWidth: 44, height: 36, borderRadius: 10, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 }}
    >
      <Text style={{ fontSize: 15, color: c.text, fontWeight: bold ? "800" : "600" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      {toolbar && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          {btn("T", "title", "Título")}
          {btn("B", "bold", "Negrito", true)}
          {btn("🔗", "link", "Link")}
          {btn("• —", "list", "Lista")}
        </View>
      )}
      <TextInput
        multiline
        autoFocus={autoFocus}
        maxLength={maxLength}
        placeholder={placeholder}
        placeholderTextColor={c.textSubtle}
        accessibilityLabel={a11y}
        // Na web o campo é um <textarea>: não desenha texto formatado nos filhos (apareceria "[object Object]"), então usa `value`.
        value={Platform.OS === "web" ? value : undefined}
        onChangeText={onChangeText}
        onSelectionChange={onSel}
        style={{ minHeight, maxHeight, borderWidth: 1, borderColor: borderColor ?? c.borderStrong, borderRadius: 10, padding: 10, fontSize: SIZE, color: c.text, textAlignVertical: "top", backgroundColor: c.surface }}
      >
        {Platform.OS === "web" ? undefined : <Text>{editorSpans(value, c)}</Text>}
      </TextInput>
    </View>
  );
}
