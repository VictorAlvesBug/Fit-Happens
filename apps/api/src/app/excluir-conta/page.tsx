import { Contato, Doc } from "../_legal";

export const metadata = { title: "Excluir conta · Fit Happens" };

export default function ExcluirConta() {
  return (
    <Doc title="Excluir conta e dados">
      <h2>Pelo app (mais rápido)</h2>
      <ol>
        <li>
          Abra o Fit Happens e vá em <b>Ajustes › Conta</b>.
        </li>
        <li>
          Toque em <b>Excluir conta</b>, leia o aviso e digite <b>EXCLUIR</b> para confirmar.
        </li>
      </ol>
      <p>A exclusão é imediata e não pode ser desfeita. Se quiser guardar uma cópia antes, use <b>Ajustes › Exportar meus dados (CSV)</b>.</p>

      <h2>Sem acesso ao app</h2>
      <p>
        Escreva para <Contato campo="email" /> a partir do e-mail da conta Google usada no app, pedindo a exclusão. Para proteger você, só atendemos pedidos feitos desse e-mail.
      </p>

      <h2>O que é apagado</h2>
      <ul>
        <li>Seu perfil, configurações e metas.</li>
        <li>Diário, alimentos e receitas que você criou, anotações do dia e itens excluídos aguardando o "Desfazer".</li>
        <li>Registros do corpo e todas as fotos do corpo.</li>
        <li>Mensagens de feedback que você enviou e as fotos anexadas a elas.</li>
      </ul>
      <p>
        Dados que não são seus, como a tabela de alimentos pública (TACO), não fazem parte da sua conta e continuam no app para as outras pessoas.
      </p>
      <p>
        <mark>[CONFERIR antes de publicar: se o banco de dados mantém cópias de segurança automáticas, informar aqui por quanto tempo.]</mark>
      </p>
    </Doc>
  );
}
