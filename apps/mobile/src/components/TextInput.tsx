import { forwardRef, useCallback, useRef, useState } from "react";
import {
  TextInput as RNTextInput,
  type NativeSyntheticEvent,
  type TextInputProps,
  type TextInputSelectionChangeEventData,
} from "react-native";

type Selection = { start: number; end: number };

/** Tempo em que uma seleção do texto inteiro logo depois de digitar é tratada como um engano do Android. */
const TYPED_WINDOW_MS = 400;
/** Idem logo depois de o campo de várias linhas mudar de altura (o Android refaz a seleção ao crescer). */
const GREW_WINDOW_MS = 1200;

/**
 * Campo de texto do app. Corrige o primeiro caractere digitado em cada campo:
 * no Android o campo ficava com esse caractere selecionado, e o seguinte o
 * substituía. Aqui:
 * - o campo nunca controla a seleção enquanto você digita (em campos de várias linhas, forçar o
 *   cursor para o fim selecionava o texto todo ao digitar ou apertar Enter);
 * - se, logo depois de digitar, o sistema selecionar o texto inteiro, a seleção é desfeita
 *   uma única vez, com o cursor no fim, e o controle é devolvido ao sistema;
 * - `selectTextOnFocus` (selecionar tudo ao tocar, para digitar por cima) só vale em campo que já
 *   tem texto; em campo vazio é desligado, porque era ele que deixava o primeiro caractere selecionado.
 */
export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput(
  { selectTextOnFocus, onChangeText, onSelectionChange, onContentSizeChange, value, defaultValue, selection: _ignored, ...rest },
  ref,
) {
  const [selection, setSelection] = useState<Selection | undefined>();
  const lastTyped = useRef(0);
  const lastGrew = useRef(0);
  const text = useRef(value ?? defaultValue ?? "");
  if (value != null) text.current = value;

  // Campo numérico com decimais: o ponto digitado vira vírgula (padrão brasileiro), em todo o app.
  const decimal = rest.keyboardType === "decimal-pad" || rest.keyboardType === "numeric";
  const handleChange = useCallback(
    (raw: string) => {
      const t = decimal ? raw.replace(/\./g, ",") : raw;
      lastTyped.current = Date.now();
      text.current = t;
      setSelection(undefined);
      onChangeText?.(t);
    },
    [onChangeText, decimal],
  );

  const handleSelection = useCallback(
    (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
      const sel = e.nativeEvent.selection;
      const len = text.current.length;
      const now = Date.now();
      // Campo de várias linhas que acabou de crescer: o texto inteiro selecionado também é engano.
      const typedNow = now - lastTyped.current < TYPED_WINDOW_MS || (!!rest.multiline && now - lastGrew.current < GREW_WINDOW_MS && now - lastTyped.current < 5000);
      if (typedNow && len > 0 && sel.start === 0 && sel.end === len && sel.start !== sel.end) {
        setSelection({ start: len, end: len }); // seleção indevida logo após digitar: desfaz
        setTimeout(() => setSelection(undefined), 60); // e devolve o controle ao sistema
      }
      onSelectionChange?.(e);
    },
    [onSelectionChange, rest.multiline],
  );

  const handleContentSize = useCallback(
    (e: Parameters<NonNullable<TextInputProps["onContentSizeChange"]>>[0]) => {
      lastGrew.current = Date.now();
      onContentSizeChange?.(e);
    },
    [onContentSizeChange],
  );

  return (
    <RNTextInput
      ref={ref}
      {...rest}
      value={value}
      defaultValue={defaultValue}
      selection={selection}
      // Campo de várias linhas cresce com o texto; sem rolagem própria, o arrastar sobre ele
      // rola a tela (ou troca de dia) como fora do campo.
      scrollEnabled={rest.scrollEnabled ?? (rest.multiline ? false : undefined)}
      selectTextOnFocus={!!selectTextOnFocus && (value ?? defaultValue ?? "").length > 0}
      onChangeText={handleChange}
      onSelectionChange={handleSelection}
      onContentSizeChange={handleContentSize}
    />
  );
});
