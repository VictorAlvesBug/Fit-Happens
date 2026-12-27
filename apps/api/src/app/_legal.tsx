import type { ReactNode } from "react";

/**
 * Dados de quem responde pelo app. PREENCHER antes de publicar na loja:
 * as páginas /privacidade, /termos e /excluir-conta mostram estes valores.
 */
export const LEGAL = {
  responsavel: "[PREENCHER: nome ou razão social de quem responde pelo app]",
  email: "[PREENCHER: e-mail de contato]",
  atualizadoEm: "27/12/2026",
};

const faltando = (v: string) => v.startsWith("[PREENCHER");

export function Doc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", lineHeight: 1.6, color: "#18181b" }}>
      <h1 style={{ marginBottom: 4 }}>{title}</h1>
      <p style={{ color: "#52525b", marginTop: 0 }}>Fit Happens · atualizado em {LEGAL.atualizadoEm}</p>
      {children}
      <hr style={{ margin: "32px 0 12px", border: 0, borderTop: "1px solid #e4e4e7" }} />
      <p style={{ color: "#52525b", fontSize: 14 }}>
        <a href="/privacidade">Privacidade</a> · <a href="/termos">Termos de uso</a> · <a href="/excluir-conta">Excluir conta</a>
      </p>
    </main>
  );
}

/** Texto do contato; destacado enquanto ainda não foi preenchido. */
export function Contato({ campo }: { campo: "responsavel" | "email" }) {
  const v = LEGAL[campo];
  return faltando(v) ? <mark>{v}</mark> : campo === "email" ? <a href={`mailto:${v}`}>{v}</a> : <>{v}</>;
}
