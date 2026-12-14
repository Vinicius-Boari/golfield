// Rules for one planned WhatsApp send ("occurrence"): when to wait, retry, give up or ask a person.
export const OPEN_STATUSES = ["pending", "waiting_connection"] as const;
/** Real send tries (waiting for the device does not count) before an occurrence is marked failed. */
export const MAX_SEND_ATTEMPTS = 6;
/** A message sent by hand is only worth delivering right away. */
export const MANUAL_VALID_MS = 15 * 60_000;
const RETRY_DELAYS_MS = [60_000, 2 * 60_000, 5 * 60_000, 10 * 60_000, 15 * 60_000];

export function retryDelayMs(attempts: number) {
  const index = Math.min(Math.max(attempts, 1), RETRY_DELAYS_MS.length) - 1;
  return RETRY_DELAYS_MS[index] ?? 15 * 60_000;
}

export type SendOutcome =
  | { kind: "accepted"; messageId: string | null; queueId: string | null }
  /** `blocked`: the provider cannot send for now (subscription); try again later without giving up. */
  | { kind: "rejected"; detail: string; disconnected: boolean; blocked?: boolean; code?: number }
  /** The provider may or may not have taken the message: never resend without a person deciding. */
  | { kind: "unknown"; detail: string };

function field(json: unknown, name: string) {
  const value =
    json && typeof json === "object" && !Array.isArray(json)
      ? (json as Record<string, unknown>)[name]
      : undefined;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** `httpStatus` is null when no answer arrived (timeout or network failure). */
export function classifySendResponse(
  httpStatus: number | null,
  json: unknown,
  text: string,
): SendOutcome {
  if (httpStatus === null)
    return { kind: "unknown", detail: "A Z-API Omni não respondeu a tempo ao pedido de envio." };
  const error = field(json, "error") ?? field(json, "message");
  if (httpStatus >= 200 && httpStatus < 300) {
    const messageId = field(json, "messageId") ?? field(json, "id");
    const queueId = field(json, "zaapId");
    if (messageId || queueId) return { kind: "accepted", messageId, queueId };
    if (error) return rejection(error, text);
    return { kind: "unknown", detail: "A Z-API Omni respondeu sem confirmar o envio." };
  }
  if (httpStatus >= 500)
    return { kind: "unknown", detail: `A Z-API Omni respondeu com erro interno (${httpStatus}).` };
  const detail = error ?? (text.trim().slice(0, 300) || `Envio recusado (${httpStatus}).`);
  return rejection(detail, text);
}

function rejection(detail: string, text: string): SendOutcome {
  const all = `${detail} ${text}`;
  if (/NEED_SIGN_ZAPI|subscription|assinatura/i.test(all))
    return {
      kind: "rejected",
      detail: "O canal da Z-API Omni está sem assinatura ativa para enviar mensagens.",
      disconnected: false,
      blocked: true,
    };
  return {
    kind: "rejected",
    detail,
    disconnected: /not connected|disconnected|restore the session|n[aã]o conectad/i.test(all),
  };
}

/** Wait between tries while the fallback channel cannot send at all (no subscription). */
export const BLOCKED_RETRY_MS = 15 * 60_000;

// ---- Official WhatsApp Business (Meta) answers

const META_WINDOW =
  "A Meta só entrega esta mensagem a quem conversou com o número da empresa nas últimas 24 horas, ou por um modelo aprovado.";
const META_CURRENCY =
  "A Meta bloqueou a entrega porque a moeda da conta WhatsApp Business não foi configurada.";

/** What a person reads about an official failure; the provider's raw answer stays in the server log. */
export function metaFailureText(code: unknown, detail: unknown) {
  const text = typeof detail === "string" ? detail : "";
  if (Number(code) === 131047) return META_WINDOW;
  if (/currency is not configured/i.test(text)) return META_CURRENCY;
  const number = Number(code);
  const label = Number.isFinite(number) && number > 0 ? ` (erro ${number})` : "";
  return text ? `${text.slice(0, 300)}${label}` : `A Meta não entregou a mensagem${label}.`;
}

/**
 * Only a clear refusal counts as a confirmed failure. No answer, a server error or a success
 * without a message id may still have been sent, so they never trigger the fallback.
 */
export function classifyMetaResponse(
  httpStatus: number | null,
  json: unknown,
  text: string,
): SendOutcome {
  if (httpStatus === null)
    return { kind: "unknown", detail: "O WhatsApp oficial não respondeu a tempo ao pedido de envio." };
  if (httpStatus >= 200 && httpStatus < 300) {
    const messages = (json as { messages?: unknown } | null)?.messages;
    const first = Array.isArray(messages) ? field(messages[0], "id") : null;
    if (first) return { kind: "accepted", messageId: first, queueId: null };
    return { kind: "unknown", detail: "O WhatsApp oficial respondeu sem confirmar o envio." };
  }
  if (httpStatus >= 500 || httpStatus === 408)
    return { kind: "unknown", detail: `O WhatsApp oficial respondeu com erro interno (${httpStatus}).` };
  const error = (json as { error?: unknown } | null)?.error;
  const code = Number((error as { code?: unknown } | null)?.code);
  const data = (error as { error_data?: unknown } | null)?.error_data;
  const detail = field(data, "details") ?? field(error, "message") ?? (typeof error === "string" ? error : null);
  return {
    kind: "rejected",
    detail: metaFailureText(Number.isFinite(code) ? code : httpStatus, detail ?? text.slice(0, 300)),
    disconnected: false,
    ...(Number.isFinite(code) ? { code } : {}),
  };
}

export type OccurrencePlan = "expire" | "cancel" | "wait" | "send";

export function planOccurrence(
  occurrence: { expiresAt: string | null; kind: string },
  context: { now: Date; scheduleActive: boolean; ready: boolean },
): OccurrencePlan {
  if (occurrence.expiresAt && context.now.getTime() > new Date(occurrence.expiresAt).getTime())
    return "expire";
  if (occurrence.kind === "scheduled" && !context.scheduleActive) return "cancel";
  return context.ready ? "send" : "wait";
}

export type AfterSend = {
  status: "accepted" | "unconfirmed" | "waiting_connection" | "pending" | "failed";
  nextAttemptAt: Date | null;
};

/** `attempts` already counts the try that produced `outcome`. */
export function afterSend(outcome: SendOutcome, attempts: number, now: Date): AfterSend {
  if (outcome.kind === "accepted") return { status: "accepted", nextAttemptAt: null };
  if (outcome.kind === "unknown") return { status: "unconfirmed", nextAttemptAt: null };
  if (outcome.disconnected) return { status: "waiting_connection", nextAttemptAt: now };
  if (outcome.blocked)
    return { status: "pending", nextAttemptAt: new Date(now.getTime() + BLOCKED_RETRY_MS) };
  if (attempts >= MAX_SEND_ATTEMPTS) return { status: "failed", nextAttemptAt: null };
  return { status: "pending", nextAttemptAt: new Date(now.getTime() + retryDelayMs(attempts)) };
}

/** Z-API message status callback → the delivery state shown in the panel. */
export function zapiMessageState(status: unknown): "sent" | "delivered" | "read" | null {
  if (status === "SENT") return "sent";
  if (status === "RECEIVED") return "delivered";
  if (status === "READ" || status === "READ_BY_ME" || status === "PLAYED") return "read";
  return null;
}

/** Z-API reports that it tried and could not tell whether WhatsApp took the message. */
export function zapiDeliveryIsUncertain(error: string) {
  return /timeout on send message|error on send message/i.test(error);
}

const ZAPI_ERRORS: [RegExp, string][] = [
  [/phone number does not exist/i, "Este número não existe no WhatsApp."],
  [/invalid phone number/i, "O número de destino está em formato inválido."],
  [/shadow ban/i, "O WhatsApp restringiu temporariamente os envios deste aparelho."],
  [/monthly limit of new conversations/i, "O WhatsApp atingiu o limite mensal de novas conversas deste aparelho."],
  [/temporarily restricted from contacting/i, "O WhatsApp impediu temporariamente este aparelho de escrever para contatos novos."],
  [/permission|rejected sending|did not allow/i, "O WhatsApp não permitiu o envio desta mensagem."],
];

export function zapiErrorText(error: string) {
  return ZAPI_ERRORS.find(([pattern]) => pattern.test(error))?.[1] ?? `O WhatsApp não enviou a mensagem: ${error.slice(0, 300)}`;
}

/** Brazilian numbers may arrive with or without the extra 9 after the DDD. */
export function samePhone(a: string, b: string) {
  const key = (value: string) => {
    const digits = value.replace(/\D/g, "");
    return digits.length === 13 ? digits.slice(0, 4) + digits.slice(5) : digits;
  };
  return key(a) === key(b);
}

/** Z-API timestamps come in milliseconds, and in seconds on some callbacks. */
export function zapiMoment(value: unknown, fallback = new Date()) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return new Date(n < 1e12 ? n * 1000 : n);
}
