import { ComingSoon, Screen } from "@/ui";

export default function ProgressoScreen() {
  return (
    <Screen title="Progresso">
      <ComingSoon
        title="Chega na entrega 6"
        items={[
          "Calorias e macros da semana, com um gráfico por dia (uma linha por dia, uma coluna por macro).",
          "Micronutrientes com média, meta e os 7 dias.",
          "Períodos de 3 meses, 6 meses, 1 ano e todo o histórico.",
        ]}
      />
    </Screen>
  );
}
