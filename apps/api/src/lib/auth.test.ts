import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { SignJWT } from "jose";
import { fakeGoogle } from "../test-utils.ts";
import { googlePicture, requireUser, signSession, verifyGoogleIdToken, verifySession } from "./auth.ts";
import { HttpError } from "./http.ts";

let googleToken: Awaited<ReturnType<typeof fakeGoogle>>;
before(async () => {
  googleToken = await fakeGoogle();
});

const rejects401 = (p: Promise<unknown>) =>
  assert.rejects(p, (e: unknown) => e instanceof HttpError && e.status === 401);

describe("verifyGoogleIdToken", () => {
  test("aceita token válido e normaliza o e-mail", async () => {
    const identity = await verifyGoogleIdToken(await googleToken({ sub: "g-1", email: "Victor@Example.com", name: "Victor" }));
    assert.deepEqual(identity, { googleId: "g-1", email: "victor@example.com", name: "Victor" });
  });

  test("traz a foto da conta só quando é https do Google", async () => {
    const url = "https://lh3.googleusercontent.com/a/abc=s96-c";
    const identity = await verifyGoogleIdToken(await googleToken({ sub: "g-pic", email: "pic@example.com", name: "Pic", picture: url }));
    assert.equal(identity.picture, url);
    assert.equal(googlePicture("http://lh3.googleusercontent.com/a/abc"), undefined);
    assert.equal(googlePicture("https://exemplo.com/foto.png"), undefined);
    assert.equal(googlePicture("https://googleusercontent.com.exemplo.com/a"), undefined);
    assert.equal(googlePicture(42), undefined);
    assert.equal(googlePicture("https://lh3.googleusercontent.com/" + "a".repeat(600)), undefined);
  });

  test("aceita o emissor sem https", async () => {
    await verifyGoogleIdToken(await googleToken({}, { issuer: "accounts.google.com" }));
  });

  test("usa o começo do e-mail quando não há nome", async () => {
    const identity = await verifyGoogleIdToken(await googleToken({ name: undefined, email: "ana@example.com" }));
    assert.equal(identity.name, "ana");
  });

  test("rejeita outra audiência (token emitido para outro app)", async () => {
    await rejects401(verifyGoogleIdToken(await googleToken({}, { audience: "app-de-outra-pessoa" })));
  });

  test("rejeita emissor que não é o Google", async () => {
    await rejects401(verifyGoogleIdToken(await googleToken({}, { issuer: "https://evil.example.com" })));
  });

  test("rejeita token expirado", async () => {
    await rejects401(verifyGoogleIdToken(await googleToken({}, { expiresIn: "-1m" })));
  });

  test("rejeita e-mail não verificado", async () => {
    await rejects401(verifyGoogleIdToken(await googleToken({ email_verified: false })));
  });

  test("rejeita token assinado com outra chave", async () => {
    const forged = await new SignJWT({ email: "x@example.com", email_verified: true })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("g-1")
      .setIssuer("https://accounts.google.com")
      .setAudience("test-client.apps.googleusercontent.com")
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("chave-falsa-chave-falsa-chave-falsa"));
    await rejects401(verifyGoogleIdToken(forged));
  });

  test("rejeita lixo", async () => {
    await rejects401(verifyGoogleIdToken("nao-e-um-jwt"));
  });
});

describe("sessão", () => {
  test("ida e volta", async () => {
    assert.equal(await verifySession(await signSession("user-1")), "user-1");
  });

  test("rejeita token adulterado", async () => {
    const token = await signSession("user-1");
    const [h, , s] = token.split(".");
    const payload = Buffer.from(JSON.stringify({ sub: "admin", iss: "fit-happens" })).toString("base64url");
    await rejects401(verifySession(`${h}.${payload}.${s}`));
  });

  test("requireUser exige Bearer", async () => {
    await rejects401(requireUser(new Request("http://x/api/me")));
    await rejects401(requireUser(new Request("http://x/api/me", { headers: { authorization: "Basic abc" } })));
    const token = await signSession("user-2");
    assert.equal(await requireUser(new Request("http://x/api/me", { headers: { authorization: `Bearer ${token}` } })), "user-2");
  });

  test("recusa JWT_SECRET curto", async () => {
    const original = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "curto";
    try {
      await assert.rejects(signSession("u"), /JWT_SECRET/);
    } finally {
      process.env.JWT_SECRET = original;
    }
  });
});
