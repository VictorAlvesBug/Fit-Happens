import { Image, type ImageStyle, type StyleProp } from "react-native";
import { useAuth } from "@/auth";
import { photoUrl } from "@/body";

/** Foto de um registro corporal, lida pela API com o token do usuário (a foto é privada). */
export function BodyPhoto({ id, localUri, style, contain }: { id?: string; localUri?: string; style: StyleProp<ImageStyle>; contain?: boolean }) {
  const { token } = useAuth();
  const source = localUri ? { uri: localUri } : { uri: photoUrl(id!), headers: token ? { Authorization: `Bearer ${token}` } : undefined };
  return <Image source={source} style={style} resizeMode={contain ? "contain" : "cover"} accessibilityIgnoresInvertColors />;
}
