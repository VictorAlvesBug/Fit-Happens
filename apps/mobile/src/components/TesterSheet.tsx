import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { isEmail, normalizeWhatsapp, TESTER_CONSENT_TEXT, type TesterView } from "@fit-happens/shared";
import { isNetworkError } from "@/api";
import { useAuth } from "@/auth";
import { Checkbox } from "@/components/DiarySheets";
import { TextInput } from "@/components/TextInput";
import { usePalette } from "@/theme";
import { Button, Sheet, useToast } from "@/ui";

/** Formata dígitos como (11) 90000-0000 (com ou sem 55 na frente). */
const maskWhatsapp = (s: string): string => {
  let d = s.replace(/\D/g, "");
  if (d.startsWith("55") && d.length > 11) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

/** Ajustes (só no site): convite para ser testador do app Android na Play Store. */
export function TesterSheet({ visible, onClose, current, onSaved }: { visible: boolean; onClose: () => void; current: TesterView | null; onSaved: (t: TesterView | null) => void }) {
  const c = usePalette();
  const toast = useToast();
  const { user, call } = useAuth();
  const accountEmail = user?.email ?? "";
  const [sameEmail, setSameEmail] = useState(true);
  const [otherEmail, setOtherEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setDone(false);
    setError(null);
    setConsent(false);
    if (current) {
      setSameEmail(current.email === accountEmail.toLowerCase());
      setOtherEmail(current.email === accountEmail.toLowerCase() ? "" : current.email);
      setWhatsapp(maskWhatsapp(current.whatsapp));
    } else {
      setSameEmail(true);
      setOtherEmail("");
      setWhatsapp("");
    }
  }, [visible, current, accountEmail]);

  const email = (sameEmail ? accountEmail : otherEmail).trim().toLowerCase();
  const valid = isEmail(email) && normalizeWhatsapp(whatsapp) != null && consent;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await call<{ tester: TesterView }>("/api/testers", { method: "PUT", body: { email, whatsapp, consent: true } });
      onSaved(r.tester);
      setDone(true);
    } catch (e) {
      setError(isNetworkError(e) ? "Sem conexão. Tente de novo com internet." : e instanceof Error ? e.message : "Não foi possível enviar.");
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    try {
      await call("/api/testers", { method: "DELETE" });
      onSaved(null);
      toast({ message: "Você saiu da lista de testadores" });
      onClose();
    } catch {
      toast({ message: "Não foi possível sair da lista. Tente de novo." });
    } finally {
      setBusy(false);
    }
  };

  const box = (on: boolean, label: string, onPress: () => void, role: "checkbox" = "checkbox") => (
    <Pressable onPress={onPress} accessibilityRole={role} accessibilityState={{ checked: on }} accessibilityLabel={label} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 6 }}>
      <Checkbox on={on} c={c} />
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: c.text }}>{label}</Text>
    </Pressable>
  );
  const input = { borderWidth: 1, borderColor: c.borderStrong, borderRadius: 10, paddingHorizontal: 12, minHeight: 46, fontSize: 15, color: c.text, backgroundColor: c.surface } as const;
  const label = { fontSize: 14, fontWeight: "600", color: c.text, marginTop: 8 } as const;
  const hint = { fontSize: 13, color: c.textMuted } as const;

  if (done) {
    return (
      <Sheet visible={visible} onClose={onClose} title="Tudo certo!">
        <View style={{ backgroundColor: c.positiveSoft, borderRadius: 10, padding: 12 }}>
          <Text style={{ color: c.positive, fontSize: 14 }}>{`Cadastramos ${email} como testador.`}</Text>
        </View>
        <Text style={{ fontSize: 15, lineHeight: 22, color: c.text, marginVertical: 8 }}>
          Em breve avisamos você pelo WhatsApp para aceitar o convite e instalar o app. Depois, deixe o app instalado por 14 dias.
        </Text>
        <Button label="Fechar" onPress={onClose} />
        <Button label="Sair da lista de testadores" kind="link" onPress={leave} disabled={busy} />
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Torne-se testador no Android">
      <Text style={hint}>Estamos em teste fechado no Android e precisamos de pessoas por 14 dias seguidos.</Text>
      <Text style={label}>Nome</Text>
      <View style={[input, { justifyContent: "center", backgroundColor: c.surfaceAlt }]}>
        <Text style={{ color: c.textMuted, fontSize: 15 }}>{user?.name} (da sua conta)</Text>
      </View>
      <Text style={label}>E-mail</Text>
      {sameEmail ? (
        <View style={[input, { justifyContent: "center", backgroundColor: c.surfaceAlt }]}>
          <Text style={{ color: c.textMuted, fontSize: 15 }}>{accountEmail} (da sua conta)</Text>
        </View>
      ) : (
        <TextInput value={otherEmail} onChangeText={setOtherEmail} placeholder="E-mail da conta Google do celular" autoCapitalize="none" keyboardType="email-address" autoCorrect={false} style={input} placeholderTextColor={c.textSubtle} accessibilityLabel="E-mail da conta Google do celular" />
      )}
      {box(sameEmail, "É o e-mail da conta Google do meu celular Android", () => setSameEmail(!sameEmail))}
      <Text style={hint}>Se não for, desmarque e digite o e-mail certo.</Text>
      <Text style={label}>WhatsApp (obrigatório)</Text>
      <TextInput value={whatsapp} onChangeText={(t) => setWhatsapp(maskWhatsapp(t))} placeholder="(11) 90000-0000" keyboardType="phone-pad" style={input} placeholderTextColor={c.textSubtle} accessibilityLabel="WhatsApp" />
      <Text style={hint}>Vamos te avisar por aqui quando o app estiver disponível para você aceitar o convite de testador e instalar.</Text>
      <View style={{ backgroundColor: c.warningSoft, borderRadius: 10, padding: 10, marginVertical: 10 }}>
        <Text style={{ color: c.warning, fontSize: 13.5 }}>Para valer, mantenha o app instalado por 14 dias seguidos, sem desinstalar.</Text>
      </View>
      {box(consent, TESTER_CONSENT_TEXT + " Posso pedir a exclusão quando quiser.", () => setConsent(!consent))}
      {error && <Text style={{ color: c.negative, fontSize: 13 }}>{error}</Text>}
      <Button label={current ? "Atualizar meus dados" : "Quero ser testador"} onPress={submit} disabled={!valid || busy} />
      {current && <Button label="Sair da lista de testadores" kind="link" onPress={leave} disabled={busy} />}
    </Sheet>
  );
}
