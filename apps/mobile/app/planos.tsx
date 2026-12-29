import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import type { PlanInfo, SubscriptionPeriod } from "@fit-happens/shared";
import { openPlayManage, openPrivacy, openTerms, restorePurchases, startPurchase } from "@/billing";
import { usePlan } from "@/plan";
import { usePalette } from "@/theme";
import { Button, Card, Icon, SectionLabel, Tag, useToast } from "@/ui";

const FEATURES = [
  ["Macros em cada item", "Carboidratos, gorduras e proteínas no Diário e nos ingredientes."],
  ["Fotos do corpo com câmera de referência", "A foto anterior aparece transparente para você se encaixar."],
  ["Período personalizado nos gráficos", "Escolha o primeiro e o último dia do Progresso."],
  ["Leitura de tabela nutricional por IA", "Tire a foto da embalagem e o alimento é criado para você."],
] as const;

const FREE = "Diário, busca, scan de código de barras, receitas, refeições salvas, metas, progresso, peso e medidas, exportar seus dados.";

const PRICE: Record<SubscriptionPeriod, { name: string; price: string; extra?: string }> = {
  annual: { name: "Anual", price: "R$ 99,90 por ano", extra: "Equivale a R$ 8,33 por mês" },
  monthly: { name: "Mensal", price: "R$ 14,90 por mês" },
};

const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "");
const daysLeft = (iso?: string) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : 0);

/** Tela Planos: oferta para quem não assina; teste, assinatura ativa, cancelada ou com pagamento pendente para quem assina. */
export default function PlanosScreen() {
  const c = usePalette();
  const plan = usePlan();
  const subscribed = plan.status !== "free";
  return (
    <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={{ padding: 12, gap: 16, paddingBottom: 32 }}>
      {subscribed ? <Subscribed plan={plan} /> : <Offer />}
      <Card style={{ gap: 6 }}>
        <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700", letterSpacing: 0.5 }}>{subscribed ? "INCLUÍDO NO SEU PLANO" : "NO PLANO PAGO"}</Text>
        {FEATURES.map(([title, text]) => (
          <View key={title} style={{ flexDirection: "row", gap: 12, alignItems: subscribed ? "center" : "flex-start", paddingVertical: 8 }}>
            <Icon name={subscribed ? "check" : "lock"} size={20} color={subscribed ? c.positive : c.primary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.text, fontSize: 15, fontWeight: "600" }}>{title}</Text>
              {!subscribed && <Text style={{ color: c.textMuted, fontSize: 13, lineHeight: 18 }}>{text}</Text>}
            </View>
          </View>
        ))}
      </Card>
      {!subscribed && (
        <Card>
          <SectionLabel>Sempre grátis</SectionLabel>
          <Text style={{ color: c.textMuted, fontSize: 13, lineHeight: 19 }}>{FREE}</Text>
        </Card>
      )}
      <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap" }}>
        <Button label="Restaurar compras" kind="link" onPress={() => void restorePurchases()} />
        <Button label="Termos" kind="link" onPress={() => void openTerms()} />
        <Button label="Privacidade" kind="link" onPress={() => void openPrivacy()} />
      </View>
    </ScrollView>
  );
}

function Offer() {
  const c = usePalette();
  const toast = useToast();
  const [period, setPeriod] = useState<SubscriptionPeriod>("annual");
  const [busy, setBusy] = useState(false);
  const buy = async () => {
    setBusy(true);
    try {
      const r = await startPurchase(period);
      if (r === "unavailable") toast({ message: "A assinatura ainda não está disponível" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <Text style={{ color: c.text, fontSize: 24, fontWeight: "700" }}>Fit Happens Pago</Text>
        <Text style={{ color: c.textMuted, fontSize: 15, lineHeight: 22 }}>Teste 7 dias grátis. Cancele quando quiser, antes do fim do teste, sem pagar nada.</Text>
      </View>
      <View style={{ gap: 10 }}>
        {(["annual", "monthly"] as const).map((p) => {
          const on = p === period;
          return (
            <Pressable
              key={p}
              onPress={() => setPeriod(p)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{ backgroundColor: c.surface, borderRadius: 14, padding: 14, gap: 4, minHeight: 44, borderWidth: 2, borderColor: on ? c.primary : c.border }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: c.text, fontSize: 16, fontWeight: "700" }}>{PRICE[p].name}</Text>
                {p === "annual" && <Tag label="Economiza 44%" tone="positive" />}
              </View>
              <Text style={{ color: c.text, fontSize: 15 }}>{PRICE[p].price}</Text>
              {PRICE[p].extra && <Text style={{ color: c.textMuted, fontSize: 13 }}>{PRICE[p].extra}</Text>}
            </Pressable>
          );
        })}
      </View>
      <Button label="Começar 7 dias grátis" onPress={() => void buy()} busy={busy} />
      <Text style={{ color: c.textMuted, fontSize: 12, lineHeight: 17, textAlign: "center", paddingHorizontal: 8 }}>
        Sem cobrança por 7 dias. Depois, {PRICE[period].price}. Um teste grátis por conta Google. Cancele quando quiser na Google Play.
      </Text>
    </>
  );
}

function Subscribed({ plan }: { plan: PlanInfo }) {
  const c = usePalette();
  const s = plan.status;
  const view = {
    trial: { tag: "Teste grátis", tone: "warning" as const, big: `Faltam ${daysLeft(plan.expiresAt)} dias`, line: `Seu teste termina em ${date(plan.expiresAt)}. Cancele antes dessa data para não ser cobrado.`, k: "Primeira cobrança", v: date(plan.expiresAt) },
    active: { tag: "Plano ativo", tone: "positive" as const, big: "Assinatura ativa", line: "Obrigado por apoiar o Fit Happens.", k: "Renova em", v: date(plan.expiresAt) },
    cancelled: { tag: "Cancelado", tone: "neutral" as const, big: "Assinatura cancelada", line: "Você mantém o acesso até o fim do período já pago.", k: "Acesso até", v: date(plan.expiresAt) },
    billing_issue: { tag: "Pagamento pendente", tone: "warning" as const, big: "Pagamento recusado", line: "Atualize a forma de pagamento na Google Play para não perder o acesso.", k: "Acesso até", v: date(plan.expiresAt) },
    expired: { tag: "Expirado", tone: "neutral" as const, big: "Assinatura expirada", line: "", k: "", v: "" },
  }[s === "free" ? "expired" : s];
  return (
    <>
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: c.text, fontSize: 18, fontWeight: "700" }}>Fit Happens Pago</Text>
          <Tag label={view.tag} tone={view.tone} />
        </View>
        <Text style={{ color: c.text, fontSize: 24, fontWeight: "700" }}>{view.big}</Text>
        <Text style={{ color: c.textMuted, fontSize: 14, lineHeight: 20 }}>{view.line}</Text>
        <Row k="Plano" v={plan.period ? PRICE[plan.period].name + " · " + PRICE[plan.period].price : "—"} />
        <Row k={view.k} v={view.v} />
      </Card>
      <Button label="Gerenciar na Google Play" onPress={() => void openPlayManage()} />
      <Text style={{ color: c.textMuted, fontSize: 12, lineHeight: 17, textAlign: "center", paddingHorizontal: 8 }}>
        A assinatura é cobrada e cancelada pela Google Play. Sem o plano, o app volta ao plano grátis e você mantém todos os seus dados.
      </Text>
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  const c = usePalette();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Text style={{ color: c.textMuted, fontSize: 14 }}>{k}</Text>
      <Text style={{ color: c.text, fontSize: 14, fontWeight: "600", flexShrink: 1, textAlign: "right" }}>{v}</Text>
    </View>
  );
}
