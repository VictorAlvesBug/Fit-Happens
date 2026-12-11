import { ScrollView, Text, View } from "react-native";
import { useAuth } from "@/auth";
import { usePalette } from "@/theme";
import { Avatar, Button, Card, ListGroup, ListRow, SectionLabel } from "@/ui";

export default function ContaScreen() {
  const c = usePalette();
  const { user, signOut } = useAuth();
  const since = new Date(user!.createdAt).toLocaleDateString("pt-BR");

  return (
    <ScrollView contentContainerStyle={{ padding: 12, gap: 16 }}>
      <Card style={{ alignItems: "center", gap: 6 }}>
        <Avatar name={user!.name} size={64} />
        <Text style={{ fontSize: 17, fontWeight: "700", color: c.text }}>{user!.name}</Text>
        <Text style={{ fontSize: 13, color: c.textMuted }}>{user!.email} · Conta Google</Text>
        <Text style={{ fontSize: 12, color: c.textSubtle }}>Usando desde {since}</Text>
      </Card>

      <View>
        <SectionLabel>Seus dados</SectionLabel>
        <ListGroup>
          <ListRow label="Exportar tudo (CSV)" hint="Chega na entrega 9" disabled />
          <ListRow label="Excluir conta" hint="Chega na entrega 9" disabled last />
        </ListGroup>
      </View>

      <Button label="Sair" kind="secondary" onPress={signOut} />
    </ScrollView>
  );
}
