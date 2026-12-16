import { useCallback, useEffect, useRef } from "react";
import { Alert } from "react-native";
import { useNavigation } from "expo-router";

/**
 * Pede confirmação antes de sair de uma tela de edição com alterações não salvas
 * (botão voltar do app, seta do cabeçalho ou gesto de voltar do Android).
 * Devolve `allowLeaving()`: chame logo depois de salvar (ou ao sair de propósito)
 * para a próxima saída não perguntar.
 */
export function useDiscardGuard(unsaved: boolean): () => void {
  const navigation = useNavigation();
  const allow = useRef(false);
  useEffect(
    () =>
      navigation.addListener("beforeRemove", (e) => {
        if (allow.current || !unsaved) return;
        e.preventDefault();
        Alert.alert("Descartar alterações?", "As informações que você não salvou serão perdidas.", [
          { text: "Continuar editando", style: "cancel" },
          { text: "Descartar", style: "destructive", onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation, unsaved],
  );
  return useCallback(() => {
    allow.current = true;
  }, []);
}
