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
  | { kind: "rejected"; detail: string; disconnected: boolean }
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
    if (error) return { kind: "rejected", detail: error, disconnected: isDisconnected(error) };
    return { kind: "unknown", detail: "A Z-API Omni respondeu sem confirmar o envio." };
  }
  if (httpStatus >= 500)
    return { kind: "unknown", detail: `A Z-API Omni respondeu com erro interno (${httpStatus}).` };
  const detail = error ?? (text.trim().slice(0, 300) || `Envio recusado (${httpStatus}).`);
  return { kind: "rejected", detail, disconnected: isDisconnected(detail) };
}

function isDisconnected(detail: string) {
  return /not connected|disconnected|restore the session|n[aã]o conectad/i.test(detail);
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
