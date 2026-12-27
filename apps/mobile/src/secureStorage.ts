import * as SecureStore from "expo-secure-store";

/** Armazenamento da sessão: no Android, o armazenamento seguro; na web, veja secureStorage.web.ts. */
export const getItem = (key: string) => SecureStore.getItemAsync(key);
export const setItem = (key: string, value: string) => SecureStore.setItemAsync(key, value);
export const deleteItem = (key: string) => SecureStore.deleteItemAsync(key);
