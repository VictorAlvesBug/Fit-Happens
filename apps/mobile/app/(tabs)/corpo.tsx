import { ComingSoon, Screen } from "@/ui";

export default function CorpoScreen() {
  return (
    <Screen title="Corpo">
      <ComingSoon
        title="Chega na entrega 7"
        items={[
          "Registros de peso (com fotos opcionais) e de exames como bioimpedância e DEXA.",
          "Gráfico com cada registro na data real.",
          "Comparar fotos de duas datas lado a lado.",
        ]}
      />
    </Screen>
  );
}
