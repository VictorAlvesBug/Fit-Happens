import { useColorScheme } from "react-native";

/**
 * Paletas do app. Tema escuro é o padrão; o claro acompanha o sistema
 * (preferência manual entra junto com as configurações do usuário).
 */
const dark = {
  background: "#151821",
  surface: "#1E2230",
  border: "#2C3142",
  text: "#F2F4F8",
  textMuted: "#9AA1B2",
  primary: "#4F8CFF",
  positive: "#2BC5A8",
  negative: "#FF6B6B",
  carbs: "#2BC5A8",
  fat: "#B57CF0",
  protein: "#F5A524",
};

const light: typeof dark = {
  background: "#F5F6FA",
  surface: "#FFFFFF",
  border: "#E1E4EC",
  text: "#151821",
  textMuted: "#5E6577",
  primary: "#2F6FEB",
  positive: "#14A38A",
  negative: "#E04848",
  carbs: "#14A38A",
  fat: "#8E52D6",
  protein: "#D98A00",
};

export type Palette = typeof dark;

export function usePalette(): Palette {
  return useColorScheme() === "light" ? light : dark;
}
