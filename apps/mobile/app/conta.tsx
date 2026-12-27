import { useEffect, useRef, useState } from "react";
import { isValidHandle } from "@fit-happens/shared";
import { ScrollView, Text, View } from "react-native";
import { useAuth } from "@/auth";
import { DeleteAccountSheet, ExportSheet } from "@/components/DataSheets";
import { usePalette } from "@/theme";
import { TextInput } from "@/components/TextInput";
import { Avatar, Button, Card, ListGroup, ListRow, SectionLabel, Sheet } from "@/ui";

export default function ContaScreen() {
  const c = usePalette();
  const { user, signOut, call, setUser } = useAuth();
  const [handleOpen, setHandleOpen] = useState(false);
  const [handleText, setHandleText] = useState("");
  const [handleError, setHandleError] = useState<string | null>(null);
  const [handleBusy, setHandleBusy] = useState(false);
  // Disponibilidade do nome enquanto digita: pergunta ao servidor sem travar a digitação (o campo não depende da resposta).
  const [avail, setAvail] = useState<"idle" | "checking" | "free" | "taken">("idle");
  const checkSeq = useRef(0);
  useEffect(() => {
    if (!handleOpen) return;
    const seq = ++checkSeq.current;
    if (!isValidHandle(handleText) || handleText === user?.handle) {
      setAvail("idle");
      return;
    }
    setAvail("checking");
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      call<{ valid: boolean; available: boolean }>(`/api/me/handle?value=${encodeURIComponent(handleText)}`, { signal: ctrl.signal })
        .then((r) => seq === checkSeq.current && setAvail(r.available ? "free" : "taken"))
        .catch(() => seq === checkSeq.current && setAvail("idle")); // sem resposta: o servidor confere ao salvar
    }, 350);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleText, handleOpen]);
  const [exportOpen, setExportOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  if (!user) return null; // conta excluída ou sessão encerrada: o app volta para o login
  const since = new Date(user.createdAt).toLocaleDateString("pt-BR");

  return (
    <ScrollView contentContainerStyle={{ padding: 12, gap: 16 }}>
      <Card style={{ alignItems: "center", gap: 6 }}>
        <Avatar name={user.name} size={64} uri={user.picture} />
        <Text style={{ fontSize: 17, fontWeight: "700", color: c.text }}>{user.name}</Text>
        <Text style={{ fontSize: 13, color: c.textMuted }}>{user.email} · Conta Google</Text>
        <Text style={{ fontSize: 12, color: c.textSubtle }}>Usando desde {since}</Text>
      </Card>

      <View>
        <SectionLabel>Perfil</SectionLabel>
        <ListGroup>
          <ListRow
            label="Seu nome de usuário"
            value={user.handle ? `@${user.handle}` : "—"}
            hint="Aparece nos seus alimentos e receitas"
            onPress={() => {
              setHandleText(user.handle ?? "");
              setHandleError(null);
              setHandleOpen(true);
            }}
            last
          />
        </ListGroup>
      </View>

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

      <Sheet visible={handleOpen} onClose={() => setHandleOpen(false)} title="Seu nome de usuário">
        <View style={{ gap: 12 }}>
          <TextInput
            value={handleText}
            onChangeText={(t) => {
              setHandleText(t.replace(/\s/g, ""));
              setHandleError(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={20}
            accessibilityLabel="Nome de usuário"
            style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, paddingHorizontal: 14, minHeight: 52, fontSize: 18, color: c.text }}
          />
          <Text style={{ fontSize: 12, color: c.textMuted }}>De 3 a 20 letras (maiúsculas ou minúsculas), números ou _. Sem espaços. Cada nome é de uma pessoa só; trocar libera o antigo na hora.</Text>
          {/* Linha de status com altura fixa: a mensagem aparece e some sem empurrar o botão. */}
          <View style={{ minHeight: 20 }}>
            {handleError ? (
              <Text style={{ color: c.negative, fontSize: 13 }}>{handleError}</Text>
            ) : avail === "checking" ? (
              <Text style={{ color: c.textMuted, fontSize: 13 }}>Verificando…</Text>
            ) : avail === "free" ? (
              <Text style={{ color: c.positive, fontSize: 13 }}>Disponível</Text>
            ) : avail === "taken" ? (
              <Text style={{ color: c.negative, fontSize: 13 }}>Já está em uso. Escolha outro.</Text>
            ) : null}
          </View>
          <Button
            label="Salvar"
            immediate
            busy={handleBusy}
            disabled={!isValidHandle(handleText) || handleText === user.handle || avail === "taken"}
            onPress={async () => {
              setHandleBusy(true);
              try {
                const res = await call<{ user: typeof user }>("/api/me/handle", { method: "PATCH", body: { handle: handleText } });
                setUser(res.user);
                setHandleOpen(false);
              } catch (e) {
                setHandleError(e instanceof Error ? e.message : "Não foi possível salvar.");
              } finally {
                setHandleBusy(false);
              }
            }}
          />
        </View>
      </Sheet>

      <ExportSheet visible={exportOpen} onClose={() => setExportOpen(false)} />
      <DeleteAccountSheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </ScrollView>
  );
}
