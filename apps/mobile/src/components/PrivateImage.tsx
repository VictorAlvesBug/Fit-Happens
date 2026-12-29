import { Image, type ImageProps } from "react-native";

export interface PrivateImageProps extends Omit<ImageProps, "source"> {
  uri: string;
  token: string | null;
}

/** Imagem da API que só sai com o token do dono. Na web vale PrivateImage.web.tsx. */
export function PrivateImage({ uri, token, ...rest }: PrivateImageProps) {
  return <Image {...rest} source={{ uri, headers: token ? { Authorization: `Bearer ${token}` } : undefined }} />;
}
