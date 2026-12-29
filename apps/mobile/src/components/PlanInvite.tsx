import { Text } from "react-native";
import { router } from "expo-router";
import { usePalette } from "@/theme";
import { Button, Sheet } from "@/ui";

/** Os quatro recursos do plano pago, com o texto do convite que aparece ao tocar num deles travado. */
export type PaidFeature = "macros" | "cameraRef" | "period" | "label";

const COPY: Record<PaidFeature, { title: string; text: string }> = {
  macros: {
    title: "Quer ver os macros em cada item?",
    text: "Com o plano pago você liga carboidratos, gorduras e proteínas em cada item do Diário e dos ingredientes. Os macros já aparecem nos totais, nos gráficos e na busca.",
  },
  cameraRef: {
    title: "Quer a foto de referência na câmera?",
    text: "A primeira foto da mesma pose aparece transparente por cima, para você se encaixar no mesmo lugar.",
  },
  period: {
    title: "Quer escolher o período dos gráficos?",
    text: "Com o plano pago você escolhe o primeiro e o último dia. Os outros períodos continuam grátis.",
  },
  label: {
    title: "Quer ler a tabela pela foto?",
    text: "Com o plano pago o app lê a tabela nutricional da embalagem e preenche o alimento. Sem o plano, dá para preencher à mão.",
  },
};

/** Convite do plano pago: "Ver planos" abre a tela Planos; "Agora não" fecha. */
export function PlanInvite({ feature, visible, onClose }: { feature: PaidFeature; visible: boolean; onClose: () => void }) {
  const c = usePalette();
  const copy = COPY[feature];
  return (
    <Sheet visible={visible} onClose={onClose} title={copy.title}>
      <Text style={{ color: c.textMuted, fontSize: 12, fontWeight: "700" }}>PLANO PAGO · 7 DIAS GRÁTIS PARA TESTAR</Text>
      <Text style={{ color: c.text, fontSize: 15, lineHeight: 22 }}>{copy.text}</Text>
      <Button
        label="Ver planos"
        onPress={() => {
          onClose();
          router.push("/planos");
        }}
      />
      <Button label="Agora não" kind="link" onPress={onClose} />
    </Sheet>
  );
}
