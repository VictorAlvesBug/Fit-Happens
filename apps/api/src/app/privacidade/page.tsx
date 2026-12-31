import { Contato, Doc } from "../_legal";

export const metadata = { title: "Política de privacidade · Fit Happens" };

export default function Privacidade() {
  return (
    <Doc title="Política de privacidade">
      <p>
        Esta política explica quais dados o app Fit Happens (diário alimentar com macros) coleta, para que usa, com quem compartilha e como você controla tudo isso, conforme a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018).
      </p>

      <h2>1. Quem responde pelos dados</h2>
      <p>
        <Contato campo="responsavel" />. Contato para qualquer assunto de privacidade: <Contato campo="email" />.
      </p>

      <h2>2. Quais dados coletamos</h2>
      <ul>
        <li>
          <b>Conta:</b> nome, e-mail e foto do perfil da sua conta Google (o login é feito pelo Google) e o nome de usuário que você escolhe.
        </li>
        <li>
          <b>O que você registra:</b> lançamentos do diário (alimentos, quantidades, refeições, datas), seus alimentos e receitas, anotações do dia, metas e configurações.
        </li>
        <li>
          <b>Dados de saúde:</b> peso, medidas, anotações do corpo e fotos do corpo, se você usar a aba Corpo. São dados pessoais sensíveis e só são tratados com o seu consentimento.
        </li>
        <li>
          <b>Mensagens para a equipe:</b> o texto e até 3 fotos que você enviar em "Enviar feedback", junto com a versão do app e o modelo do aparelho.
        </li>
        <li>
          <b>Fotos e código de barras:</b> a foto de uma tabela nutricional ou o código de barras que você escanear (veja o item 4).
        </li>
        <li>
          <b>Uso técnico:</b> contagem diária de leituras de tabela nutricional (para limitar abusos). Não usamos anúncios, análise de comportamento nem rastreadores de terceiros.
        </li>
      </ul>

      <h2>3. Para que usamos</h2>
      <p>
        Para fazer o app funcionar: guardar e sincronizar o seu diário, calcular calorias e macros, mostrar seu progresso, ler tabelas nutricionais, responder suas mensagens e manter a segurança da conta. Não vendemos seus dados e não os usamos para publicidade.
      </p>

      <h2>4. Com quem compartilhamos</h2>
      <p>Só com prestadores que o app precisa para funcionar:</p>
      <ul>
        <li>
          <b>Google:</b> login (nome, e-mail e foto do perfil).
        </li>
        <li>
          <b>Vercel:</b> hospedagem da API e armazenamento privado das fotos (do corpo e do feedback). As fotos não têm endereço público: só a API, com o seu login, consegue lê-las.
        </li>
        <li>
          <b>MongoDB Atlas:</b> banco de dados onde ficam os seus registros.
        </li>
        <li>
          <b>Anthropic:</b> quando você fotografa uma tabela nutricional, apenas essa foto é enviada a um modelo de visão para ler os valores. Nada mais da sua conta vai junto.
        </li>
        <li>
          <b>Open Food Facts:</b> ao escanear um código de barras, apenas o número do código é consultado na base pública deles.
        </li>
      </ul>
      <p>
        A administração do app vê somente números agregados, uma lista básica de contas (nome de usuário e datas) e as mensagens de feedback que você mesmo envia, com as fotos anexadas a elas. Nunca vê o seu diário, medidas, metas ou fotos do corpo.
      </p>

      <h2>5. Permissões do aparelho</h2>
      <p>
        <b>Câmera:</b> usada só para escanear código de barras, fotografar tabelas nutricionais e tirar fotos do corpo, quando você pede. Para anexar fotos da galeria o app usa o seletor do próprio sistema.
      </p>

      <h2>6. Onde ficam e por quanto tempo</h2>
      <p>
        Seus dados ficam guardados enquanto sua conta existir. Itens que você exclui ficam por 7 dias para o "Desfazer" e depois somem. Ao excluir a conta, tudo é apagado (veja <a href="/excluir-conta">como excluir a conta</a>). Parte dos prestadores acima opera fora do Brasil, o que pode envolver transferência internacional de dados, feita para o funcionamento do serviço.
      </p>

      <h2>7. Seus direitos</h2>
      <p>
        Você pode, a qualquer momento: confirmar que tratamos seus dados, acessá-los, corrigi-los, pedir a eliminação, levá-los com você (Ajustes › Exportar meus dados, em CSV), saber com quem compartilhamos e revogar consentimentos, inclusive o dos dados de saúde, o que é feito apagando os registros ou a conta. Para pedir qualquer coisa, escreva para <Contato campo="email" />.
      </p>

      <h2>8. Crianças</h2>
      <p>O app não é destinado a menores de 18 anos e não coletamos dados de menores de propósito.</p>

      <h2>9. Mudanças nesta política</h2>
      <p>Se algo mudar, atualizamos esta página e a data no topo. Mudanças importantes serão avisadas no app.</p>
    </Doc>
  );
}
