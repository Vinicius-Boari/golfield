// Scheduled WhatsApp messages: one stored occurrence per planned send, delivered through the
// linked device (Z-API). This app is the only queue: an occurrence waits here while the device
// is disconnected and is handed to the provider at most once (server only).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import type { ChatIdentity } from "./chat-access.server";
import { whatsappDeliveryError } from "./whatsapp-delivery-error";
import {
  MANUAL_VALID_MS,
  OPEN_STATUSES,
  afterSend,
  planOccurrence,
  samePhone,
  zapiDeliveryIsUncertain,
  zapiErrorText,
  zapiMessageState,
  zapiMoment,
  type SendOutcome,
} from "./whatsapp-occurrence";
import {
  buildPhone,
  formatAutomaticMessage,
  nextRunAfter,
  occurrenceDeadline,
  type IntervalUnit,
  type OperatingWindow,
  type ScheduleInput,
  type ScheduleMode,
} from "./whatsapp-schedule";
import { eventFingerprint, zapiMissing, zapiSendText, zapiStatus } from "./zapi.server";

type Db = SupabaseClient<Database>;
type ScheduleRow = Database["public"]["Tables"]["whatsapp_schedules"]["Row"];
type MessageRow = Database["public"]["Tables"]["whatsapp_messages"]["Row"];
type MessageUpdate = Database["public"]["Tables"]["whatsapp_messages"]["Update"];
type EventRow = Database["public"]["Tables"]["whatsapp_webhook_events"]["Row"];

const NOT_CONFIGURED =
  "Configuração pendente: cadastre o canal do Z-API Omni para ativar o envio pelo dispositivo conectado.";
const UNCONFIRMED =
  "A confirmar: o serviço de envio não respondeu se recebeu a mensagem. Para não duplicar, ela não é reenviada sozinha.";
const DELIVERED_STATES = ["accepted", "sent", "delivered", "read"];
/** A send that never reported back after this long is treated as unanswered. */
const SENDING_STALE_MS = 5 * 60_000;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function operatingWindow(
  start: string | null | undefined,
  end: string | null | undefined,
): OperatingWindow | null {
  return start && end ? { start, end } : null;
}
function brasiliaTime(value: string | Date) {
  return new Date(value).toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
}
function waitingText(row: MessageRow) {
  const until = row.expires_at ? ` (até ${brasiliaTime(row.expires_at)})` : "";
  return `Dispositivo desconectado. A mensagem será enviada assim que o aparelho for reconectado${until}.`;
}

// ---- Occurrences

/** Shows an occurrence's state on its schedule, unless a newer occurrence already exists. */
async function reflect(
  db: Db,
  row: MessageRow,
  status: string,
  shown: string | null,
  report?: string | null,
) {
  const { data: latest } = await db
    .from("whatsapp_messages")
    .select("id")
    .eq("schedule_id", row.schedule_id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest && latest.id !== row.id) return;
  const { error } = await db
    .from("whatsapp_schedules")
    .update({
      last_sent_at: new Date().toISOString(),
      last_status: status,
      last_error: shown,
      ...(report ? { last_report: report } : {}),
    })
    .eq("id", row.schedule_id);
  if (error) console.error("whatsapp_schedules update failed", error);
}

async function move(
  db: Db,
  row: MessageRow,
  patch: MessageUpdate & { status: string },
  shown: string | null = patch.error ?? null,
  report?: string | null,
): Promise<MessageRow> {
  const { data, error } = await db
    .from("whatsapp_messages")
    .update(patch)
    .eq("id", row.id)
    .select("*")
    .single();
  if (error || !data) throw new Error(`Falha ao registrar o envio: ${error?.message ?? "sem linha"}`);
  await reflect(db, data, patch.status, shown, report);
  return data;
}

async function settle(
  db: Db,
  row: MessageRow,
  outcome: SendOutcome,
  now: Date,
  report?: string | null,
): Promise<MessageRow> {
  const next = afterSend(outcome, row.attempts, now);
  if (outcome.kind === "accepted")
    return move(
      db,
      row,
      {
        status: "accepted",
        provider_message_id: outcome.messageId,
        provider_queue_id: outcome.queueId,
        error: null,
        next_attempt_at: null,
      },
      null,
      report,
    );
  const at = next.nextAttemptAt?.toISOString() ?? null;
  if (next.status === "unconfirmed")
    return move(db, row, { status: "unconfirmed", error: outcome.detail, next_attempt_at: null }, UNCONFIRMED);
  if (next.status === "waiting_connection")
    return move(db, row, { status: "waiting_connection", error: waitingText(row), next_attempt_at: at });
  if (next.status === "failed")
    return move(db, row, {
      status: "failed",
      error: outcome.detail,
      failed_at: now.toISOString(),
      next_attempt_at: null,
    });
  return move(
    db,
    row,
    { status: "pending", error: outcome.detail, next_attempt_at: at },
    `${outcome.detail} Nova tentativa às ${at ? brasiliaTime(at) : "—"}.`,
  );
}

type Session = { configured: boolean; connected: boolean };
async function readSession(): Promise<Session> {
  if (zapiMissing().length) return { configured: false, connected: false };
  return { configured: true, connected: (await zapiStatus()).connected };
}

async function processOne(
  db: Db,
  row: MessageRow,
  now: Date,
  getSession: () => Promise<Session>,
): Promise<MessageRow> {
  const { data: schedule } = await db
    .from("whatsapp_schedules")
    .select("*")
    .eq("id", row.schedule_id)
    .maybeSingle();
  if (!schedule) return row;
  const expired = { status: "expired", failed_at: now.toISOString(), next_attempt_at: null };
  const early = planOccurrence(
    { expiresAt: row.expires_at, kind: row.kind },
    { now, scheduleActive: schedule.active, ready: true },
  );
  if (early === "expire")
    return move(db, row, {
      ...expired,
      error:
        row.status === "waiting_connection"
          ? "Não enviada: o dispositivo ficou desconectado até o fim do prazo deste envio."
          : "Não enviada: o prazo deste envio terminou antes de a mensagem sair.",
    });
  if (early === "cancel")
    return move(db, row, { ...expired, error: "Não enviada: o envio foi pausado antes de a mensagem sair." });
  const session = await getSession();
  if (!session.configured || !session.connected) {
    const text = session.configured ? waitingText(row) : NOT_CONFIGURED;
    if (row.status === "waiting_connection" && row.error === text) return row;
    return move(db, row, {
      status: "waiting_connection",
      error: text,
      next_attempt_at: now.toISOString(),
    });
  }
  // Claim: only the caller that moves the row to "sending" hands it to the provider.
  const { data: claimedRows } = await db
    .from("whatsapp_messages")
    .update({ status: "sending", locked_at: now.toISOString(), attempts: row.attempts + 1 })
    .eq("id", row.id)
    .in("status", [...OPEN_STATUSES])
    .eq("attempts", row.attempts)
    .select("*");
  const claimed = claimedRows?.[0];
  if (!claimed) return row;
  let body = claimed.body;
  let report = claimed.report;
  if (!body) {
    let text = schedule.message;
    if (schedule.mode === "ai") {
      await reflect(db, claimed, "generating", null);
      try {
        const { generateScheduleReport } = await import("./whatsapp-report.server");
        report = await generateScheduleReport(
          schedule.user_id,
          schedule.message,
          schedule.selected_sheets,
        );
        text = report;
      } catch (error) {
        console.error("whatsapp report failed", error);
        const detail = error instanceof Error ? error.message : "A IA não conseguiu montar a mensagem.";
        return settle(db, claimed, { kind: "rejected", detail, disconnected: false }, now);
      }
    }
    body = formatAutomaticMessage(text);
    // Stored before sending so a later try reuses the same text instead of writing a new report.
    const { error } = await db.from("whatsapp_messages").update({ body, report }).eq("id", claimed.id);
    if (error)
      return settle(
        db,
        claimed,
        { kind: "rejected", detail: "Não foi possível guardar a mensagem antes do envio.", disconnected: false },
        now,
      );
  }
  const outcome = await zapiSendText(schedule.phone, body);
  const done = await settle(db, { ...claimed, body, report }, outcome, now, report);
  // A delivery status can arrive before the message id is saved: apply any that were waiting.
  if (outcome.kind === "accepted") await processPendingEvents(db, 10);
  return done;
}

/** Plans one occurrence per due schedule. The unique (schedule, planned time) key makes this idempotent. */
async function createDueOccurrences(db: Db, now: Date) {
  const { data: due, error } = await db
    .from("whatsapp_schedules")
    .select("*")
    .eq("active", true)
    .lte("next_run_at", now.toISOString())
    .order("next_run_at")
    .limit(25);
  if (error) throw new Error(`Falha ao ler agendamentos: ${error.message}`);
  for (const schedule of due ?? []) {
    const window = operatingWindow(schedule.window_start, schedule.window_end);
    const { data: created, error: insertError } = await db
      .from("whatsapp_messages")
      .insert({
        schedule_id: schedule.id,
        provider: "zapi",
        kind: "scheduled",
        scheduled_for: schedule.next_run_at,
        status: "pending",
        sent_via: "text",
        next_attempt_at: now.toISOString(),
        expires_at: occurrenceDeadline(new Date(schedule.next_run_at), window).toISOString(),
      })
      .select("id")
      .maybeSingle();
    if (insertError && insertError.code !== "23505") {
      console.error("whatsapp occurrence insert failed", insertError);
      continue;
    }
    if (created) {
      // The newer message replaces older unsent ones, so reconnecting never delivers a backlog.
      const { error: replaceError } = await db
        .from("whatsapp_messages")
        .update({
          status: "expired",
          failed_at: now.toISOString(),
          next_attempt_at: null,
          error: "Não enviada: substituída pelo envio seguinte deste agendamento.",
        })
        .eq("schedule_id", schedule.id)
        .in("status", [...OPEN_STATUSES])
        .neq("id", created.id);
      if (replaceError) console.error("whatsapp occurrence replace failed", replaceError);
    }
    const next = nextRunAfter(
      new Date(schedule.start_at),
      schedule.interval_value,
      schedule.interval_unit as IntervalUnit,
      now,
      schedule.weekdays,
      window,
    );
    const { error: advanceError } = await db
      .from("whatsapp_schedules")
      .update({ next_run_at: next.toISOString() })
      .eq("id", schedule.id)
      .eq("next_run_at", schedule.next_run_at);
    if (advanceError) console.error("whatsapp schedule advance failed", advanceError);
  }
}

/** Sends every occurrence whose time has come; safe to call from the tick and on reconnection at once. */
export async function processOccurrences(db: Db, now = new Date()) {
  const { data: stale } = await db
    .from("whatsapp_messages")
    .select("*")
    .eq("status", "sending")
    .lt("locked_at", new Date(now.getTime() - SENDING_STALE_MS).toISOString())
    .limit(25);
  for (const row of stale ?? []) {
    try {
      // Without a stored text nothing was sent yet; with one, the send may have gone out.
      if (row.body) await move(db, row, { status: "unconfirmed", next_attempt_at: null }, UNCONFIRMED);
      else await move(db, row, { status: "pending", next_attempt_at: now.toISOString() }, null);
    } catch (failure) {
      console.error("whatsapp stale occurrence failed", row.id, failure);
    }
  }
  const { data: open, error } = await db
    .from("whatsapp_messages")
    .select("*")
    .in("status", [...OPEN_STATUSES])
    .lte("next_attempt_at", now.toISOString())
    .order("next_attempt_at")
    .limit(25);
  if (error) throw new Error(`Falha ao ler envios pendentes: ${error.message}`);
  let session: Promise<Session> | null = null;
  const getSession = () => (session ??= readSession());
  for (const row of open ?? []) {
    try {
      await processOne(db, row, now, getSession);
    } catch (failure) {
      console.error("whatsapp occurrence failed", row.id, failure);
    }
  }
}

/** One scheduler pass: plan due sends, deliver what can go out, then apply stored callbacks. */
export async function runTick(db: Db, now = new Date()) {
  await createDueOccurrences(db, now);
  await processOccurrences(db, now);
  await processPendingEvents(db, 20);
}

// ---- Delivery states

const STATUS_RANK: Record<string, number> = {
  accepted: 0,
  unconfirmed: 0,
  sent: 1,
  failed: 2,
  delivered: 3,
  read: 4,
};
const UNMATCHED_GIVE_UP_MS = 48 * 3_600_000;
const ZAPI_UNMATCHED_GIVE_UP_MS = 3_600_000;

function failureText(code: unknown, detail: unknown) {
  // 131047: outside Meta's 24-hour window, only an approved message can be delivered.
  if (Number(code) === 131047)
    return "O WhatsApp ainda está analisando este texto. Até a aprovação, a mensagem só chega para quem conversou com o número da empresa nas últimas 24 horas.";
  return typeof detail === "string" ? detail : "O WhatsApp não entregou a mensagem.";
}

/** Applies a delivery state without ever moving backwards, keeping the first time each state was seen. */
async function advance(
  db: Db,
  message: MessageRow,
  state: string,
  at: string,
  detail: string | null,
  shown: string | null,
) {
  const update: MessageUpdate = {};
  if (state === "sent" && !message.sent_at) update.sent_at = at;
  if (state === "delivered" && !message.delivered_at) update.delivered_at = at;
  if (state === "read" && !message.read_at) update.read_at = at;
  if (state === "failed" && !message.failed_at) update.failed_at = at;
  if (detail) update.error = detail.slice(0, 2000);
  const advances = (STATUS_RANK[state] ?? 0) > (STATUS_RANK[message.status] ?? 0);
  if (advances) {
    update.status = state;
    if (state !== "failed" && !detail) update.error = null;
  }
  if (!Object.keys(update).length) return;
  const { error } = await db.from("whatsapp_messages").update(update).eq("id", message.id);
  if (error) throw new Error(error.message);
  if (advances) await reflect(db, message, state, state === "failed" ? shown : null);
}

// Meta (previous sending method): its callbacks still arrive for messages sent before the change.
async function applyStatus(db: Db, raw: unknown): Promise<boolean> {
  const status = record(raw);
  const id = status["id"];
  const state = status["status"];
  if (typeof id !== "string" || typeof state !== "string" || !(state in STATUS_RANK)) return true;
  const { data: message, error } = await db
    .from("whatsapp_messages")
    .select("*")
    .eq("provider_message_id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!message) return false;
  const seconds = Number(status["timestamp"]);
  const at =
    Number.isFinite(seconds) && seconds > 0
      ? new Date(seconds * 1000).toISOString()
      : new Date().toISOString();
  const errors = list(status["errors"]);
  const first = record(errors[0]);
  const detail = record(first["error_data"])["details"] ?? first["message"] ?? first["title"];
  await advance(
    db,
    message,
    state,
    at,
    errors.length ? JSON.stringify(errors) : null,
    failureText(first["code"], detail),
  );
  return true;
}

async function findZapiMessage(db: Db, ids: string[]) {
  if (!ids.length) return null;
  const byMessage = await db
    .from("whatsapp_messages")
    .select("*")
    .in("provider_message_id", ids)
    .limit(1)
    .maybeSingle();
  if (byMessage.error) throw new Error(byMessage.error.message);
  if (byMessage.data) return byMessage.data;
  const byQueue = await db
    .from("whatsapp_messages")
    .select("*")
    .in("provider_queue_id", ids)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (byQueue.error) throw new Error(byQueue.error.message);
  return byQueue.data;
}

/** A confirmation for an unanswered send: adopted only when exactly one such send fits the number. */
async function adoptUnconfirmed(db: Db, phone: string, messageId: string | null, queueId: string | null) {
  const { data: rows, error } = await db
    .from("whatsapp_messages")
    .select("*")
    .eq("provider", "zapi")
    .eq("status", "unconfirmed")
    .is("provider_message_id", null)
    .gte("locked_at", new Date(Date.now() - ZAPI_UNMATCHED_GIVE_UP_MS).toISOString())
    .limit(10);
  if (error) throw new Error(error.message);
  if (!rows?.length) return null;
  const { data: schedules } = await db
    .from("whatsapp_schedules")
    .select("id, phone")
    .in("id", [...new Set(rows.map((row) => row.schedule_id))]);
  const matching = rows.filter((row) =>
    (schedules ?? []).some((s) => s.id === row.schedule_id && samePhone(s.phone, phone)),
  );
  const only = matching.length === 1 ? matching[0] : undefined;
  if (!only) return null;
  const { data: adopted, error: adoptError } = await db
    .from("whatsapp_messages")
    .update({ provider_message_id: messageId, provider_queue_id: queueId })
    .eq("id", only.id)
    .eq("status", "unconfirmed")
    .select("*")
    .maybeSingle();
  if (adoptError) throw new Error(adoptError.message);
  return adopted;
}

/** Returns false when the callback is about a message this app has not (yet) recorded. */
async function applyZapiEvent(db: Db, raw: unknown): Promise<boolean> {
  const event = record(raw);
  const at = zapiMoment(event["momment"]).toISOString();
  const text = (value: unknown) => (typeof value === "string" && value ? value : null);
  if (event["type"] === "DeliveryCallback") {
    const messageId = text(event["messageId"]);
    const queueId = text(event["zaapId"]);
    const ids = [messageId, queueId].filter((id): id is string => !!id);
    const phone = text(event["phone"]);
    const message =
      (await findZapiMessage(db, ids)) ??
      (phone ? await adoptUnconfirmed(db, phone, messageId, queueId) : null);
    if (!message) return false;
    const failure = text(event["error"]);
    if (!failure) await advance(db, message, "sent", at, null, null);
    else if (zapiDeliveryIsUncertain(failure)) {
      if (message.status === "accepted")
        await move(db, message, { status: "unconfirmed", error: failure, next_attempt_at: null }, UNCONFIRMED);
    } else await advance(db, message, "failed", at, failure, zapiErrorText(failure));
    return true;
  }
  if (event["type"] === "MessageStatusCallback") {
    const state = zapiMessageState(event["status"]);
    if (!state) return true;
    const ids = list(event["ids"]).filter((id): id is string => typeof id === "string" && !!id);
    const message = await findZapiMessage(db, ids);
    if (!message) return false;
    await advance(db, message, state, at, null, null);
    return true;
  }
  return true;
}

// ---- Callback inbox

/** Processes one stored callback idempotently. Returns "done", or "deferred" while it still waits for its message. */
export async function processEvent(db: Db, event: EventRow): Promise<"done" | "deferred"> {
  if (event.processed_at) return "done";
  const attempt = { attempts: event.attempts + 1, last_attempt_at: new Date().toISOString() };
  const defer = async () => {
    await db
      .from("whatsapp_webhook_events")
      .update({ ...attempt, processing_error: null })
      .eq("id", event.id);
    return "deferred" as const;
  };
  const age = Date.now() - new Date(event.received_at).getTime();
  try {
    let note: string | null = null;
    if (event.event.startsWith("zapi.")) {
      if (!(await applyZapiEvent(db, event.payload))) {
        if (age < ZAPI_UNMATCHED_GIVE_UP_MS) return defer();
        note = "Sem envio correspondente neste sistema.";
      }
    } else {
      const value = record(
        record(list(record(list(record(event.payload)["entry"])[0])["changes"])[0])["value"],
      );
      if (event.event === "whatsapp.status") {
        let matched = true;
        for (const status of list(value["statuses"]))
          matched = (await applyStatus(db, status)) && matched;
        if (!matched) {
          if (age < UNMATCHED_GIVE_UP_MS) return defer();
          note = "Sem envio correspondente neste sistema.";
        }
      } else if (event.event === "whatsapp.template_status") {
        const name = value["message_template_name"];
        const state = value["event"];
        if (typeof name === "string" && typeof state === "string") {
          const { error } = await db
            .from("whatsapp_schedules")
            .update({ template_status: state })
            .eq("template_name", name);
          if (error) throw new Error(error.message);
        }
      }
    }
    const { error } = await db
      .from("whatsapp_webhook_events")
      .update({ ...attempt, processed_at: new Date().toISOString(), processing_error: note })
      .eq("id", event.id);
    if (error) throw new Error(error.message);
    return "done";
  } catch (error) {
    const message = error instanceof Error ? error.message : "Falha ao processar.";
    await db
      .from("whatsapp_webhook_events")
      .update({ ...attempt, processing_error: message })
      .eq("id", event.id);
    throw error;
  }
}

/** Recovery for callbacks left unfinished; least recently tried first so blocked rows cannot starve the rest. */
export async function processPendingEvents(db: Db, limit: number) {
  const { data, error } = await db
    .from("whatsapp_webhook_events")
    .select("*")
    .is("processed_at", null)
    .order("last_attempt_at", { ascending: true, nullsFirst: true })
    .limit(limit);
  if (error) {
    console.error("pending webhook read failed", error);
    return;
  }
  for (const event of data ?? []) {
    try {
      await processEvent(db, event);
    } catch (failure) {
      console.error("webhook event retry failed", event.id, failure);
    }
  }
}

async function storeEvent(db: Db, deliveryId: string, eventName: string, payload: unknown) {
  const { data: inserted, error } = await db
    .from("whatsapp_webhook_events")
    .insert({
      delivery_id: deliveryId,
      event: eventName,
      payload: (payload ?? {}) as NonNullable<Json>,
    })
    .select("*")
    .single();
  if (!error) return inserted;
  if (error.code !== "23505") throw new Error(error.message);
  const existing = await db
    .from("whatsapp_webhook_events")
    .select("*")
    .eq("delivery_id", deliveryId)
    .single();
  if (existing.error) throw new Error(existing.error.message);
  return existing.data;
}

/** Meta callbacks forwarded by Lovable (messages sent before the change to the linked device). */
export async function receiveWebhook(
  db: Db,
  deliveryId: string,
  eventName: string,
  payload: unknown,
) {
  return processEvent(db, await storeEvent(db, deliveryId, eventName, payload));
}

/**
 * Z-API callbacks. The linked device also reports the company's ordinary conversations, so a callback
 * that matches none of this app's messages is kept only while one of its own sends is still unresolved.
 */
export async function receiveZapiWebhook(db: Db, payload: Record<string, unknown>, raw: string) {
  const type = payload["type"];
  if (type === "ConnectedCallback") return "connected" as const;
  if (type !== "DeliveryCallback" && type !== "MessageStatusCallback") return "ignored" as const;
  if (await applyZapiEvent(db, payload)) return "done" as const;
  const { count, error } = await db
    .from("whatsapp_messages")
    .select("id", { count: "exact", head: true })
    .eq("provider", "zapi")
    .in("status", ["sending", "unconfirmed"])
    .gte("locked_at", new Date(Date.now() - ZAPI_UNMATCHED_GIVE_UP_MS).toISOString());
  if (error) throw new Error(error.message);
  if (!count) return "ignored" as const;
  await storeEvent(db, await eventFingerprint(raw), `zapi.${type}`, payload);
  return "deferred" as const;
}

// ---- Panel operations (caller already verified by the dashboard session)

type OccurrenceSummary = Pick<
  MessageRow,
  "id" | "schedule_id" | "status" | "kind" | "scheduled_for" | "expires_at" | "attempts"
>;

function toDto(row: ScheduleRow, occurrence: OccurrenceSummary | null) {
  return {
    id: row.id,
    mode: (row.mode === "ai" ? "ai" : "fixed") as ScheduleMode,
    name: row.name,
    ddd: row.ddd,
    number: row.number,
    message: row.message,
    selectedSheets: row.selected_sheets,
    startAt: row.start_at,
    intervalValue: row.interval_value,
    intervalUnit: row.interval_unit as IntervalUnit,
    active: row.active,
    weekdays: row.weekdays,
    windowStart: row.window_start,
    windowEnd: row.window_end,
    nextRunAt: row.next_run_at,
    lastSentAt: row.last_sent_at,
    lastStatus: row.last_status,
    // Failures recorded by the previous sending method keep their readable explanation.
    lastError: whatsappDeliveryError(row.last_error).message,
    lastReport: row.last_report,
    occurrence: occurrence
      ? {
          id: occurrence.id,
          status: occurrence.status,
          manual: occurrence.kind === "manual",
          scheduledFor: occurrence.scheduled_for,
          expiresAt: occurrence.expires_at,
          attempts: occurrence.attempts,
        }
      : null,
  };
}
export type WhatsappScheduleDto = ReturnType<typeof toDto>;

export async function listSchedules(identity: ChatIdentity) {
  const { data, error } = await identity.supabase
    .from("whatsapp_schedules")
    .select("*")
    .eq("user_id", identity.userId)
    .order("created_at");
  if (error) throw new Error("Não foi possível carregar os números de WhatsApp.");
  const rows = data ?? [];
  const latest = new Map<string, OccurrenceSummary>();
  if (rows.length) {
    const { data: recent } = await identity.supabase
      .from("whatsapp_messages")
      .select("id, schedule_id, status, kind, scheduled_for, expires_at, attempts")
      .in(
        "schedule_id",
        rows.map((row) => row.id),
      )
      .order("created_at", { ascending: false })
      .limit(200);
    for (const message of recent ?? [])
      if (!latest.has(message.schedule_id)) latest.set(message.schedule_id, message);
  }
  return {
    configured: zapiMissing().length === 0,
    schedules: rows.map((row) => toDto(row, latest.get(row.id) ?? null)),
  };
}

async function ownSchedule(identity: ChatIdentity, id: string) {
  const { data, error } = await identity.supabase
    .from("whatsapp_schedules")
    .select("*")
    .eq("id", id)
    .eq("user_id", identity.userId)
    .maybeSingle();
  if (error || !data) throw new Error("Número não encontrado.");
  return data;
}

export async function saveSchedule(
  identity: ChatIdentity,
  input: ScheduleInput & { id?: string | undefined },
) {
  const now = new Date();
  if (input.mode === "ai") {
    const { fetchSheets } = await import("./sheets.server");
    const { reportSheetScope } = await import("./whatsapp-report-scope");
    reportSheetScope(input.selectedSheets, (await fetchSheets()).sheets.map((sheet) => sheet.title));
  }
  const window = operatingWindow(input.windowStart, input.windowEnd);
  const fields = {
    mode: input.mode,
    name: input.name,
    ddd: input.ddd,
    number: input.number,
    phone: buildPhone(input.ddd, input.number),
    message: input.message,
    selected_sheets: input.mode === "ai" ? input.selectedSheets : [],
    start_at: input.startAt,
    interval_value: input.intervalValue,
    interval_unit: input.intervalUnit,
    active: input.active,
    weekdays: input.weekdays,
    window_start: window?.start ?? null,
    window_end: window?.end ?? null,
    next_run_at: nextRunAfter(
      new Date(input.startAt),
      input.intervalValue,
      input.intervalUnit,
      now,
      input.weekdays,
      window,
    ).toISOString(),
    updated_at: now.toISOString(),
  };
  if (input.id) {
    await ownSchedule(identity, input.id);
    const { error } = await identity.supabase
      .from("whatsapp_schedules")
      .update(fields)
      .eq("id", input.id)
      .eq("user_id", identity.userId);
    if (error) throw new Error("Não foi possível salvar o número.");
    // A message still waiting must go out with the text as edited, not the one stored earlier.
    await identity.supabase
      .from("whatsapp_messages")
      .update({ body: null, report: null })
      .eq("schedule_id", input.id)
      .in("status", [...OPEN_STATUSES]);
    return { id: input.id };
  }
  const { data, error } = await identity.supabase
    .from("whatsapp_schedules")
    .insert({ ...fields, user_id: identity.userId })
    .select("id")
    .single();
  if (error || !data) throw new Error("Não foi possível salvar o número.");
  return { id: data.id };
}

export async function setScheduleActive(identity: ChatIdentity, id: string, active: boolean) {
  const current = await ownSchedule(identity, id);
  const next = nextRunAfter(
    new Date(current.start_at),
    current.interval_value,
    current.interval_unit as IntervalUnit,
    new Date(),
    current.weekdays,
    operatingWindow(current.window_start, current.window_end),
  );
  const { error } = await identity.supabase
    .from("whatsapp_schedules")
    .update({ active, next_run_at: next.toISOString() })
    .eq("id", id)
    .eq("user_id", identity.userId);
  if (error) throw new Error("Não foi possível alterar o envio.");
  return { id };
}

export async function removeSchedule(identity: ChatIdentity, id: string) {
  await ownSchedule(identity, id);
  const { error } = await identity.supabase
    .from("whatsapp_schedules")
    .delete()
    .eq("id", id)
    .eq("user_id", identity.userId);
  if (error) throw new Error("Não foi possível excluir o número.");
  return { id };
}

async function requireConnectedDevice() {
  if (zapiMissing().length) throw new Error(NOT_CONFIGURED);
  const status = await zapiStatus();
  if (status.error) throw new Error(status.error);
  if (!status.connected)
    throw new Error("O dispositivo não está conectado. Abra “Conectar dispositivo” e leia o QR Code.");
}

async function sendResult(db: Db, row: MessageRow, scheduleId: string) {
  const ok = DELIVERED_STATES.includes(row.status);
  if (ok) return { ok, error: null };
  const { data } = await db
    .from("whatsapp_schedules")
    .select("last_error")
    .eq("id", scheduleId)
    .maybeSingle();
  return { ok, error: data?.last_error ?? row.error ?? "A mensagem não foi enviada." };
}

async function latestMessage(db: Db, scheduleId: string) {
  const { data, error } = await db
    .from("whatsapp_messages")
    .select("*")
    .eq("schedule_id", scheduleId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Não foi possível ler o histórico de envios.");
  return data;
}

export async function sendScheduleNow(identity: ChatIdentity, id: string) {
  const db = identity.supabase;
  const schedule = await ownSchedule(identity, id);
  await requireConnectedDevice();
  const now = new Date();
  const latest = await latestMessage(db, schedule.id);
  if (latest?.status === "sending")
    throw new Error("Já existe um envio em andamento para este número. Aguarde alguns instantes.");
  if (latest?.status === "unconfirmed")
    throw new Error("O último envio está a confirmar. Use “Reenviar” nesse envio, para não duplicar a mensagem.");
  let row = latest && (OPEN_STATUSES as readonly string[]).includes(latest.status) ? latest : null;
  if (row) {
    // The message already waiting is the one that goes out: sending a second one would duplicate it.
    const { data } = await db
      .from("whatsapp_messages")
      .update({ next_attempt_at: now.toISOString() })
      .eq("id", row.id)
      .select("*")
      .maybeSingle();
    row = data ?? row;
  } else {
    const { data, error } = await db
      .from("whatsapp_messages")
      .insert({
        schedule_id: schedule.id,
        provider: "zapi",
        kind: "manual",
        status: "pending",
        sent_via: "text",
        next_attempt_at: now.toISOString(),
        expires_at: new Date(now.getTime() + MANUAL_VALID_MS).toISOString(),
      })
      .select("*")
      .single();
    if (error || !data) throw new Error("Não foi possível registrar o envio.");
    row = data;
  }
  const done = await processOne(db, row, now, readSession);
  return sendResult(db, done, schedule.id);
}

/** A person decides to send again a message whose first send was never confirmed. */
export async function resendUnconfirmed(identity: ChatIdentity, messageId: string) {
  const db = identity.supabase;
  const { data: message } = await db
    .from("whatsapp_messages")
    .select("*")
    .eq("id", messageId)
    .maybeSingle();
  if (!message) throw new Error("Envio não encontrado.");
  const schedule = await ownSchedule(identity, message.schedule_id);
  await requireConnectedDevice();
  const now = new Date();
  const { data: reopened } = await db
    .from("whatsapp_messages")
    .update({
      status: "pending",
      error: null,
      next_attempt_at: now.toISOString(),
      expires_at: new Date(now.getTime() + MANUAL_VALID_MS).toISOString(),
    })
    .eq("id", message.id)
    .eq("status", "unconfirmed")
    .select("*")
    .maybeSingle();
  if (!reopened) throw new Error("Este envio não está mais a confirmar.");
  const done = await processOne(db, reopened, now, readSession);
  return sendResult(db, done, schedule.id);
}
