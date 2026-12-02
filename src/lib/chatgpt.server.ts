// Sign in with ChatGPT (OpenAI's documented dynamic-client flow for personal/OSS hosts).
// Tokens stay server-side, encrypted at rest; the browser never sees them.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { CHATGPT_PLAN_SCOPE, PAUSED_MESSAGE, requireChatInferenceBilling } from "./chat-billing-policy";

const AUTH_BASE = "https://auth.openai.com";
const AUTHORIZE_URL = `${AUTH_BASE}/api/accounts/authorize`;
const TOKEN_URL = `${AUTH_BASE}/api/accounts/oauth/token`;
const RESOURCE = "https://api.openai.com/v1";
const REDIRECT_URI = "http://127.0.0.1:1455/auth/callback";
const DYNAMIC_CLIENT = "dynamic_agent_client";
const SCOPES = `openid profile email offline_access resource.invoke ${CHATGPT_PLAN_SCOPE}`;

type ConnectionRow = {
  user_id: string;
  host_id: string;
  client_id: string | null;
  subject: string | null;
  email: string | null;
  scopes: string[];
  access_token_ciphertext: string | null;
  refresh_token_ciphertext: string | null;
  id_token_ciphertext: string | null;
  access_expires_at: string | null;
  model: string | null;
};

async function db(): Promise<SupabaseClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

// ---------- encryption ----------
let cachedKey: Promise<CryptoKey> | null = null;
function key() {
  if (!cachedKey) {
    const secret = process.env["CHATGPT_TOKEN_SECRET"];
    if (!secret) throw new Error("A proteção da conexão ChatGPT não está configurada.");
    cachedKey = crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(secret))
      .then((raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]));
  }
  return cachedKey;
}
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const b64url = (bytes: Uint8Array) => b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function encrypt(text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), new TextEncoder().encode(text)));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64(out);
}
async function decrypt(stored: string) {
  const buf = unb64(stored);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(0, 12) }, await key(), buf.subarray(12));
  return new TextDecoder().decode(plain);
}
const randomToken = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));

// ---------- OIDC ----------
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let revocationEndpoint: string | null = null;
async function discovery() {
  if (!jwks) {
    const res = await fetch(`${AUTH_BASE}/.well-known/openid-configuration`);
    if (!res.ok) throw new Error("Não foi possível falar com a OpenAI agora.");
    const doc = (await res.json()) as { jwks_uri: string; revocation_endpoint?: string };
    jwks = createRemoteJWKSet(new URL(doc.jwks_uri));
    revocationEndpoint = doc.revocation_endpoint ?? null;
  }
  return { jwks, revocationEndpoint };
}

async function getRow(userId: string) {
  const { data, error } = await (await db())
    .from("chatgpt_connections")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Não foi possível ler a conexão ChatGPT.");
  return data as ConnectionRow | null;
}

export async function chatgptStatus(userId: string) {
  let row = await getRow(userId);
  const connected = !!row?.refresh_token_ciphertext;
  if (connected && !/luna/i.test(row?.model ?? "")) {
    try {
      await getChatgptAccess(userId);
      row = await getRow(userId);
    } catch (e) {
      console.error("ChatGPT model refresh failed", e instanceof Error ? e.message : e);
    }
  }
  return {
    connected,
    email: connected ? row?.email ?? null : null,
    planUsage: connected && !!row?.scopes.includes(CHATGPT_PLAN_SCOPE),
    model: connected ? row?.model ?? null : null,
  };
}

export async function startChatgptConnect(userId: string) {
  const client = await db();
  let row = await getRow(userId);
  if (!row) {
    const hostId = `urn:uuid:${crypto.randomUUID()}`;
    const { error } = await client.from("chatgpt_connections").insert({ user_id: userId, host_id: hostId });
    if (error) throw new Error("Não foi possível preparar a conexão.");
    row = (await getRow(userId))!;
  }
  const verifier = randomToken(48);
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const state = randomToken();
  const nonce = randomToken();
  const clientId = row.client_id ?? DYNAMIC_CLIENT;
  await client.from("chatgpt_oauth_attempts").delete().eq("user_id", userId);
  const { error } = await client.from("chatgpt_oauth_attempts").insert({
    state,
    user_id: userId,
    client_id: clientId,
    verifier_ciphertext: await encrypt(verifier),
    nonce,
    redirect_uri: REDIRECT_URI,
    expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
  });
  if (error) throw new Error("Não foi possível iniciar o login.");
  const params = new URLSearchParams({
    client_id: clientId,
    ext_agent_host_id: row.host_id,
    response_type: "code",
    redirect_uri: REDIRECT_URI,
    scope: SCOPES,
    resource: RESOURCE,
    state,
    nonce,
    code_challenge_method: "S256",
    code_challenge: challenge,
  });
  if (clientId === DYNAMIC_CLIENT) params.set("agent_name_hint", "GolField");
  else if (row.email) params.set("login_hint", row.email);
  return { authorizationUrl: `${AUTHORIZE_URL}?${params.toString()}` };
}

type TokenResponse = {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in: number;
  scope?: string;
};

export async function completeChatgptConnect(userId: string, callbackUrl: string) {
  let url: URL;
  try {
    url = new URL(callbackUrl.trim());
  } catch {
    throw new Error("Cole o endereço completo da página que abriu após o login (começa com http://127.0.0.1).");
  }
  const state = url.searchParams.get("state");
  if (!state) throw new Error("O endereço colado não contém o retorno do login. Copie a barra de endereços inteira.");
  const client = await db();
  const { data: attempt } = await client
    .from("chatgpt_oauth_attempts")
    .select("*")
    .eq("state", state)
    .eq("user_id", userId)
    .maybeSingle();
  if (!attempt) throw new Error("Este login não corresponde à tentativa atual. Clique em Conectar novamente.");
  await client.from("chatgpt_oauth_attempts").delete().eq("state", state);
  if (new Date(attempt.expires_at as string).getTime() < Date.now())
    throw new Error("O login expirou. Clique em Conectar novamente.");
  const oauthError = url.searchParams.get("error");
  if (oauthError === "access_denied")
    throw new Error("A autorização foi recusada na OpenAI. Nada foi conectado.");
  if (oauthError) throw new Error("A OpenAI não concluiu o login. Tente novamente.");
  const code = url.searchParams.get("code");
  if (!code) throw new Error("O retorno do login não trouxe o código de autorização.");

  const pendingClient = attempt.client_id as string;
  const returnedClient = url.searchParams.get("client_id");
  let clientId = pendingClient;
  if (pendingClient === DYNAMIC_CLIENT) {
    if (!returnedClient || returnedClient === DYNAMIC_CLIENT)
      throw new Error("A OpenAI não concluiu o registro do GolField. Tente novamente.");
    clientId = returnedClient;
  } else if (returnedClient && returnedClient !== pendingClient) {
    throw new Error("O retorno pertence a outro registro. Clique em Conectar novamente.");
  }

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      code,
      code_verifier: await decrypt(attempt.verifier_ciphertext as string),
      redirect_uri: attempt.redirect_uri as string,
      resource: RESOURCE,
    }),
  });
  if (!res.ok) {
    console.error("ChatGPT token exchange failed", res.status, (await res.text()).slice(0, 300));
    throw new Error("A OpenAI recusou a troca do código. Clique em Conectar e tente de novo.");
  }
  const tokens = (await res.json()) as TokenResponse;
  if (!tokens.id_token || !tokens.refresh_token)
    throw new Error("A OpenAI não devolveu a autorização completa. Tente novamente.");
  const { payload } = await jwtVerify(tokens.id_token, (await discovery()).jwks, {
    issuer: AUTH_BASE,
    audience: clientId,
  });
  if (payload["nonce"] !== attempt.nonce) throw new Error("Falha na verificação do login. Tente novamente.");
  const row = await getRow(userId);
  if (row?.subject && row.client_id === clientId && row.subject !== payload.sub)
    throw new Error("Essa é outra conta ChatGPT. Desconecte a atual antes de trocar.");
  const scopes = (tokens.scope ?? "").split(/\s+/).filter(Boolean);
  const model = await pickModel(tokens.access_token).catch(() => null);
  const { error } = await client
    .from("chatgpt_connections")
    .update({
      client_id: clientId,
      subject: payload.sub ?? null,
      email: typeof payload["email"] === "string" ? payload["email"] : null,
      scopes,
      access_token_ciphertext: await encrypt(tokens.access_token),
      refresh_token_ciphertext: await encrypt(tokens.refresh_token),
      id_token_ciphertext: await encrypt(tokens.id_token),
      access_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
      model,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
  if (error) throw new Error("Não foi possível salvar a conexão.");
  if (!scopes.includes(CHATGPT_PLAN_SCOPE))
    throw new Error("Conta conectada, mas o uso das cotas do ChatGPT não foi autorizado. Conecte de novo e permita o uso do plano.");
  return chatgptStatus(userId);
}

async function pickModel(accessToken: string) {
  const res = await fetch(`${RESOURCE}/models`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) return null;
  const body = (await res.json()) as {
    models?: { slug?: string; id?: string; title?: string; display_name?: string; visibility?: string }[];
    data?: { slug?: string; id?: string; title?: string; display_name?: string; visibility?: string }[];
  };
  const models = (body.models ?? body.data ?? [])
    .map((m) => ({ ...m, key: m.slug ?? m.id ?? "", label: `${m.slug ?? ""} ${m.id ?? ""} ${m.title ?? ""} ${m.display_name ?? ""}` }))
    .filter((m) => m.key);
  console.log("ChatGPT available models", models.map((m) => m.key).join(", "));
  // Preferred model chosen by the user: GPT-6.0 Luna.
  const preferred = models.find((m) => /luna/i.test(m.label));
  return preferred?.key ?? models.find((m) => m.visibility === "list")?.key ?? models[0]?.key ?? null;
}

export async function disconnectChatgpt(userId: string) {
  const row = await getRow(userId);
  if (!row?.refresh_token_ciphertext) return { ...(await chatgptStatus(userId)), revoked: true };
  let revoked = false;
  try {
    const { revocationEndpoint: endpoint } = await discovery();
    if (endpoint && row.client_id) {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          token: await decrypt(row.refresh_token_ciphertext),
          token_type_hint: "refresh_token",
          client_id: row.client_id,
        }),
      });
      revoked = res.ok;
    }
  } catch {
    revoked = false;
  }
  await (await db())
    .from("chatgpt_connections")
    .update({
      access_token_ciphertext: null,
      refresh_token_ciphertext: null,
      id_token_ciphertext: null,
      access_expires_at: null,
      scopes: [],
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
  return { ...(await chatgptStatus(userId)), revoked };
}

export type ChatgptAccess = { accessToken: string; model: string };

export async function getChatgptAccess(userId: string): Promise<ChatgptAccess> {
  const row = await getRow(userId);
  requireChatInferenceBilling(
    row ? { hasTokens: !!row.refresh_token_ciphertext, scopes: row.scopes } : null,
  );
  let accessToken = await decrypt(row!.access_token_ciphertext!);
  const expires = row!.access_expires_at ? new Date(row!.access_expires_at).getTime() : 0;
  if (expires - 120_000 < Date.now()) {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: row!.client_id!,
        refresh_token: await decrypt(row!.refresh_token_ciphertext!),
        resource: RESOURCE,
      }),
    });
    if (!res.ok) {
      console.error("ChatGPT refresh failed", res.status);
      throw new Error("Sua conexão com a IA expirou. Conecte novamente em Configurações.");
    }
    const tokens = (await res.json()) as TokenResponse;
    accessToken = tokens.access_token;
    await (await db())
      .from("chatgpt_connections")
      .update({
        access_token_ciphertext: await encrypt(tokens.access_token),
        ...(tokens.refresh_token ? { refresh_token_ciphertext: await encrypt(tokens.refresh_token) } : {}),
        ...(tokens.scope ? { scopes: tokens.scope.split(/\s+/).filter(Boolean) } : {}),
        access_expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId);
  }
  let model = row!.model;
  if (!model || !/luna/i.test(model)) {
    model = (await pickModel(accessToken)) ?? model;
    if (!model) throw new Error("Nenhum modelo disponível na sua conta conectada.");
    await (await db()).from("chatgpt_connections").update({ model }).eq("user_id", userId);
  }
  return { accessToken, model };
}

export class ChatgptResponseError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export type ChatgptStreamEvent = { type: string; [key: string]: unknown };

/** Streams a Responses API request billed to the user's ChatGPT plan. */
export async function* streamChatgptResponse(
  access: ChatgptAccess,
  request: Record<string, unknown>,
  signal: AbortSignal,
): AsyncGenerator<ChatgptStreamEvent> {
  const res = await fetch(`${RESOURCE}/responses`, {
    method: "POST",
    signal,
    headers: { Authorization: `Bearer ${access.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...request, model: access.model, store: false, stream: true }),
  });
  if (!res.ok || !res.body) {
    const detail = (await res.text().catch(() => "")).slice(0, 400);
    console.error("ChatGPT responses error", res.status, detail);
    throw new ChatgptResponseError(
      res.status,
      res.status === 401
        ? "Sua conexão com a IA expirou. Conecte novamente em Configurações."
        : res.status === 429
          ? "O limite de uso da sua conta foi atingido agora. Tente mais tarde."
          : res.status === 403
            ? "A conexão da sua conta ainda não está liberada para o GolField."
            : "A GolField IA não conseguiu responder agora. Seu pedido foi salvo.",
    );
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let index: number;
    while ((index = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      const data = chunk
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      if (!data || data === "[DONE]") continue;
      const event = JSON.parse(data) as ChatgptStreamEvent;
      if (event.type === "response.failed" || event.type === "error") {
        console.error("ChatGPT stream failure", JSON.stringify(event).slice(0, 400));
        throw new ChatgptResponseError(500, "O ChatGPT não conseguiu concluir a resposta.");
      }
      yield event;
    }
  }
}

export { PAUSED_MESSAGE };
