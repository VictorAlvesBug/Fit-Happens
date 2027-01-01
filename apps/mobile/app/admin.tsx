import { View } from "react-native";
import { router } from "expo-router";
import { useAdminSummary } from "@/admin";
import { ListGroup, ListRow } from "@/ui";

/** Menu da administração (só a conta administradora chega aqui; o servidor confere em toda chamada). */
export default function AdminScreen() {
  const s = useAdminSummary();
  return (
    <View style={{ padding: 14, gap: 12 }}>
      <ListGroup>
        <ListRow
          label="Avisos"
          hint={s ? `${s.notices.published} publicado${s.notices.published === 1 ? "" : "s"} · ${s.notices.drafts} rascunho${s.notices.drafts === 1 ? "" : "s"}` : "Publicar, editar e apagar avisos"}
          href={"/admin-avisos"}
        />
        <ListRow
          label="Caixa de feedback"
          hint={s ? `${s.feedback.total} ${s.feedback.total === 1 ? "mensagem" : "mensagens"} · ${s.feedback.news} nova${s.feedback.news === 1 ? "" : "s"}` : undefined}
          dot={!!s && s.feedback.news > 0}
          href={"/admin-feedback"}
        />
        <ListRow
          label="Criadores"
          hint={s ? `${s.creators} aprovado${s.creators === 1 ? "" : "s"} · podem publicar receitas` : "Quem pode publicar receitas"}
          href={"/admin-criadores"}
        />
        <ListRow label="Contas" hint="Cadastros, usuários ativos e lista básica de contas" href={"/admin-numeros"} />
        <ListRow
          label="Testadores"
          hint={s?.testers != null ? `${s.testers} pessoa${s.testers === 1 ? "" : "s"} na lista` : "Convites para testar o app Android"}
          href={"/admin-testadores"}
        />
        <ListRow label="Versão do app" hint="Avisar ou exigir atualização do app" href={"/admin-versao"} last />
      </ListGroup>
    </View>
  );
}
