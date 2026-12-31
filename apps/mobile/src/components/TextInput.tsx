import { forwardRef, useCallback, useRef, useState } from "react";
import {
  Platform,
  TextInput as RNTextInput,
  type NativeSyntheticEvent,
  type TextInputProps,
  type TextInputSelectionChangeEventData,
} from "react-native";

import { shouldUndoSelectAll } from "@/textSelection";

type Selection = { start: number; end: number };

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
  { selectTextOnFocus, onChangeText, onSelectionChange, onContentSizeChange, onFocus, onBlur, onTouchStart, value, defaultValue, selection: _ignored, ...rest },
  ref,
) {
  const [selection, setSelection] = useState<Selection | undefined>();
  const lastTyped = useRef(0);
  const lastGrew = useRef(0);
  const lastTouch = useRef(0);
  const typedSinceFocus = useRef(false);
  const text = useRef(value ?? defaultValue ?? "");
  if (value != null) text.current = value;

  // Campo numérico com decimais: o ponto digitado vira vírgula (padrão brasileiro), em todo o app.
  const decimal = rest.keyboardType === "decimal-pad" || rest.keyboardType === "numeric";
  const handleChange = useCallback(
    (raw: string) => {
      const t = decimal ? raw.replace(/\./g, ",") : raw;
      lastTyped.current = Date.now();
      typedSinceFocus.current = true;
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
      if (
        shouldUndoSelectAll({
          now: Date.now(),
          lastTyped: lastTyped.current,
          lastGrew: lastGrew.current,
          lastTouch: lastTouch.current,
          typedSinceFocus: typedSinceFocus.current,
          multiline: !!rest.multiline,
          web: Platform.OS === "web",
          textLength: len,
          selection: sel,
        })
      ) {
        setSelection({ start: len, end: len }); // seleção indevida depois de digitar: desfaz
        setTimeout(() => setSelection(undefined), 60); // e devolve o controle ao sistema
      }
      onSelectionChange?.(e);
    },
    [onSelectionChange, rest.multiline],
  );

  const handleFocus = useCallback(
    (e: Parameters<NonNullable<TextInputProps["onFocus"]>>[0]) => {
      typedSinceFocus.current = false;
      onFocus?.(e);
    },
    [onFocus],
  );
  const handleBlur = useCallback(
    (e: Parameters<NonNullable<TextInputProps["onBlur"]>>[0]) => {
      typedSinceFocus.current = false;
      onBlur?.(e);
    },
    [onBlur],
  );
  const handleTouch = useCallback(
    (e: Parameters<NonNullable<TextInputProps["onTouchStart"]>>[0]) => {
      lastTouch.current = Date.now();
      onTouchStart?.(e);
    },
    [onTouchStart],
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
      onFocus={handleFocus}
      onBlur={handleBlur}
      onTouchStart={handleTouch}
      onContentSizeChange={handleContentSize}
    />
  );
});
