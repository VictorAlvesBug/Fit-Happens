import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { setGoogleKeysForTests } from "./lib/auth.ts";

export const TEST_CLIENT_ID = "test-client.apps.googleusercontent.com";

/**
 * Substitui as chaves públicas do Google por um par gerado na hora e devolve
 * uma função que emite ID tokens "do Google" assinados com ele.
 */
export async function fakeGoogle() {
  process.env.GOOGLE_WEB_CLIENT_ID = `outro-client,${TEST_CLIENT_ID}`;
  process.env.JWT_SECRET ??= "segredo-de-teste-com-mais-de-32-caracteres";
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "teste", alg: "RS256" };
  setGoogleKeysForTests(createLocalJWKSet({ keys: [jwk] }));

  return (claims: JWTPayload & { email?: string; email_verified?: boolean; name?: string } = {}, options: { issuer?: string; audience?: string; expiresIn?: string } = {}) =>
    new SignJWT({ email: "pessoa@example.com", email_verified: true, name: "Pessoa Teste", ...claims })
      .setProtectedHeader({ alg: "RS256", kid: "teste" })
      .setSubject(String(claims.sub ?? "google-123"))
      .setIssuer(options.issuer ?? "https://accounts.google.com")
      .setAudience(options.audience ?? TEST_CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime(options.expiresIn ?? "1h")
      .sign(privateKey);
}
