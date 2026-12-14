// Z-API client: the linked-device (QR Code) WhatsApp session used for scheduled sends (server only).
// The instance id, instance token and Client-Token never leave the server; never log a request URL.
import { classifySendResponse, type SendOutcome } from "./whatsapp-occurrence";

const API_URL = "https://api.z-api.io";
// Stable published address of this project, so the callbacks keep working after a rename.
const PUBLIC_BASE_URL = "https://project--de0b988d-c0ca-4dfe-9c66-311ad2414c07.lovable.app";
const SECRET_NAMES = ["ZAPI_INSTANCE_ID", "ZAPI_INSTANCE_TOKEN", "ZAPI_CLIENT_TOKEN"] as const;

/** Names (never values) of the Z-API secrets still missing. */
export function zapiMissing(): string[] {
  return SECRET_NAMES.filter((name) => !process.env[name]?.trim());
}

export function zapiInstanceId() {
  return process.env["ZAPI_INSTANCE_ID"]?.trim() ?? null;
}

type Answer = { status: number | null; ok: boolean; json: unknown; text: string };

async function call(path: string, method: "GET" | "POST" | "PUT", body?: unknown, timeoutMs = 15_000): Promise<Answer> {
  const instance = process.env["ZAPI_INSTANCE_ID"]?.trim();
  const token = process.env["ZAPI_INSTANCE_TOKEN"]?.trim();
  const clientToken = process.env["ZAPI_CLIENT_TOKEN"]?.trim();
  if (!instance || !token || !clientToken) return { status: 0, ok: false, json: null, text: "" };
  const url = `${API_URL}/instances/${encodeURIComponent(instance)}/token/${encodeURIComponent(token)}${path}`;
  try {
    const response = await fetch(url, {
      method,
      headers: {
        "Client-Token": clientToken,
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
  if (answer.status === null) return "Não foi possível falar com a Z-API agora. Tente novamente em instantes.";
  if (answer.status === 401 || answer.status === 403 || /null not allowed|client-token/i.test(answer.text))
    return "A Z-API recusou as credenciais. Confira o Token de segurança da conta (ZAPI_CLIENT_TOKEN) e se ele está ativado no painel da Z-API.";
  if (/instance not found|not found/i.test(answer.text) || answer.status === 404)
    return "A Z-API não encontrou esta instância. Confira ZAPI_INSTANCE_ID e ZAPI_INSTANCE_TOKEN.";
  return `A Z-API respondeu com erro (${answer.status}). Confira a instância no painel da Z-API.`;
}

export type ZapiStatus = { connected: boolean; smartphoneConnected: boolean; error: string | null };

/** `error` is set only when the session state could not be read at all. */
export async function zapiStatus(): Promise<ZapiStatus> {
  const answer = await call("/status", "GET");
  if (!answer.ok) return { connected: false, smartphoneConnected: false, error: httpError(answer) };
  const data = record(answer.json);
  return {
    connected: data["connected"] === true,
    smartphoneConnected: data["smartphoneConnected"] === true,
    error: null,
  };
}

export async function zapiSendText(phone: string, message: string): Promise<SendOutcome> {
  const answer = await call("/send-text", "POST", { phone, message }, 20_000);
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
    return { configured: false as const, missing, connected: false, smartphoneConnected: false, error: null };
  const status = await zapiStatus();
  return { configured: true as const, missing, ...status };
}

/**
 * Points Z-API's delivery, status and connection callbacks at this app and turns off its own
 * queue while disconnected, so pending messages are held in one place only (this app).
 */
export async function prepareDevice() {
  if (zapiMissing().length) return { configured: false, callbacks: false, singleQueue: false };
  const key = await zapiWebhookKey();
  const value = key ? `${PUBLIC_BASE_URL}/api/public/whatsapp/zapi/${key}` : null;
  const [queue, ...hooks] = await Promise.all([
    call("/update-queue-settings", "PUT", { disableEnqueueWhenDisconnected: true }),
    ...(value
      ? ["delivery", "message-status", "disconnected", "connected"].map((name) =>
          call(`/update-webhook-${name}`, "PUT", { value }),
        )
      : []),
  ]);
  return {
    configured: true,
    callbacks: hooks.length > 0 && hooks.every((hook) => hook.ok),
    singleQueue: queue.ok,
  };
}

export async function deviceQr() {
  const empty = { connected: false, qr: null as string | null, needsPasskey: false, error: null as string | null };
  if (zapiMissing().length) return { ...empty, error: "Configuração pendente." };
  const status = await zapiStatus();
  if (status.error) return { ...empty, error: status.error };
  if (status.connected) return { ...empty, connected: true };
  const answer = await call("/qr-code/image", "GET", undefined, 20_000);
  if (!answer.ok) return { ...empty, error: httpError(answer) };
  const data = record(answer.json);
  if (data["challenge"]) return { ...empty, needsPasskey: true };
  const value = data["value"];
  if (typeof value === "string" && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value))
    return { ...empty, qr: value };
  if (data["connected"] === true) return { ...empty, connected: true };
  return { ...empty, error: "A Z-API não devolveu um QR Code. Tente gerar um novo em instantes." };
}

export async function restartDevice() {
  if (zapiMissing().length) throw new Error("Configuração pendente: cadastre a instância da Z-API.");
  const answer = await call("/restart", "GET", undefined, 20_000);
  if (!answer.ok) throw new Error(httpError(answer));
  return { restarted: true };
}
