import { ComingSoon, Screen } from "@/ui";

export default function ItensScreen() {
  return (
    <Screen title="Meus itens">
      <ComingSoon
        title="Chega na entrega 4"
        items={[
          "Meus Alimentos: criar, editar, criar cópia, porções e qualidade.",
          "Minhas Receitas: ingredientes (alimentos ou outras receitas), rendimento e modo de preparo.",
        ]}
      />
    </Screen>
  );
}
