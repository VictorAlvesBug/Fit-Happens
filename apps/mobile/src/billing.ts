import { Linking } from "react-native";
import type { SubscriptionPeriod } from "@fit-happens/shared";
import { API_URL } from "@/config";

/**
 * Compra e gestão da assinatura. A compra de verdade (SDK da RevenueCat) entra depois que a
 * assinatura existir no Play Console; até lá `startPurchase` avisa que ainda não está disponível.
 */
export type PurchaseResult = "unavailable" | "purchased" | "cancelled";

export async function startPurchase(_period: SubscriptionPeriod): Promise<PurchaseResult> {
  return "unavailable";
}

export async function restorePurchases(): Promise<PurchaseResult> {
  return "unavailable";
}

/** Abre a gestão de assinaturas da Google Play (cancelar, trocar a forma de pagamento). */
export const openPlayManage = () => Linking.openURL("https://play.google.com/store/account/subscriptions");

export const openTerms = () => Linking.openURL(`${API_URL}/termos`);
export const openPrivacy = () => Linking.openURL(`${API_URL}/privacidade`);
