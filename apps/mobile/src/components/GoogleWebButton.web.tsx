import { useEffect, useRef } from "react";
import { GOOGLE_WEB_CLIENT_ID } from "../config";

type GoogleId = {
  initialize: (o: { client_id: string; callback: (r: { credential?: string }) => void }) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
};
const SCRIPT = "https://accounts.google.com/gsi/client";

function loadScript(): Promise<void> {
  const w = globalThis as { google?: { accounts?: { id?: GoogleId } } };
  if (w.google?.accounts?.id) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    const el = existing ?? Object.assign(document.createElement("script"), { src: SCRIPT, async: true });
    el.addEventListener("load", () => resolve());
    el.addEventListener("error", () => reject(new Error("Não foi possível carregar o login do Google.")));
    if (!existing) document.head.appendChild(el);
  });
}

/** Botão oficial "Fazer login com o Google" (Google Identity Services); entrega o ID token. */
export function GoogleWebButton({ onCredential }: { onCredential: (idToken: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;

  useEffect(() => {
    let cancelled = false;
    void loadScript().then(() => {
      const id = (globalThis as unknown as { google: { accounts: { id: GoogleId } } }).google.accounts.id;
      if (cancelled || !host.current) return;
      id.initialize({
        client_id: GOOGLE_WEB_CLIENT_ID,
        callback: (r) => r.credential && callback.current(r.credential),
      });
      id.renderButton(host.current, { type: "standard", theme: "outline", size: "large", text: "signin_with", locale: "pt-BR", width: 280 });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return <div ref={host} style={{ display: "flex", justifyContent: "center", minHeight: 44 }} />;
}
