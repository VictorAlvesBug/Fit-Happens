import { useCallback } from "react";
import { Platform, Pressable, type GestureResponderEvent, type PressableProps, type View } from "react-native";
import { Link, router, type Href } from "expo-router";

type Props = Omit<PressableProps, "onPress"> & {
  /** Endereço da tela. Sem ele, o componente é um Pressable comum (use `onPress`). */
  href?: Href;
  /** Só vale sem `href`. */
  onPress?: PressableProps["onPress"];
  /** Padrão: empilha a tela. Com `push={false}` só navega (o menu lateral, que troca de área sem empilhar). */
  push?: boolean;
  /** Roda antes de navegar no toque/clique normal (ex.: guardar um rascunho). Não roda ao abrir em outra aba. */
  before?: () => void | Promise<void>;
};

/** Clique simples com o botão principal, sem Ctrl/Cmd/Shift/Alt: os outros ficam para o navegador (nova aba, nova janela...). */
function isPlainClick(e: GestureResponderEvent): boolean {
  const n = e as unknown as { button?: number; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean };
  return !(n.ctrlKey || n.metaKey || n.shiftKey || n.altKey) && (n.button == null || n.button === 0);
}

/**
 * Botão que leva a uma tela com endereço próprio. Na web vira um link de verdade (`<a href>`):
 * o clique normal navega dentro do app e o botão do meio, Ctrl/Cmd+clique e o menu
 * "abrir em nova aba" do navegador abrem a tela em outra aba. No celular só chama o roteador.
 */
export function NavPressable({ href, onPress, push = true, before, ...rest }: Props) {
  const go = useCallback(async () => {
    if (href === undefined) return;
    if (before) await before();
    if (push) router.push(href);
    else router.navigate(href);
  }, [href, push, before]);
  // Um link não deve ser arrastado como atalho: o arraste das listas reordenáveis é nosso.
  const ref = useCallback((node: View | null) => {
    (node as unknown as HTMLElement | null)?.setAttribute?.("draggable", "false");
  }, []);

  if (href === undefined) return <Pressable onPress={onPress} {...rest} />;
  if (Platform.OS !== "web") return <Pressable {...rest} onPress={() => void go()} />;
  const url = Link.resolveHref(href);
  const webProps = { href: url, role: "link" } as object;
  return (
    <Pressable
      {...rest}
      {...webProps}
      ref={ref}
      onPress={(e) => {
        if (!isPlainClick(e)) return;
        e.preventDefault?.();
        void go();
      }}
    />
  );
}
