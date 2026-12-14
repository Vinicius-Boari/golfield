// Omni Z-API client: the linked-device (QR Code) WhatsApp session used for scheduled sends (server only).
// The account is on Omni Z-API (api.omni.z-api.io), not the classic api.z-api.io: calls authenticate with
// the workspace Secret Key as a Bearer token and address the channel by its id. Never log a credential.
import { classifySendResponse, type SendOutcome } from "./whatsapp-occurrence";

const API_URL = "https://api.omni.z-api.io/v1";
// Stable published address of this project, so the callbacks keep working after a rename.
const PUBLIC_BASE_URL = "https://project--de0b988d-c0ca-4dfe-9c66-311ad2414c07.lovable.app";
const SECRET_NAMES = ["ZAPI_INSTANCE_ID", "ZAPI_SECRET_KEY"] as const;
const WEBHOOK_EVENTS = ["MESSAGE_DELIVERY", "MESSAGE_STATUS", "CONNECTED", "DISCONNECTED"];

/** Names (never values) of the Z-API secrets still missing. */
export function zapiMissing(): string[] {
  return SECRET_NAMES.filter((name) => !process.env[name]?.trim());
}

export function zapiInstanceId() {
  return process.env["ZAPI_INSTANCE_ID"]?.trim() ?? null;
}

type Answer = { status: number | null; ok: boolean; json: unknown; text: string };

async function call(path: string, method: "GET" | "POST", body?: unknown, timeoutMs = 15_000): Promise<Answer> {
  const channel = process.env["ZAPI_INSTANCE_ID"]?.trim();
  const secretKey = process.env["ZAPI_SECRET_KEY"]?.trim();
  if (!channel || !secretKey) return { status: 0, ok: false, json: null, text: "" };
  try {
    const response = await fetch(`${API_URL}/channels/${encodeURIComponent(channel)}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    if (!response.ok) console.error(`Z-API ${method} ${path} failed [${response.status}]: ${text.slice(0, 500)}`);
    return { status: response.status, ok: response.ok, json, text };
  } catch (error) {
    console.error(`Z-API ${method} ${path} did not answer:`, error instanceof Error ? error.name : "error");
    return { status: null, ok: false, json: null, text: "" };
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function httpError(answer: Answer) {
  if (answer.status === null) return "Não foi possível falar com a Z-API Omni agora. Tente novamente em instantes.";
  if (answer.status === 401)
    return "A Z-API Omni recusou a Chave de API. Confira ZAPI_SECRET_KEY (Segurança → Credenciais da API no painel da Z-API Omni).";
  if (/ip_not_allowed/.test(answer.text))
    return "A Z-API Omni bloqueou este acesso pela Restrição de IP. Remova a restrição em Segurança, no painel da Z-API Omni.";
  if (answer.status === 404) return "A Z-API Omni não encontrou este canal. Confira ZAPI_INSTANCE_ID.";
  if (/NEED_SIGN_ZAPI/.test(answer.text))
    return "Este canal está sem assinatura ativa na Z-API Omni. Ative a assinatura no painel da Z-API Omni e tente de novo.";
  if (/channel_type_not_enabled|IS_NOT_Z_API_WHATSAPP_CHANNEL/.test(answer.text))
    return "Este canal da Z-API Omni não é do tipo WhatsApp Web (QR Code). Crie um canal WhatsApp Web no painel da Z-API Omni.";
  return `A Z-API Omni respondeu com erro (${answer.status}). Confira o canal no painel da Z-API Omni.`;
}

export type ZapiStatus = { connected: boolean; smartphoneConnected: boolean; error: string | null };

/** `error` is set only when the session state could not be read at all. */
export async function zapiStatus(): Promise<ZapiStatus> {
  const answer = await call("/zapi/status", "GET");
  if (!answer.ok) return { connected: false, smartphoneConnected: false, error: httpError(answer) };
  const data = record(answer.json);
  return {
    connected: data["connected"] === true,
    smartphoneConnected: data["smartphoneConnected"] === true,
    error: null,
  };
}

/** Number linked to the channel, so the panel shows which WhatsApp sends the messages. */
async function zapiLinkedPhone(): Promise<string | null> {
  const answer = await call("/zapi/device", "GET");
  const phone = record(answer.json)["phone"];
  return answer.ok && typeof phone === "string" && /^\d{10,15}$/.test(phone) ? phone : null;
}

/** A disconnected channel refuses the send (422 CHANNEL_DISCONNECTED) instead of queueing it. */
export async function zapiSendText(phone: string, message: string): Promise<SendOutcome> {
  const answer = await call(
    "/send-text",
    "POST",
    { recipient: { identifier: phone }, content: { type: "TEXT", body: { message } } },
    20_000,
  );
  return classifySendResponse(answer.status, answer.json, answer.text);
}

// ---- Callbacks: Z-API does not sign them, so the address itself carries a key derived from a server secret.

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function zapiWebhookKey() {
  const secret = process.env["ZAPI_WEBHOOK_SECRET"];
  return secret ? sha256Hex(`zapi-webhook:${secret}`) : null;
}

export async function sameSecret(a: string, b: string) {
  const [x, y] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return difference === 0;
}

export async function eventFingerprint(raw: string) {
  return `zapi:${await sha256Hex(raw)}`;
}

// ---- Panel operations (caller already verified by the dashboard session)

export async function deviceState() {
  const missing = zapiMissing();
  if (missing.length)
    return { configured: false as const, missing, connected: false, smartphoneConnected: false, error: null, phone: null };
  const status = await zapiStatus();
  return { configured: true as const, missing, ...status, phone: status.connected ? await zapiLinkedPhone() : null };
}

/** Registers this app's callback address on the channel once (delivery, status and connection events). */
export async function prepareDevice() {
  if (zapiMissing().length) return { configured: false, callbacks: false };
  const key = await zapiWebhookKey();
  if (!key) return { configured: true, callbacks: false };
  const url = `${PUBLIC_BASE_URL}/api/public/whatsapp/zapi/${key}`;
  const existing = await call("/webhooks", "GET");
  if (!existing.ok) return { configured: true, callbacks: false };
  const hooks = Array.isArray(existing.json) ? existing.json : [];
  if (hooks.some((hook) => record(hook)["url"] === url && record(hook)["status"] !== "DISABLED"))
    return { configured: true, callbacks: true };
  const created = await call("/webhooks", "POST", {
    url,
    name: "GolField painel",
    events: WEBHOOK_EVENTS,
    payloadFormat: "Z_API",
  });
  return { configured: true, callbacks: created.ok };
}

export async function deviceQr() {
  const empty = { connected: false, qr: null as string | null, needsPasskey: false, error: null as string | null };
  if (zapiMissing().length) return { ...empty, error: "Configuração pendente." };
  const status = await zapiStatus();
  if (status.error) return { ...empty, error: status.error };
  if (status.connected) return { ...empty, connected: true };
  const answer = await call("/zapi/qr-code/image", "GET", undefined, 20_000);
  if (!answer.ok) return { ...empty, error: httpError(answer) };
  const data = record(answer.json);
  if (data["connected"] === true) return { ...empty, connected: true };
  if (data["challenge"]) return { ...empty, needsPasskey: true };
  const raw = data["qrcode"] ?? data["value"];
  const value = typeof raw === "string" && /^[A-Za-z0-9+/=]+$/.test(raw) ? `data:image/png;base64,${raw}` : raw;
  if (typeof value === "string" && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value))
    return { ...empty, qr: value };
  return { ...empty, error: "A Z-API Omni não devolveu um QR Code. Tente gerar um novo em instantes." };
}
