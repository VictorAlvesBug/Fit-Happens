import { Text, View } from "react-native";
import { Logo } from "@/components/Logo";
import { useAppUpdate, installedBuild } from "@/appUpdate";
import { usePalette } from "@/theme";
import { Button } from "@/ui";

/** Tela cheia no lugar do app quando o build instalado é menor que o mínimo: só libera depois de atualizar. */
export function UpdateRequired() {
  const c = usePalette();
  const { start, failed } = useAppUpdate();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 28, gap: 10, backgroundColor: c.background }}>
      <Logo size={72} color={c.primary} />
      <Text style={{ fontSize: 20, fontWeight: "700", color: c.text, textAlign: "center", marginTop: 6 }}>Atualize para continuar</Text>
      <Text style={{ fontSize: 14, color: c.textMuted, textAlign: "center" }}>
        Esta versão do Fit Happens não funciona mais. Atualize para voltar a registrar seu dia. Seus dados estão guardados.
      </Text>
      <Text style={{ fontSize: 12, color: c.textSubtle, textAlign: "center" }}>{`Instalada: build ${installedBuild()}`}</Text>
      {failed && (
        <Text accessibilityRole="alert" style={{ fontSize: 13, color: c.negative, backgroundColor: c.negativeSoft, borderRadius: 10, padding: 10, textAlign: "center", alignSelf: "stretch" }}>
          Não foi possível atualizar agora. Verifique a conexão e tente de novo.
        </Text>
      )}
      <View style={{ alignSelf: "stretch", marginTop: 8 }}>
        <Button label={failed ? "Tentar de novo" : "Atualizar agora"} onPress={() => void start()} />
      </View>
    </View>
  );
}
