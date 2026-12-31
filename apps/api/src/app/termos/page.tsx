import { Contato, Doc } from "../_legal";

export const metadata = { title: "Termos de uso · Fit Happens" };

export default function Termos() {
  return (
    <Doc title="Termos de uso">
      <p>
        Ao criar uma conta e usar o Fit Happens, você concorda com estes termos e com a <a href="/privacidade">Política de privacidade</a>.
      </p>

      <h2>1. O que é o app</h2>
      <p>
        O Fit Happens é um diário alimentar: você registra o que come e acompanha calorias, macros, metas e medidas. Os valores nutricionais dos alimentos vêm de tabelas públicas (como a TACO), de rótulos e do que você mesmo cadastra, e podem conter erros ou estimativas.
      </p>

      <h2>2. Não é aconselhamento médico</h2>
      <p>
        O app é uma ferramenta de registro e organização. Ele <b>não substitui</b> médico, nutricionista ou outro profissional de saúde. Metas, sugestões e alertas são informativos. Antes de mudar sua alimentação por motivo de saúde, procure um profissional.
      </p>

      <h2>3. Sua conta</h2>
      <p>
        O acesso é feito pela sua conta Google. Você é responsável pelo que acontece nela e deve nos avisar se suspeitar de uso indevido. Você pode excluir a conta quando quiser (veja <a href="/excluir-conta">Excluir conta</a>).
      </p>

      <h2>4. Seu conteúdo</h2>
      <p>
        Os dados e fotos que você registra continuam sendo seus. Você nos autoriza a guardá-los e processá-los apenas para o app funcionar, como descrito na política de privacidade. Não envie conteúdo ilegal ou de terceiros sem permissão.
      </p>

      <h2>5. Planos e cobrança</h2>
      <p>
        O app tem recursos gratuitos e recursos pagos por assinatura. Valores, período de teste, renovação e cancelamento aparecem na tela de planos antes da contratação e são cobrados pela loja de aplicativos (Google Play), que também gerencia reembolsos conforme as regras dela. <mark>[PREENCHER quando os planos estiverem definidos]</mark>
      </p>

      <h2>6. Uso adequado</h2>
      <p>
        Não tente burlar limites, acessar dados de outras pessoas, sobrecarregar o serviço ou usar o app de forma automatizada. Podemos limitar ou suspender contas que façam isso.
      </p>

      <h2>7. Disponibilidade e responsabilidade</h2>
      <p>
        Fazemos o possível para manter o app no ar e seus dados seguros, mas ele é oferecido como está, e pode haver falhas ou interrupções. Na extensão permitida em lei, não respondemos por decisões tomadas com base nos valores mostrados no app. Para dados importantes, use a exportação em CSV como cópia sua.
      </p>

      <h2>8. Mudanças</h2>
      <p>Podemos atualizar estes termos. Mudanças importantes serão avisadas no app, e continuar usando depois significa que você concorda.</p>

      <h2>9. Contato e lei aplicável</h2>
      <p>
        Dúvidas: <Contato campo="email" />. Estes termos seguem a lei brasileira; fica eleito o foro do domicílio do consumidor, conforme o Código de Defesa do Consumidor.
      </p>
    </Doc>
  );
}
