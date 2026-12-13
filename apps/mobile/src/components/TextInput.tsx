import { forwardRef, useCallback, useRef, useState } from "react";
import {
  TextInput as RNTextInput,
  type NativeSyntheticEvent,
  type TextInputFocusEventData,
  type TextInputProps,
  type TextInputSelectionChangeEventData,
} from "react-native";

type Selection = { start: number; end: number };

/** Tempo em que uma seleção do texto inteiro logo depois de digitar é tratada como um engano do Android. */
const TYPED_WINDOW_MS = 400;

/**
 * Campo de texto do app. Corrige o primeiro caractere digitado em cada campo:
 * no Android o campo ficava com esse caractere selecionado, e o seguinte o
 * substituía. Aqui:
 * - o cursor vai para o fim do texto a cada caractere digitado;
 * - se, logo depois de digitar, o sistema selecionar o texto inteiro, a seleção é desfeita;
 * - ao tocar num campo que já tem texto, o texto inteiro é selecionado (para digitar por cima),
 *   como `selectTextOnFocus`, só que feito aqui e só quando há texto.
 * Use `selectTextOnFocus` como no TextInput comum para ligar esse último comportamento.
 */
export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput(
  { selectTextOnFocus, onFocus, onChangeText, onSelectionChange, value, defaultValue, selection: _ignored, ...rest },
  ref,
) {
  const [selection, setSelection] = useState<Selection | undefined>();
  const lastTyped = useRef(0);
  const text = useRef(value ?? defaultValue ?? "");
  if (value != null) text.current = value;

  const handleFocus = useCallback(
    (e: NativeSyntheticEvent<TextInputFocusEventData>) => {
      lastTyped.current = 0;
      const len = text.current.length;
      if (selectTextOnFocus && len > 0) setSelection({ start: 0, end: len });
      onFocus?.(e);
    },
    [selectTextOnFocus, onFocus],
  );

  const handleChange = useCallback(
    (t: string) => {
      lastTyped.current = Date.now();
      text.current = t;
      setSelection({ start: t.length, end: t.length }); // cursor no fim, nada selecionado
      onChangeText?.(t);
    },
    [onChangeText],
  );

  const handleSelection = useCallback(
    (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
      const sel = e.nativeEvent.selection;
      const len = text.current.length;
      const typedNow = Date.now() - lastTyped.current < TYPED_WINDOW_MS;
      if (typedNow && len > 0 && sel.start === 0 && sel.end === len && sel.start !== sel.end) {
        setSelection({ start: len, end: len }); // seleção indevida logo após digitar: desfaz
      } else {
        setSelection(sel);
      }
      onSelectionChange?.(e);
    },
    [onSelectionChange],
  );

  return (
    <RNTextInput
      ref={ref}
      {...rest}
      value={value}
      defaultValue={defaultValue}
      selection={selection}
      onFocus={handleFocus}
      onChangeText={handleChange}
      onSelectionChange={handleSelection}
    />
  );
});
