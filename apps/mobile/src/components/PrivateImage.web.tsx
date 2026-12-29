import { useEffect, useRef, useState } from "react";
import { Image, View } from "react-native";
import type { PrivateImageProps } from "./PrivateImage";

/** Versão web: a tag <img> não envia cabeçalhos, então a foto é baixada com o token e mostrada a partir da memória. */
export function PrivateImage({ uri, token, ...rest }: PrivateImageProps) {
  const [local, setLocal] = useState<string | null>(null);
  const onError = useRef(rest.onError);
  onError.current = rest.onError;
  useEffect(() => {
    let url: string | null = null;
    const ctrl = new AbortController();
    setLocal(null);
    fetch(uri, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: ctrl.signal })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => {
        if (ctrl.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setLocal(url);
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) onError.current?.({ nativeEvent: { error: e } } as never);
      });
    return () => {
      ctrl.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [uri, token]);
  if (!local) return <View style={rest.style as object} />;
  return <Image {...rest} source={{ uri: local }} />;
}
