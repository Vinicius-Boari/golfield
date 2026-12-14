// WhatsApp Business gateway calls, scheduled sends and webhook reconciliation (server only).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import type { ChatIdentity } from "./chat-access.server";
import { whatsappDeliveryError } from "./whatsapp-delivery-error";
import {
  buildPhone,
  formatAutomaticMessage,
  nextRunAfter,
  singleLineText,
  type IntervalUnit,
  type OperatingWindow,
  type ScheduleInput,
  type ScheduleMode,
} from "./whatsapp-schedule";

type Db = SupabaseClient<Database>;
type ScheduleRow = Database["public"]["Tables"]["whatsapp_schedules"]["Row"];
type EventRow = Database["public"]["Tables"]["whatsapp_webhook_events"]["Row"];

const GATEWAY_URL = "https://connector-gateway.lovable.dev/whatsapp";
const TEMPLATE_LANGUAGE = "pt_BR";
const NOT_CONNECTED = "O WhatsApp da empresa ainda não foi conectado.";

export function whatsappConnected() {
  return !!process.env["LOVABLE_API_KEY"] && !!process.env["WHATSAPP_API_KEY"];
}

async function gateway(path: string, method: string, body?: unknown) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["WHATSAPP_API_KEY"];
  if (!lovableKey || !connectionKey) throw new Error(NOT_CONNECTED);
  const response = await fetch(`${GATEWAY_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  if (!response.ok)
    console.error(`WhatsApp gateway ${method} ${path} failed [${response.status}]: ${text}`);
  return { ok: response.ok, status: response.status, text, json };
}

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

// ---- Templates: Meta only delivers business-initiated messages outside the 24h window through an approved template.

function templateBody(message: string) {
  return formatAutomaticMessage(
    message
      .replace(/\t/g, " ")
      .replace(/ {2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
  );
}

// An AI message changes on every send, so its approved text carries the report as one variable.
// Meta refuses a variable at the very end, hence the closing line.
const AI_TEMPLATE_BODY = formatAutomaticMessage(
  "{{1}}\n\nEnviado automaticamente pelo painel GolField.",
);
const AI_TEMPLATE_EXAMPLE =
  "Resumo de hoje: 42 pedidos no mês, 30 liberados, 25 entregues e 5 aguardando conferência.";

async function createTemplate(message: string, mode: ScheduleMode) {
  if (!whatsappConnected()) return { name: null, status: null };
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const name = `golfield_${suffix}`;
  try {
    const result = await gateway("/message_templates", "POST", {
      name,
      language: TEMPLATE_LANGUAGE,
      category: "UTILITY",
      components: [
        mode === "ai"
          ? {
              type: "BODY",
              text: AI_TEMPLATE_BODY,
              example: { body_text: [[AI_TEMPLATE_EXAMPLE]] },
            }
          : { type: "BODY", text: templateBody(message) },
      ],
    });
    if (!result.ok) return { name: null, status: "ERROR" };
    const status = record(result.json)["status"];
    return { name, status: typeof status === "string" ? status : "PENDING" };
  } catch (error) {
    console.error(error);
    return { name: null, status: "ERROR" };
  }
}

async function deleteTemplate(name: string | null) {
  if (!name || !whatsappConnected()) return;
  try {
    await gateway(`/message_templates?name=${encodeURIComponent(name)}`, "DELETE");
  } catch (error) {
    console.error(error);
  }
}

async function readTemplateStatus(name: string) {
  const result = await gateway(
    `/message_templates?name=${encodeURIComponent(name)}&fields=name,status`,
    "GET",
  );
  if (!result.ok) return null;
  const match = list(record(result.json)["data"])
    .map(record)
    .find((t) => t["name"] === name);
  const status = match?.["status"];
  return typeof status === "string" ? status : null;
}

// ---- Sending

/** Meta lets free text through for 24 hours after the person writes to the company's number. */
async function repliedRecently(db: Db, phone: string) {
  const { data, error } = await db
    .from("whatsapp_webhook_events")
    .select("payload")
    .eq("event", "whatsapp.message")
    .gte("received_at", new Date(Date.now() - 23.5 * 3_600_000).toISOString())
    .order("received_at", { ascending: false })
    .limit(200);
  if (error) return false;
  // Brazilian numbers may arrive without the extra 9 after the DDD.
  const key = (value: string) => (value.length === 13 ? value.slice(0, 4) + value.slice(5) : value);
  return (data ?? []).some((event) =>
    list(
      record(record(list(record(list(record(event.payload)["entry"])[0])["changes"])[0])["value"])[
        "messages"
      ],
    ).some((message) => {
      const from = record(message)["from"];
      return typeof from === "string" && key(from) === key(phone);
    }),
  );
}

export async function sendScheduleMessage(db: Db, schedule: ScheduleRow) {
  const now = new Date().toISOString();
  let providerId: string | null = null;
  let failure: string | null = null;
  let viaTemplate = false;
  // What the person reads in the panel; the full provider answer stays in the send history.
  let shown: string | null = null;
  const ai = schedule.mode === "ai";
  let text = schedule.message;
  let report: string | null = null;
  if (ai) {
    // Visible in the panel if the report never finishes.
    await db
      .from("whatsapp_schedules")
      .update({ last_sent_at: now, last_status: "generating", last_error: null })
      .eq("id", schedule.id);
    try {
      const { generateScheduleReport } = await import("./whatsapp-report.server");
      report = await generateScheduleReport(schedule.user_id, schedule.message, schedule.selected_sheets);
      text = report;
    } catch (error) {
      console.error("whatsapp report failed", error);
      failure = error instanceof Error ? error.message : "A IA não conseguiu montar a mensagem.";
    }
  }
  if (!failure)
    try {
      let templateStatus = schedule.template_status;
      if (
        schedule.template_name &&
        templateStatus !== "APPROVED" &&
        templateStatus !== "REJECTED"
      ) {
        const fresh = await readTemplateStatus(schedule.template_name);
        if (fresh && fresh !== templateStatus) {
          templateStatus = fresh;
          await db
            .from("whatsapp_schedules")
            .update({ template_status: fresh })
            .eq("id", schedule.id);
        }
      }
      viaTemplate =
        !!schedule.template_name &&
        templateStatus === "APPROVED" &&
        !(ai && (await repliedRecently(db, schedule.phone)));
      const result = await gateway("/messages", "POST", {
        messaging_product: "whatsapp",
        to: schedule.phone,
        ...(viaTemplate
          ? {
              type: "template",
              template: {
                name: schedule.template_name,
                language: { code: TEMPLATE_LANGUAGE },
                ...(ai
                  ? {
                      components: [
                        {
                          type: "body",
                          parameters: [{ type: "text", text: singleLineText(text) }],
                        },
                      ],
                    }
                  : {}),
              },
            }
          : { type: "text", text: { body: formatAutomaticMessage(text) } }),
      });
      if (result.ok) {
        const id = record(list(record(result.json)["messages"])[0])["id"];
        if (typeof id === "string") providerId = id;
        else failure = "O WhatsApp não confirmou o envio.";
      } else {
        failure = `Envio recusado (${result.status}): ${result.text.slice(0, 600)}`;
        const code = record(record(result.json)["error"])["code"];
        shown = failureText(
          code,
          `O WhatsApp recusou o envio (erro ${typeof code === "number" ? code : result.status}).`,
        );
      }
    } catch (error) {
      failure = error instanceof Error ? error.message : "Falha ao enviar.";
    }
  const status = failure ? "failed" : "accepted";
  const { error: logError } = await db.from("whatsapp_messages").insert({
    schedule_id: schedule.id,
    provider_message_id: providerId,
    sent_via: viaTemplate ? "template" : "text",
    status,
    error: failure,
    ...(failure ? { failed_at: now } : {}),
  });
  if (logError) console.error("whatsapp_messages insert failed", logError);
  const { error: updateError } = await db
    .from("whatsapp_schedules")
    .update({
      last_sent_at: now,
      last_status: status,
      last_error: shown ?? failure,
      ...(report ? { last_report: report } : {}),
    })
    .eq("id", schedule.id);
  if (updateError) console.error("whatsapp_schedules update failed", updateError);
  // A delivery status can arrive before the message id is saved: apply any that were waiting.
  if (providerId) await processPendingEvents(db, 10);
  return { ok: !failure, error: whatsappDeliveryError(shown ?? failure).message };
}

export async function runDueSchedules(db: Db, now = new Date()) {
  if (!whatsappConnected()) return { due: 0, sent: 0 };
  const { data: due, error } = await db
    .from("whatsapp_schedules")
    .select("*")
    .eq("active", true)
    .lte("next_run_at", now.toISOString())
    .order("next_run_at")
    .limit(25);
  if (error) throw new Error(`Falha ao ler agendamentos: ${error.message}`);
  let sent = 0;
  await Promise.allSettled(
    (due ?? []).map(async (schedule) => {
      const next = nextRunAfter(
        new Date(schedule.start_at),
        schedule.interval_value,
        schedule.interval_unit as IntervalUnit,
        now,
        schedule.weekdays,
        operatingWindow(schedule.window_start, schedule.window_end),
      );
      // Claim the run: only the caller that moves next_run_at forward sends the message.
      const { data: claimed, error: claimError } = await db
        .from("whatsapp_schedules")
        .update({ next_run_at: next.toISOString() })
        .eq("id", schedule.id)
        .eq("active", true)
        .eq("next_run_at", schedule.next_run_at)
        .select("id");
      if (claimError || !claimed?.length) return;
      const result = await sendScheduleMessage(db, schedule);
      if (result.ok) sent++;
    }),
  );
  return { due: due?.length ?? 0, sent };
}

// ---- Webhook inbox

const STATUS_RANK: Record<string, number> = {
  accepted: 0,
  sent: 1,
  failed: 2,
  delivered: 3,
  read: 4,
};
const UNMATCHED_GIVE_UP_MS = 48 * 3_600_000;

function failureText(code: unknown, detail: unknown) {
  // 131047: outside Meta's 24-hour window, only an approved message can be delivered.
  if (Number(code) === 131047)
    return "O WhatsApp ainda está analisando este texto. Até a aprovação, a mensagem só chega para quem conversou com o número da empresa nas últimas 24 horas.";
  return typeof detail === "string" ? detail : "O WhatsApp não entregou a mensagem.";
}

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
  const update: Database["public"]["Tables"]["whatsapp_messages"]["Update"] = {};
  if (state === "sent" && !message.sent_at) update.sent_at = at;
  if (state === "delivered" && !message.delivered_at) update.delivered_at = at;
  if (state === "read" && !message.read_at) update.read_at = at;
  if (state === "failed" && !message.failed_at) update.failed_at = at;
  if (errors.length) update.error = JSON.stringify(errors).slice(0, 2000);
  const advances = (STATUS_RANK[state] ?? 0) > (STATUS_RANK[message.status] ?? 0);
  if (advances) update.status = state;
  if (Object.keys(update).length) {
    const { error: updateError } = await db
      .from("whatsapp_messages")
      .update(update)
      .eq("id", message.id);
    if (updateError) throw new Error(updateError.message);
  }
  if (advances) {
    const { data: latest } = await db
      .from("whatsapp_messages")
      .select("id")
      .eq("schedule_id", message.schedule_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latest?.id === message.id) {
      const first = record(errors[0]);
      const detail = record(first["error_data"])["details"] ?? first["message"] ?? first["title"];
      const { error: scheduleError } = await db
        .from("whatsapp_schedules")
        .update({
          last_status: state,
          last_error: state === "failed" ? failureText(first["code"], detail) : null,
        })
        .eq("id", message.schedule_id);
      if (scheduleError) throw new Error(scheduleError.message);
    }
  }
  return true;
}

/** Processes one stored delivery idempotently. Returns "done", or "deferred" while a status still waits for its message. */
export async function processEvent(db: Db, event: EventRow): Promise<"done" | "deferred"> {
  if (event.processed_at) return "done";
  const attempt = { attempts: event.attempts + 1, last_attempt_at: new Date().toISOString() };
  try {
    const value = record(
      record(list(record(list(record(event.payload)["entry"])[0])["changes"])[0])["value"],
    );
    let note: string | null = null;
    if (event.event === "whatsapp.status") {
      let matched = true;
      for (const status of list(value["statuses"]))
        matched = (await applyStatus(db, status)) && matched;
      if (!matched) {
        if (Date.now() - new Date(event.received_at).getTime() < UNMATCHED_GIVE_UP_MS) {
          await db
            .from("whatsapp_webhook_events")
            .update({ ...attempt, processing_error: null })
            .eq("id", event.id);
          return "deferred";
        }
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

/** Recovery for deliveries left unfinished; least recently tried first so blocked rows cannot starve the rest. */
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

export async function receiveWebhook(
  db: Db,
  deliveryId: string,
  eventName: string,
  payload: unknown,
) {
  const { data: inserted, error } = await db
    .from("whatsapp_webhook_events")
    .insert({
      delivery_id: deliveryId,
      event: eventName,
      payload: (payload ?? {}) as NonNullable<Json>,
    })
    .select("*")
    .single();
  let event = inserted;
  if (error) {
    if (error.code !== "23505") throw new Error(error.message);
    const existing = await db
      .from("whatsapp_webhook_events")
      .select("*")
      .eq("delivery_id", deliveryId)
      .single();
    if (existing.error) throw new Error(existing.error.message);
    event = existing.data;
  }
  if (!event) throw new Error("Aviso não foi salvo.");
  return processEvent(db, event);
}

// ---- Panel operations (caller already verified by the dashboard session)

function toDto(row: ScheduleRow) {
  const deliveryError = whatsappDeliveryError(row.last_error);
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
    templateStatus: row.template_status,
    lastSentAt: row.last_sent_at,
    lastStatus: row.last_status,
    lastError: deliveryError.message,
    errorActionUrl: deliveryError.actionUrl,
    lastReport: row.last_report,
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
  return { connected: whatsappConnected(), schedules: (data ?? []).map(toDto) };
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
    const current = await ownSchedule(identity, input.id);
    let template = { name: current.template_name, status: current.template_status };
    const sameText = input.mode === "ai" || current.message === input.message;
    if (current.mode !== input.mode || !sameText || !current.template_name) {
      await deleteTemplate(current.template_name);
      template = await createTemplate(input.message, input.mode);
    }
    const { error } = await identity.supabase
      .from("whatsapp_schedules")
      .update({ ...fields, template_name: template.name, template_status: template.status })
      .eq("id", input.id)
      .eq("user_id", identity.userId);
    if (error) throw new Error("Não foi possível salvar o número.");
    return { id: input.id };
  }
  const template = await createTemplate(input.message, input.mode);
  const { data, error } = await identity.supabase
    .from("whatsapp_schedules")
    .insert({
      ...fields,
      user_id: identity.userId,
      template_name: template.name,
      template_status: template.status,
    })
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
  const current = await ownSchedule(identity, id);
  const { error } = await identity.supabase
    .from("whatsapp_schedules")
    .delete()
    .eq("id", id)
    .eq("user_id", identity.userId);
  if (error) throw new Error("Não foi possível excluir o número.");
  await deleteTemplate(current.template_name);
  return { id };
}

export async function sendScheduleNow(identity: ChatIdentity, id: string) {
  if (!whatsappConnected()) throw new Error(NOT_CONNECTED);
  const current = await ownSchedule(identity, id);
  return sendScheduleMessage(identity.supabase, current);
}
