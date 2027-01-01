import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { FEEDBACK_LABEL, FEEDBACK_TYPES, type FeedbackType } from "@fit-happens/shared";
import { isNetworkError } from "@/api";
import { useAuth } from "@/auth";
import { pickPhoto } from "@/body";
import { BodyPhoto } from "@/components/BodyPhoto";
import { EnlargeablePhoto } from "@/components/PhotoViewer";
import { TextInput } from "@/components/TextInput";
import { FEEDBACK_MAX_CHARS, FEEDBACK_MAX_PHOTOS, flushOutbox, saveOutbox, sendFeedback } from "@/feedback";
import { usePalette } from "@/theme";
import { useDiscardGuard } from "@/useDiscardGuard";
import { anchorFromEvent, Button, Chip, Icon, Sheet, useToast, type Anchor } from "@/ui";

type Phase = "form" | "sending" | "sent" | "queued";

export default function FeedbackScreen() {
  const c = usePalette();
  const toast = useToast();
  const { user, token } = useAuth();
  const [type, setType] = useState<FeedbackType>("suggestion");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [phase, setPhase] = useState<Phase>("form");
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerAnchor, setPickerAnchor] = useState<Anchor | null>(null);
  const [progress, setProgress] = useState(0);

  // Uma mensagem guardada por falta de internet é enviada assim que a tela abre com conexão.
  useEffect(() => {
    if (user) void flushOutbox(user._id, token);
  }, [user, token]);

  const dirty = phase === "form" && (text.trim().length > 0 || photos.length > 0);
  const allowLeaving = useDiscardGuard(dirty);
  // "Voltar aos Ajustes": libera a saída (a mensagem já foi enviada) e volta de fato.
  const leave = () => {
    allowLeaving();
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/ajustes");
  };
  const count = [...text].length;
  const full = count >= FEEDBACK_MAX_CHARS;
  const canSend = text.trim().length > 0 && phase === "form";

  const add = async (source: "camera" | "library") => {
    setPickerOpen(false);
    try {
      const uri = await pickPhoto(source);
      if (uri) setPhotos((p) => (p.length < FEEDBACK_MAX_PHOTOS ? [...p, uri] : p));
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : "Não foi possível abrir a foto.", kind: "error" });
    }
  };

  const submit = async () => {
    if (!canSend) return;
    setError(null);
    setPhase("sending");
    setProgress(0.4);
    const draft = { type, text: text.trim(), photos };
    try {
      await sendFeedback(draft, token);
      setProgress(1);
      setPhase("sent");
    } catch (e) {
      if (isNetworkError(e)) {
        setOffline(true);
        setPhase("form");
      } else {
        setError(e instanceof Error ? e.message : "Não foi possível enviar. Tente de novo.");
        setPhase("form");
      }
    }
  };

  const queue = async () => {
    if (!user || !canSend) return;
    await saveOutbox(user._id, { type, text: text.trim(), photos });
    setPhase("queued");
  };

  if (phase === "sent" || phase === "queued") {
    const sent = phase === "sent";
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: c.positiveSoft, alignItems: "center", justifyContent: "center" }}>
          <Icon name="check" size={32} color={c.positive} strokeWidth={3} />
        </View>
        <Text style={{ fontSize: 20, fontWeight: "700", color: c.text }}>{sent ? "Recebemos, obrigado!" : "Guardado neste aparelho"}</Text>
        <Text style={{ fontSize: 14, color: c.textMuted, textAlign: "center", lineHeight: 21 }}>
          {sent
            ? "Cada mensagem é lida. Se você deixou um problema, a gente investiga. Acompanhe em Ajustes › Notificações."
            : "Sem conexão agora. A mensagem é enviada sozinha quando a internet voltar e você abrir o app."}
        </Text>
        <View style={{ alignSelf: "stretch", gap: 8, marginTop: 8 }}>
          <Button label="Voltar aos Ajustes" onPress={leave} />
          <Button
            label="Enviar outro"
            kind="secondary"
            onPress={() => {
              setText("");
              setPhotos([]);
              setType("suggestion");
              setOffline(false);
              setPhase("form");
            }}
          />
        </View>
      </View>
    );
  }

  const sending = phase === "sending";
  return (
    <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
      {offline && (
        <View style={{ backgroundColor: c.warningSoft, borderWidth: 1, borderColor: c.warning, borderRadius: 12, padding: 12 }}>
          <Text style={{ fontSize: 13, color: c.text }}>Sem conexão. Sua mensagem pode ficar guardada neste aparelho e ser enviada quando a internet voltar.</Text>
        </View>
      )}

      <Text style={{ fontSize: 13, fontWeight: "700", color: c.text }}>O que você quer enviar?</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {FEEDBACK_TYPES.map((t) => (
          <Chip key={t} label={FEEDBACK_LABEL[t]} selected={type === t} onPress={() => setType(t)} />
        ))}
      </View>

      <Text style={{ fontSize: 13, fontWeight: "700", color: c.text }}>Sua mensagem</Text>
      <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: full ? c.negative : c.borderStrong, borderRadius: 12, padding: 12, minHeight: 170, gap: 8 }}>
        <TextInput
          value={text}
          onChangeText={(t) => setText([...t].slice(0, FEEDBACK_MAX_CHARS).join(""))}
          multiline
          textAlignVertical="top"
          editable={!sending}
          placeholder="Conte o que aconteceu ou o que você gostaria de ver no app…"
          placeholderTextColor={c.textSubtle}
          accessibilityLabel="Mensagem do feedback"
          style={{ flex: 1, minHeight: 120, fontSize: 15, lineHeight: 22, color: c.text }}
        />
        <Text style={{ alignSelf: "flex-end", fontSize: 12, color: full ? c.negative : c.textMuted }}>
          {count.toLocaleString("pt-BR")} / {FEEDBACK_MAX_CHARS.toLocaleString("pt-BR")}
        </Text>
      </View>
      {full && <Text style={{ fontSize: 12, color: c.negative }}>Limite de 4.000 caracteres atingido.</Text>}

      <Text style={{ fontSize: 13, fontWeight: "700", color: c.text }}>
        Fotos <Text style={{ fontWeight: "400", color: c.textMuted, fontSize: 12 }}>(opcional, até {FEEDBACK_MAX_PHOTOS})</Text>
      </Text>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {photos.map((uri) => (
          <View key={uri} style={{ width: 84, height: 84 }}>
            <EnlargeablePhoto uri={uri} label="Foto anexada"><BodyPhoto localUri={uri} style={{ width: 84, height: 84, borderRadius: 12 }} /></EnlargeablePhoto>
            <Pressable
              onPress={() => setPhotos((p) => p.filter((x) => x !== uri))}
              disabled={sending}
              accessibilityRole="button"
              accessibilityLabel="Remover foto"
              hitSlop={8}
              style={{ position: "absolute", top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: c.text, alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="close" size={14} color={c.surface} strokeWidth={2.6} />
            </Pressable>
          </View>
        ))}
        {photos.length < FEEDBACK_MAX_PHOTOS && (
          <Pressable
            onPress={(e) => {
              setPickerAnchor(anchorFromEvent(e));
              setPickerOpen(true);
            }}
            disabled={sending}
            accessibilityRole="button"
            accessibilityLabel="Adicionar foto"
            style={{ width: 84, height: 84, borderRadius: 12, borderWidth: 2, borderStyle: "dashed", borderColor: c.borderStrong, alignItems: "center", justifyContent: "center", gap: 2 }}
          >
            <Icon name="camera" size={24} color={c.textMuted} />
            <Text style={{ fontSize: 11, color: c.textMuted }}>Adicionar</Text>
          </Pressable>
        )}
      </View>
      {photos.length === FEEDBACK_MAX_PHOTOS && <Text style={{ fontSize: 12, color: c.textMuted }}>3 de 3 fotos. Remova uma para adicionar outra.</Text>}

      {error && <Text style={{ fontSize: 13, color: c.negative }}>{error}</Text>}

      {sending ? (
        <View style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 14, gap: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: c.text }}>Enviando…</Text>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: c.border }}>
            <View style={{ width: `${Math.round(progress * 100)}%`, height: 8, borderRadius: 4, backgroundColor: c.primary }} />
          </View>
        </View>
      ) : offline ? (
        <Button label="Guardar para enviar depois" onPress={queue} disabled={!canSend} />
      ) : (
        <Button label="Enviar" onPress={submit} disabled={!canSend} />
      )}
      {offline && !sending && <Button label="Tentar enviar agora" kind="secondary" onPress={submit} disabled={!canSend} />}
      <Text style={{ fontSize: 12, color: c.textMuted, textAlign: "center" }}>
        O envio leva junto a versão do app e do aparelho, para ajudar a achar o problema. Nada mais.
      </Text>

      <Sheet visible={pickerOpen} onClose={() => setPickerOpen(false)} anchor={pickerAnchor} title="Adicionar foto">
        <View style={{ gap: 8 }}>
          <Button label="Tirar foto" onPress={() => add("camera")} />
          <Button label="Escolher da galeria" kind="secondary" onPress={() => add("library")} />
        </View>
      </Sheet>
    </ScrollView>
  );
}
