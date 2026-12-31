/** Versão web: localStorage do navegador (não há armazenamento seguro; o token expira no servidor). */
const store = () => (typeof localStorage === "undefined" ? null : localStorage);

export const getItem = async (key: string) => store()?.getItem(key) ?? null;
export const setItem = async (key: string, value: string) => {
  store()?.setItem(key, value);
};
export const deleteItem = async (key: string) => {
  store()?.removeItem(key);
};
