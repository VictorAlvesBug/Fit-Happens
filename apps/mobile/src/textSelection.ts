/** Tempo em que uma seleção do texto inteiro logo depois de digitar é tratada como um engano do Android. */
export const TYPED_WINDOW_MS = 400;
/** Idem logo depois de o campo de várias linhas mudar de altura (o Android refaz a seleção ao crescer). */
export const GREW_WINDOW_MS = 1200;
/** Um toque no campo até esse tempo antes da seleção indica que foi a pessoa que selecionou. */
export const TOUCH_WINDOW_MS = 800;

export interface SelectionState {
  now: number;
  lastTyped: number;
  lastGrew: number;
  /** Última vez que a pessoa tocou no campo. */
  lastTouch: number;
  /** Já digitou neste campo desde que ele ganhou o foco. */
  typedSinceFocus: boolean;
  multiline: boolean;
  /** Na web a seleção é sempre da pessoa (mouse, duplo clique, Ctrl+A): nunca se desfaz. */
  web?: boolean;
  textLength: number;
  selection: { start: number; end: number };
}

/**
 * O Android às vezes seleciona o texto inteiro de novo depois de digitar (por exemplo quando a tela
 * refaz o layout ou o campo é recriado), e o caractere seguinte apaga o que foi digitado: ao digitar
 * 100, o "1" ficava selecionado e o "00" o substituía. Devolve true quando essa seleção é um engano
 * e deve ser desfeita: o texto inteiro ficou selecionado, e ou foi logo depois de digitar, ou o campo
 * já tinha sido digitado nesta mesma vez em foco e a pessoa não tocou nele agora.
 */
export function shouldUndoSelectAll(s: SelectionState): boolean {
  if (s.web) return false;
  const { start, end } = s.selection;
  if (!(s.textLength > 0 && start === 0 && end === s.textLength && start !== end)) return false;
  const justTyped = s.now - s.lastTyped < TYPED_WINDOW_MS;
  const justGrew = s.multiline && s.now - s.lastGrew < GREW_WINDOW_MS && s.now - s.lastTyped < 5000;
  const strayAfterTyping = s.typedSinceFocus && s.now - s.lastTouch > TOUCH_WINDOW_MS;
  return justTyped || justGrew || strayAfterTyping;
}
