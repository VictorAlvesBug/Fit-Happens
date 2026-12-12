import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useAuth } from "@/auth";
import { DeleteAccountSheet, ExportSheet } from "@/components/DataSheets";
import { usePalette } from "@/theme";
import { Avatar, Button, Card, ListGroup, ListRow, SectionLabel } from "@/ui";

export default function ContaScreen() {
  const c = usePalette();
  const { user, signOut } = useAuth();
  const [exportOpen, setExportOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  if (!user) return null; // conta excluída ou sessão encerrada: o app volta para o login
  const since = new Date(user.createdAt).toLocaleDateString("pt-BR");

  return (
    <ScrollView contentContainerStyle={{ padding: 12, gap: 16 }}>
      <Card style={{ alignItems: "center", gap: 6 }}>
        <Avatar name={user.name} size={64} />
        <Text style={{ fontSize: 17, fontWeight: "700", color: c.text }}>{user.name}</Text>
        <Text style={{ fontSize: 13, color: c.textMuted }}>{user.email} · Conta Google</Text>
        <Text style={{ fontSize: 12, color: c.textSubtle }}>Usando desde {since}</Text>
      </Card>

      <View>
        <SectionLabel>Seus dados</SectionLabel>
        <ListGroup>
          <ListRow label="Exportar tudo (CSV)" hint="Alimentos, receitas e lançamentos" onPress={() => setExportOpen(true)} last />
        </ListGroup>
      </View>

      <Button label="Sair" kind="secondary" onPress={signOut} />

      <View style={{ gap: 6 }}>
        <Button label="Excluir conta" kind="danger" onPress={() => setDeleteOpen(true)} />
        <Text style={{ fontSize: 12, lineHeight: 18, color: c.textMuted, paddingHorizontal: 4 }}>
          Apaga para sempre seus lançamentos, alimentos, receitas, fotos e registros. Pede para digitar EXCLUIR. Exporte antes se quiser guardar.
        </Text>
      </View>

      <ExportSheet visible={exportOpen} onClose={() => setExportOpen(false)} />
      <DeleteAccountSheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </ScrollView>
  );
}
