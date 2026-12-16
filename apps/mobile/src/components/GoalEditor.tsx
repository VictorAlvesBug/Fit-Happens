import { useEffect, useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import { TextInput } from "@/components/TextInput";
import { KCAL_PER_G, macroKcal, macroPercents, scaleGoals, type MacroGoals, type MacroKey } from "@fit-happens/shared";
import { fmt } from "@/format";
import { useIsDark, usePalette } from "@/theme";

/**
 * Editor de meta: calorias + divisão entre Carboidratos, Gorduras e Proteínas
 * numa barra de 3 segmentos com 2 separadores.
 * - arrastar um separador troca calorias entre os dois macros vizinhos;
 * - "−" e "+" embaixo de cada separador mudam 1 g do macro à esquerda dele
 *   (o vizinho da direita compensa, mantendo as calorias);
 * - mudar as calorias mantém as porcentagens;
 * - digitar os gramas de um macro muda as calorias na mesma medida.
 * Os gramas podem ficar fracionados durante a edição; quem salva arredonda (roundGoals).
 */

const NAMES: Record<MacroKey, string> = { carbs: "Carboidratos", fat: "Gorduras", protein: "Proteínas" };
const KEYS: MacroKey[] = ["carbs", "fat", "protein"];

const parseNumber = (t: string) => {
  const n = Number(t.trim().replace(/\./g, "").replace(",", "."));
  return t.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
};

export function GoalEditor({
  value,
  onChange,
  kcalLabel,
  compact,
}: {
  value: MacroGoals;
  onChange: (g: MacroGoals) => void;
  /** Rótulo de acessibilidade do campo de calorias (único na tela). */
  kcalLabel: string;
  /** Versão menor, para dentro da lista de refeições. */
  compact?: boolean;
}) {
  const c = usePalette();
  return (
    <View style={{ gap: compact ? 10 : 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ fontSize: compact ? 13 : 15, fontWeight: compact ? "400" : "600", color: compact ? c.textMuted : c.text }}>Calorias</Text>
        <KcalInput value={value} onChange={onChange} label={kcalLabel} />
      </View>
      {/* Os gramas ficam acima da barra: ao mexer nos separadores, o resultado é visto sem desviar o olhar. */}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {KEYS.map((k) => (
          <MacroCard key={k} k={k} value={value} onChange={onChange} />
        ))}
      </View>
      {!compact && <Text style={{ fontSize: 13, color: c.textMuted }}>Arraste os 2 separadores para dividir as calorias entre C, G e P</Text>}
      <SplitBar value={value} onChange={onChange} compact={compact} />
    </View>
  );
}

function KcalInput({ value, onChange, label }: { value: MacroGoals; onChange: (g: MacroGoals) => void; label: string }) {
  const c = usePalette();
  const [text, setText] = useState(fmt(value.kcal, 0));
  const focused = useRef(false);
  const base = useRef(value);
  useEffect(() => {
    if (!focused.current) setText(fmt(value.kcal, 0));
  }, [value.kcal]);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, minHeight: 44 }}>
      <TextInput
        value={text}
        onFocus={() => {
          focused.current = true;
          base.current = value;
        }}
        onBlur={() => {
          focused.current = false;
          setText(fmt(value.kcal, 0));
        }}
        onChangeText={(t) => {
          setText(t);
          const n = parseNumber(t);
          if (n != null && n <= 20000) onChange(scaleGoals(base.current, Math.round(n)));
        }}
        keyboardType="number-pad"
        selectTextOnFocus
        accessibilityLabel={label}
        style={{ fontSize: 17, fontWeight: "700", color: c.text, minWidth: 56, textAlign: "right", paddingVertical: 6 }}
      />
      <Text style={{ fontSize: 12, color: c.textMuted }}>kcal</Text>
    </View>
  );
}

function MacroCard({ k, value, onChange }: { k: MacroKey; value: MacroGoals; onChange: (g: MacroGoals) => void }) {
  const c = usePalette();
  const pct = macroPercents(value)[k];
  const [text, setText] = useState(fmt(value[k], 0));
  const focused = useRef(false);
  const base = useRef(value);
  useEffect(() => {
    if (!focused.current) setText(fmt(value[k], 0));
  }, [value, k]);
  return (
    <View style={{ flex: 1, gap: 2, padding: 8, borderRadius: 10, backgroundColor: c.surfaceAlt }}>
      <Text style={{ fontSize: 12, color: c.textMuted }} numberOfLines={1}>
        {NAMES[k]}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "baseline" }}>
        <TextInput
          value={text}
          onFocus={() => {
            focused.current = true;
            base.current = value;
          }}
          onBlur={() => {
            focused.current = false;
            setText(fmt(value[k], 0));
          }}
          onChangeText={(t) => {
            setText(t);
            const n = parseNumber(t);
            if (n == null || n > 2000) return;
            const b = base.current;
            onChange({ ...b, [k]: n, kcal: Math.max(0, Math.round(b.kcal + (n - b[k]) * KCAL_PER_G[k])) });
          }}
          keyboardType="number-pad"
          selectTextOnFocus
          accessibilityLabel={`${NAMES[k]} em gramas`}
          style={{ fontSize: 17, fontWeight: "700", color: c.text, padding: 0, minWidth: 24 }}
        />
        <Text style={{ fontSize: 17, fontWeight: "700", color: c.text }}> g</Text>
      </View>
      <Text style={{ fontSize: 12, color: c.textMuted }}>{pct}%</Text>
    </View>
  );
}

const GROUP_W = 64; // dois botões de 28 px + 8 px de espaço

/** Barra C | G | P com 2 separadores arrastáveis e botões de 1 g. */
function SplitBar({ value, onChange, compact }: { value: MacroGoals; onChange: (g: MacroGoals) => void; compact?: boolean }) {
  const c = usePalette();
  const dark = useIsDark();
  const [width, setWidth] = useState(0);
  const total = macroKcal(value);
  const a = total > 0 ? (value.carbs * KCAL_PER_G.carbs) / total : 1 / 3;
  const b = total > 0 ? (value.carbs * KCAL_PER_G.carbs + value.fat * KCAL_PER_G.fat) / total : 2 / 3;
  const colors = dark ? ["#E4E4E7", "#A1A1AA", "#52525B"] : ["#3F3F46", "#A1A1AA", "#D4D4D8"];

  // O PanResponder é criado uma vez; lê sempre os valores mais recentes daqui.
  const latest = useRef({ value, onChange, width, a, b, total });
  latest.current = { value, onChange, width, a, b, total };

  /** Move o separador `which` para a fração `f` da barra (o macro à esquerda fica em gramas inteiros). */
  const moveTo = (which: 0 | 1, f: number) => {
    const { value: v, onChange: emit, a: A, b: B, total: T } = latest.current;
    if (T <= 0) return;
    if (which === 0) {
      const carbs = Math.round((Math.min(Math.max(f, 0), B) * T) / KCAL_PER_G.carbs);
      const fat = (B * T - carbs * KCAL_PER_G.carbs) / KCAL_PER_G.fat;
      if (fat >= -1e-9) emit({ ...v, carbs, fat: Math.max(0, fat) });
    } else {
      const fat = Math.round(((Math.min(Math.max(f, A), 1) - A) * T) / KCAL_PER_G.fat);
      const protein = ((1 - A) * T - fat * KCAL_PER_G.fat) / KCAL_PER_G.protein;
      if (protein >= -1e-9) emit({ ...v, fat, protein: Math.max(0, protein) });
    }
  };

  /** ±1 g no macro à esquerda do separador; o da direita compensa as calorias. */
  const step = (which: 0 | 1, delta: 1 | -1) => {
    const v = latest.current.value;
    const [left, right]: [MacroKey, MacroKey] = which === 0 ? ["carbs", "fat"] : ["fat", "protein"];
    const nl = v[left] + delta;
    const nr = v[right] - (delta * KCAL_PER_G[left]) / KCAL_PER_G[right];
    if (nl < 0 || nr < -1e-9) return;
    latest.current.onChange({ ...v, [left]: nl, [right]: Math.max(0, nr) });
  };

  const responders = useMemo(
    () =>
      ([0, 1] as const).map((which) => {
        let start = 0;
        return PanResponder.create({
          onStartShouldSetPanResponder: () => true,
          onMoveShouldSetPanResponder: () => true,
          onPanResponderTerminationRequest: () => false,
          onPanResponderGrant: () => {
            start = which === 0 ? latest.current.a : latest.current.b;
          },
          onPanResponderMove: (_, g) => {
            const w = latest.current.width;
            if (w > 0) moveTo(which, start + g.dx / w);
          },
        });
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const barH = compact ? 16 : 20;
  const knobH = compact ? 26 : 30;
  const x1 = Math.min(Math.max(a * width - GROUP_W / 2, 0), Math.max(0, width - 2 * GROUP_W));
  const x2 = Math.min(Math.max(b * width - GROUP_W / 2, x1 + GROUP_W), Math.max(0, width - GROUP_W));
  const names = [
    ["C", "G", "carboidratos"],
    ["G", "P", "gorduras"],
  ] as const;

  return (
    <View onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ height: knobH + 14, justifyContent: "center" }}>
        <View style={{ flexDirection: "row", height: barH, borderRadius: barH / 2, overflow: "hidden", backgroundColor: c.surfaceAlt }}>
          <View style={{ flex: a, backgroundColor: colors[0] }} />
          <View style={{ flex: Math.max(0, b - a), backgroundColor: colors[1] }} />
          <View style={{ flex: Math.max(0, 1 - b), backgroundColor: colors[2] }} />
        </View>
        {width > 0 &&
          ([a, b] as const).map((pos, i) => (
            <View
              key={i}
              {...responders[i]!.panHandlers}
              hitSlop={{ top: 12, bottom: 12, left: 14, right: 14 }}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={`Separador entre ${names[i]![0]} e ${names[i]![1]}`}
              accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
              onAccessibilityAction={(e) => step(i as 0 | 1, e.nativeEvent.actionName === "increment" ? 1 : -1)}
              style={{
                position: "absolute",
                left: pos * width - 7,
                width: 14,
                height: knobH,
                borderRadius: 7,
                borderWidth: 2,
                borderColor: c.text,
                backgroundColor: c.surface,
              }}
            />
          ))}
      </View>
      <View style={{ height: 30 }}>
        {width > 0 &&
          ([x1, x2] as const).map((x, i) => (
            <View key={i} style={{ position: "absolute", left: x, flexDirection: "row", gap: 8 }}>
              <StepButton label={`Menos 1 g de ${names[i]![2]}`} text="−" onPress={() => step(i as 0 | 1, -1)} />
              <StepButton label={`Mais 1 g de ${names[i]![2]}`} text="+" onPress={() => step(i as 0 | 1, 1)} />
            </View>
          ))}
      </View>
    </View>
  );
}

function StepButton({ label, text, onPress }: { label: string; text: string; onPress: () => void }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={{ top: 8, bottom: 8, left: 3, right: 3 }}
      style={({ pressed }) => ({
        width: 28,
        height: 28,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: c.borderStrong,
        backgroundColor: c.surface,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={{ fontSize: 15, lineHeight: 18, color: c.text }}>{text}</Text>
    </Pressable>
  );
}

/**
 * Linha com título e interruptor (liga/desliga) no estilo dos wireframes.
 * A linha inteira é o alvo do toque.
 */
export function ToggleRow({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const c = usePalette();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 44 }}
    >
      <Text style={{ fontSize: 15, fontWeight: "600", color: c.text }}>{label}</Text>
      <View
        style={{
          width: 48,
          height: 28,
          borderRadius: 14,
          padding: 3,
          justifyContent: "center",
          alignItems: value ? "flex-end" : "flex-start",
          backgroundColor: value ? c.primary : c.borderStrong,
          opacity: disabled ? 0.4 : 1,
        }}
      >
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#FFFFFF" }} />
      </View>
    </Pressable>
  );
}

/** "400 kcal · C 50 · G 11 · P 25". */
export const goalsLine = (g: Partial<MacroGoals>) =>
  `${fmt(g.kcal ?? 0, 0)} kcal · C ${fmt(g.carbs ?? 0, 0)} · G ${fmt(g.fat ?? 0, 0)} · P ${fmt(g.protein ?? 0, 0)}`;
