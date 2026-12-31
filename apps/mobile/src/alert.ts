import { Alert } from "react-native";

/** Caixa de diálogo do sistema. Na web, alert.web.ts usa a do navegador. */
export const showAlert: typeof Alert.alert = (...args) => Alert.alert(...args);
