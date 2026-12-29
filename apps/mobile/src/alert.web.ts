import type { AlertButton } from "react-native";

/**
 * Versão web de alert.ts: no navegador o Alert do React Native não faz nada (a tela de edição
 * nunca deixava sair com alterações). OK aciona a ação principal; Cancelar, o botão "cancel".
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  const text = [title, message].filter(Boolean).join("\n\n");
  const action = buttons?.find((b) => b.style !== "cancel");
  const cancel = buttons?.find((b) => b.style === "cancel");
  if (!action || !cancel) {
    window.alert(text);
    (action ?? cancel)?.onPress?.();
    return;
  }
  const ok = window.confirm(`${text}\n\nOK: ${action.text ?? "Continuar"}\nCancelar: ${cancel.text ?? "Voltar"}`);
  (ok ? action : cancel).onPress?.();
}
