// Official WhatsApp Business (Meta Cloud API) through the Lovable connector gateway: the first route of
// every automatic message. Keeps Meta's rules: approved template outside the 24-hour window (server only).
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { classifyMetaResponse, samePhone, type SendOutcome } from "./whatsapp-occurrence";
import { formatAutomaticMessage, singleLineText, type ScheduleMode } from "./whatsapp-schedule";

type Db = SupabaseClient<Database>;
type ScheduleRow = Database["public"]["Tables"]["whatsapp_schedules"]["Row"];

const GATEWAY_URL = "https://connector-gateway.lovable.dev/whatsapp";
const TEMPLATE_LANGUAGE = "pt_BR";

export function whatsappConnected() {
  return !!process.env["LOVABLE_API_KEY"] && !!process.env["WHATSAPP_API_KEY"];
}

type Answer = { status: number | null; ok: boolean; json: unknown; text: string };

/** `status` is null when no answer arrived, and 0 when the connection is not set up (nothing was sent). */
async function gateway(path: string, method: string, body?: unknown, timeoutMs = 20_000): Promise<Answer> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["WHATSAPP_API_KEY"];
  if (!lovableKey || !connectionKey) return { status: 0, ok: false, json: null, text: "" };
  try {
    const response = await fetch(`${GATEWAY_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": connectionKey,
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
    if (!response.ok)
      console.error(`WhatsApp gateway ${method} ${path.split("?")[0]} failed [${response.status}]: ${text.slice(0, 600)}`);
    return { status: response.status, ok: response.ok, json, text };
  } catch (error) {
    console.error(`WhatsApp gateway ${method} ${path.split("?")[0]} did not answer:`, error instanceof Error ? error.name : "error");
    return { status: null, ok: false, json: null, text: "" };
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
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
const AI_TEMPLATE_BODY = formatAutomaticMessage("{{1}}\n\nEnviado automaticamente pelo painel GolField.");
const AI_TEMPLATE_EXAMPLE =
  "Resumo de hoje: 42 pedidos no mês, 30 liberados, 25 entregues e 5 aguardando conferência.";

export async function createTemplate(message: string, mode: ScheduleMode) {
  if (!whatsappConnected()) return { name: null, status: null };
  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const name = `golfield_${suffix}`;
  const result = await gateway("/message_templates", "POST", {
    name,
    language: TEMPLATE_LANGUAGE,
    category: "UTILITY",
    components: [
      mode === "ai"
        ? { type: "BODY", text: AI_TEMPLATE_BODY, example: { body_text: [[AI_TEMPLATE_EXAMPLE]] } }
        : { type: "BODY", text: templateBody(message) },
    ],
  });
  if (!result.ok) return { name: null, status: "ERROR" };
  const status = record(result.json)["status"];
  return { name, status: typeof status === "string" ? status : "PENDING" };
}

export async function deleteTemplate(name: string | null) {
  if (!name || !whatsappConnected()) return;
  await gateway(`/message_templates?name=${encodeURIComponent(name)}`, "DELETE");
}

async function readTemplateStatus(name: string) {
  const result = await gateway(`/message_templates?name=${encodeURIComponent(name)}&fields=name,status`, "GET");
  if (!result.ok) return null;
  const match = list(record(result.json)["data"])
    .map(record)
    .find((t) => t["name"] === name);
  const status = match?.["status"];
  return typeof status === "string" ? status : null;
}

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
  return (data ?? []).some((event) =>
    list(
      record(record(list(record(list(record(event.payload)["entry"])[0])["changes"])[0])["value"])["messages"],
    ).some((message) => {
      const from = record(message)["from"];
      return typeof from === "string" && samePhone(from, phone);
    }),
  );
}

/**
 * One official send. `text` is the message without the automatic header (the AI report or the fixed text);
 * `body` is the complete text already stored for this occurrence.
 */
export async function metaSend(
  db: Db,
  schedule: ScheduleRow,
  text: string,
  body: string,
): Promise<{ outcome: SendOutcome; via: "template" | "text" }> {
  if (!whatsappConnected())
    return {
      via: "text",
      outcome: {
        kind: "rejected",
        detail: "O WhatsApp Business oficial não está conectado a este painel.",
        disconnected: false,
      },
    };
  const ai = schedule.mode === "ai";
  let templateStatus = schedule.template_status;
  if (schedule.template_name && templateStatus !== "APPROVED" && templateStatus !== "REJECTED") {
    const fresh = await readTemplateStatus(schedule.template_name);
    if (fresh && fresh !== templateStatus) {
      templateStatus = fresh;
      await db.from("whatsapp_schedules").update({ template_status: fresh }).eq("id", schedule.id);
    }
  }
  const viaTemplate =
    !!schedule.template_name &&
    templateStatus === "APPROVED" &&
    !(ai && (await repliedRecently(db, schedule.phone)));
  const answer = await gateway("/messages", "POST", {
    messaging_product: "whatsapp",
    to: schedule.phone,
    ...(viaTemplate
      ? {
          type: "template",
          template: {
            name: schedule.template_name,
            language: { code: TEMPLATE_LANGUAGE },
            ...(ai
              ? { components: [{ type: "body", parameters: [{ type: "text", text: singleLineText(text) }] }] }
              : {}),
          },
        }
      : { type: "text", text: { body } }),
  });
  return {
    via: viaTemplate ? "template" : "text",
    outcome: classifyMetaResponse(answer.status, answer.json, answer.text),
  };
}

export type OfficialState = {
  configured: boolean;
  ok: boolean;
  phone: string | null;
  name: string | null;
  error: string | null;
};

/** Read-only check of the official connection, for the panel. */
export async function officialState(): Promise<OfficialState> {
  const empty = { configured: true, ok: false, phone: null, name: null };
  if (!whatsappConnected()) return { ...empty, configured: false, error: null };
  const answer = await gateway("/phone_number?fields=display_phone_number,verified_name", "GET", undefined, 10_000);
  if (!answer.ok)
    return {
      ...empty,
      error:
        answer.status === null
          ? "Não foi possível consultar o WhatsApp Business oficial agora."
          : `O WhatsApp Business oficial respondeu com erro (${answer.status}). Confira a conexão em Conectores.`,
    };
  const data = record(answer.json);
  const text = (value: unknown) => (typeof value === "string" && value ? value : null);
  return { configured: true, ok: true, phone: text(data["display_phone_number"]), name: text(data["verified_name"]), error: null };
}
