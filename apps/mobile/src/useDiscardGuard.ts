import { useCallback, useEffect, useRef } from "react";
import { Alert } from "react-native";
import { useNavigation } from "expo-router";

/** Pergunta se a pessoa quer descartar o que não salvou. */
export function confirmDiscard(onDiscard: () => void) {
  Alert.alert("Descartar alterações?", "As informações que você não salvou serão perdidas.", [
    { text: "Continuar editando", style: "cancel" },
    { text: "Descartar", style: "destructive", onPress: onDiscard },
  ]);
}

/**
 * Pede confirmação antes de sair de uma tela de edição com alterações não salvas
 * (botão voltar do app, seta do cabeçalho ou gesto de voltar do Android).
 * `unsaved` pode ser uma função, para telas que só sabem o resultado depois de um retorno antecipado.
 * Devolve `allowLeaving()`: chame logo depois de salvar (ou ao sair de propósito)
 * para a próxima saída não perguntar.
 */
export function useDiscardGuard(
  unsaved: boolean | (() => boolean),
  onDiscard?: () => void,
  /** Tela com modo de visualização: com `active` (editando) e nada alterado, Voltar só retorna à visualização em vez de sair. */
  toView?: { active: boolean; go: () => void },
): () => void {
  const navigation = useNavigation();
  const allow = useRef(false);
  const latest = useRef(unsaved);
  latest.current = unsaved;
  const view = useRef(toView);
  view.current = toView;
  const discarded = useRef(onDiscard);
  discarded.current = onDiscard;
  useEffect(
    () =>
      navigation.addListener("beforeRemove", (e) => {
        const dirty = typeof latest.current === "function" ? latest.current() : latest.current;
        if (allow.current) return;
        if (!dirty) {
          if (view.current?.active) {
            e.preventDefault();
            view.current.go();
          }
          return;
        }
        e.preventDefault();
        confirmDiscard(() => {
          discarded.current?.();
          navigation.dispatch(e.data.action);
        });
      }),
    [navigation],
  );
  return useCallback(() => {
    allow.current = true;
  }, []);
}
