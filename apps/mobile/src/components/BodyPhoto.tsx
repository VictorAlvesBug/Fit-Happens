import { Image, type ImageStyle, type StyleProp } from "react-native";
import { useAuth } from "@/auth";
import { photoUrl } from "@/body";
import { PrivateImage } from "./PrivateImage";

/** Foto de um registro corporal, lida pela API com o token do usuário (a foto é privada). */
export function BodyPhoto({ id, localUri, style, contain }: { id?: string; localUri?: string; style: StyleProp<ImageStyle>; contain?: boolean }) {
  const { token } = useAuth();
  const props = { style, resizeMode: contain ? "contain" : "cover", accessibilityIgnoresInvertColors: true } as const;
  return localUri ? <Image {...props} source={{ uri: localUri }} /> : <PrivateImage {...props} uri={photoUrl(id!)} token={token} />;
}
