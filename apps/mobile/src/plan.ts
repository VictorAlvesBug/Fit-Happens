import { useAuth } from "@/auth";
import type { PlanInfo } from "@fit-happens/shared";

/**
 * Plano da conta: vem da API (`user.plan`, calculado no servidor a partir da assinatura da RevenueCat).
 * Enquanto a cobrança estiver desligada no servidor, ou numa resposta antiga guardada no aparelho
 * (sem `plan`), toda conta conta como paga e nada fica travado.
 */
export const isPaid = (user: { plan?: { paid: boolean } } | null | undefined): boolean => user?.plan?.paid ?? true;

/** "Mostrar macros nos itens": exige o plano pago e o interruptor ligado (padrão: ligado). */
export function useShowItemMacros(): boolean {
  const { user } = useAuth();
  return isPaid(user) && user?.settings.showItemMacros !== false;
}

/** Plano da conta para as telas (a API sempre manda `plan`; sem ele, como numa cópia antiga, conta como cobrança desligada). */
export function usePlan(): PlanInfo {
  const { user } = useAuth();
  return user?.plan ?? { paid: true, status: "free", billing: false };
}

/** Os cadeados e a linha de Plano só aparecem com a cobrança ligada no servidor. */
export const billingOn = (user: { plan?: { billing: boolean } } | null | undefined): boolean => user?.plan?.billing === true;
