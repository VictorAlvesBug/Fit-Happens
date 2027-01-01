import { useEffect, useRef, useState } from "react";
import { isValidHandle } from "@fit-happens/shared";
import { Keyboard, ScrollView, Text, View } from "react-native";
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
  // Último texto recebido do campo: o teclado do Android só entrega os últimos caracteres quando fecha.
  const handleRef = useRef("");
  handleRef.current = handleText;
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
    <ScrollView contentContainerStyle={{ padding: 12, gap: 16, flexGrow: 1 }}>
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
          />
          <ListRow label="Perfil público" value={user.profile?.public ? "Ligado" : "Desligado"} hint="Nome, sobre e links que outras pessoas veem" href="/perfil" last />
        </ListGroup>
      </View>

      <View>
        <SectionLabel>Seus dados</SectionLabel>
        <ListGroup>
          <ListRow label="Exportar tudo (CSV)" hint="Alimentos, receitas e lançamentos" onPress={() => setExportOpen(true)} last />
        </ListGroup>
      </View>

      <Button label="Sair" kind="secondary" onPress={signOut} />

      {/* Ação perigosa: sempre no fim da tela, colada embaixo e longe dos outros botões. */}
      <View style={{ gap: 6, marginTop: "auto", paddingTop: 32 }}>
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
          {/* Sempre tocável (só ocupado enquanto envia): desabilitado, o primeiro toque caía no fundo do painel, que só fecha o teclado. */}
          <Button
            label="Salvar"
            busy={handleBusy}
            onPress={() => {
              // Fecha o teclado e espera o campo entregar o texto final antes de conferir e enviar.
              Keyboard.dismiss();
              setHandleBusy(true);
              setTimeout(async () => {
                const handle = handleRef.current;
                try {
                  if (!isValidHandle(handle)) {
                    setHandleError("Use de 3 a 20 letras, números ou _, sem espaços.");
                    return;
                  }
                  if (handle === user.handle) {
                    setHandleOpen(false);
                    return;
                  }
                  if (avail === "taken") {
                    setHandleError("Já está em uso. Escolha outro.");
                    return;
                  }
                  const res = await call<{ user: typeof user }>("/api/me/handle", { method: "PATCH", body: { handle } });
                  setUser(res.user);
                  setHandleOpen(false);
                } catch (e) {
                  setHandleError(e instanceof Error ? e.message : "Não foi possível salvar.");
                } finally {
                  setHandleBusy(false);
                }
              }, 80);
            }}
          />
        </View>
      </Sheet>

      <ExportSheet visible={exportOpen} onClose={() => setExportOpen(false)} />
      <DeleteAccountSheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </ScrollView>
  );
}
