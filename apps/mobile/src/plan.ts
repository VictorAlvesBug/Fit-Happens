import { useAuth } from "@/auth";

/**
 * Plano da conta. Ainda não há cobrança: toda conta conta como paga, então nada fica travado.
 * Quando o plano pago existir, só esta função muda (o resto do app já pergunta por ela).
 */
export const isPaid = (_user: unknown): boolean => true;

/** "Mostrar macros nos itens": exige o plano pago e o interruptor ligado (padrão: ligado). */
export function useShowItemMacros(): boolean {
  const { user } = useAuth();
  return isPaid(user) && user?.settings.showItemMacros !== false;
}
