// Runs the real scheduler against an in-memory database with simulated Meta and Z-API Omni answers; nothing is sent.
import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { ChatIdentity } from "./chat-access.server";
import { receiveWebhook, receiveZapiWebhook, runTick, sendScheduleNow } from "./whatsapp.server";

type Row = Record<string, unknown>;
const UNIQUE: Record<string, string[][]> = {
  whatsapp_messages: [["schedule_id", "scheduled_for"], ["provider_message_id"], ["meta_message_id"]],
  whatsapp_webhook_events: [["delivery_id"]],
};
let tables: Record<string, Row[]>;
let seq = 0;

type Result = { data: unknown; error: { code: string; message: string } | null; count?: number };
class Query {
  private filters: ((row: Row) => boolean)[] = [];
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row = {};
  private sort: { key: string; ascending: boolean } | null = null;
  private max = Infinity;
  private one: "single" | "maybe" | null = null;
  constructor(private table: string) {}
  select() { return this; }
  insert(payload: Row) { this.op = "insert"; this.payload = payload; return this; }
  update(payload: Row) { this.op = "update"; this.payload = payload; return this; }
  delete() { this.op = "delete"; return this; }
  private where(test: (row: Row) => boolean) { this.filters.push(test); return this; }
  eq(key: string, value: unknown) { return this.where((row) => row[key] === value); }
  neq(key: string, value: unknown) { return this.where((row) => row[key] !== value); }
  in(key: string, values: unknown[]) { return this.where((row) => values.includes(row[key])); }
  is(key: string, value: unknown) { return this.where((row) => (row[key] ?? null) === value); }
  lte(key: string, value: string) { return this.where((row) => typeof row[key] === "string" && (row[key] as string) <= value); }
  lt(key: string, value: string) { return this.where((row) => typeof row[key] === "string" && (row[key] as string) < value); }
  gte(key: string, value: string) { return this.where((row) => typeof row[key] === "string" && (row[key] as string) >= value); }
  order(key: string, options?: { ascending?: boolean }) { this.sort = { key, ascending: options?.ascending ?? true }; return this; }
  limit(n: number) { this.max = n; return this; }
  single() { this.one = "single"; return this; }
  maybeSingle() { this.one = "maybe"; return this; }
  private run(): Result {
    const rows = (tables[this.table] ??= []);
    let result: Row[];
    if (this.op === "insert") {
      const row: Row = {
        id: `id-${++seq}`, created_at: new Date(Date.UTC(2026, 0, 1) + seq * 1000).toISOString(),
        attempts: 0, body: null, report: null, error: null, expires_at: null, locked_at: null, scheduled_for: null,
        provider_message_id: null, provider_queue_id: null, meta_status: null, meta_message_id: null, meta_error: null, processed_at: null, last_attempt_at: null,
        received_at: new Date().toISOString(), ...this.payload,
      };
      for (const keys of UNIQUE[this.table] ?? [])
        if (keys.every((key) => row[key] != null) && rows.some((other) => keys.every((key) => other[key] === row[key])))
          return { data: null, error: { code: "23505", message: "duplicate key" } };
      rows.push(row);
      result = [row];
    } else {
      result = rows.filter((row) => this.filters.every((test) => test(row)));
      if (this.op === "update") for (const row of result) Object.assign(row, this.payload);
      if (this.sort) {
        const { key, ascending } = this.sort;
        result = [...result].sort((a, b) => String(a[key] ?? "").localeCompare(String(b[key] ?? "")) * (ascending ? 1 : -1));
      }
      result = result.slice(0, this.max);
    }
    const copies = result.map((row) => ({ ...row }));
    if (this.one) return { data: copies[0] ?? null, error: null, count: copies.length };
    return { data: copies, error: null, count: copies.length };
  }
  then(resolve?: ((value: Result) => unknown) | null, reject?: ((reason: unknown) => unknown) | null) {
    return Promise.resolve().then((): Result => this.run()).then(resolve, reject);
  }
}
const db = { from: (table: string) => new Query(table) } as unknown as SupabaseClient<Database>;

let connected = false;
let omni: "ok" | "timeout" | "unsubscribed" = "ok";
let meta: "ok" | "reject" | "timeout" = "ok";
let omniSends: { recipient: { identifier: string }; content: unknown }[] = [];
let metaSends: { to: string; type: string }[] = [];
const realFetch = globalThis.fetch;
const messages = () => tables["whatsapp_messages"] ?? [];
const first = () => messages()[0] ?? {};
const identity = { supabase: db, userId: "user-1" } as unknown as ChatIdentity;
const CURRENCY =
  "Message failed to send because your WhatsApp Business account currency is not configured.";

function addSchedule(patch: Row = {}) {
  const row: Row = {
    id: "schedule-1", user_id: "user-1", active: true, mode: "fixed", name: "Galpão", phone: "5511958195475",
    message: "Bom dia!", selected_sheets: [], start_at: "2026-12-14T10:00:00.000Z", interval_value: 1, interval_unit: "days",
    weekdays: [0, 1, 2, 3, 4, 5, 6], window_start: "07:00", window_end: "16:30", next_run_at: "2026-12-14T10:00:00.000Z",
    template_name: null, template_status: null,
    last_status: null, last_error: null, last_sent_at: null, last_report: null, ...patch,
  };
  (tables["whatsapp_schedules"] ??= []).push(row);
  return row;
}

/** A Meta status callback as forwarded by Lovable. */
function metaStatus(id: string, status: string, code?: number, detail?: string) {
  return {
    entry: [{ changes: [{ value: { statuses: [{
      id, status, timestamp: "1797242400", recipient_id: "5511958195475",
      ...(code ? { errors: [{ code, title: "error", error_data: { details: detail ?? "failed" } }] } : {}),
    }] } }] }],
  };
}

beforeEach(() => {
  tables = {};
  seq = 0;
  connected = true;
  omni = "ok";
  meta = "ok";
  omniSends = [];
  metaSends = [];
  Object.assign(process.env, {
    ZAPI_INSTANCE_ID: "instance", ZAPI_SECRET_KEY: "secret", LOVABLE_API_KEY: "lovable", WHATSAPP_API_KEY: "connection",
  });
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    if (url.startsWith("https://connector-gateway.lovable.dev/whatsapp/")) {
      assert.equal(headers.get("Authorization"), "Bearer lovable");
      assert.equal(headers.get("X-Connection-Api-Key"), "connection");
      assert.ok(url.endsWith("/messages"), "only the send call is expected on the official route");
      metaSends.push(JSON.parse(String(init?.body)));
      if (meta === "timeout") throw new DOMException("timed out", "TimeoutError");
      if (meta === "reject")
        return Response.json({ error: { code: 131042, message: "Business eligibility payment issue", error_data: { details: CURRENCY } } }, { status: 400 });
      return Response.json({ messages: [{ id: `wamid.${metaSends.length}` }] });
    }
    assert.equal(headers.get("Authorization"), "Bearer secret");
    assert.ok(url.startsWith("https://api.omni.z-api.io/v1/channels/instance/"), "never the classic Z-API host");
    assert.equal(headers.get("Client-Token"), null);
    if (url.endsWith("/zapi/status")) return Response.json({ connected, smartphoneConnected: connected });
    if (url.endsWith("/send-text")) {
      omniSends.push(JSON.parse(String(init?.body)));
      if (omni === "timeout") throw new DOMException("timed out", "TimeoutError");
      if (omni === "unsubscribed") return Response.json({ code: "NEED_SIGN_ZAPI", message: "Subscription required" }, { status: 403 });
      return Response.json({ messageId: `M${omniSends.length}` });
    }
    throw new Error(`unexpected request ${url.split("/").at(-1)}`);
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("Principal: WhatsApp Business oficial", () => {
  it("envio aceito pelo oficial não usa a reserva e só vira entregue com o aviso da Meta", async () => {
    const schedule = addSchedule();
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    await runTick(db, new Date("2026-12-14T10:01:30.000Z"));
    assert.equal(metaSends.length, 1);
    assert.deepEqual(metaSends[0], {
      messaging_product: "whatsapp", to: "5511958195475", type: "text",
      text: { body: "*Mensagem Automatica:*\nBom dia!" },
    });
    assert.equal(omniSends.length, 0);
    assert.equal(messages().length, 1);
    assert.equal(first()["status"], "accepted");
    assert.equal(first()["provider"], "meta");
    assert.equal(first()["meta_status"], "accepted");
    assert.equal(schedule["last_status"], "accepted");

    await receiveWebhook(db, "d-1", "whatsapp.status", metaStatus("wamid.1", "delivered"));
    await runTick(db, new Date("2026-12-14T10:02:30.000Z"));
    assert.equal(first()["status"], "delivered");
    assert.equal(first()["meta_status"], "delivered");
    assert.equal(omniSends.length, 0);
  });

  it("com modelo aprovado, o relatório da IA sai pelo modelo e a reserva recebe o mesmo texto guardado", async () => {
    addSchedule({ template_name: "golfield_96e77e5e5377", template_status: "APPROVED" });
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    assert.deepEqual(metaSends[0], {
      messaging_product: "whatsapp", to: "5511958195475", type: "template",
      template: { name: "golfield_96e77e5e5377", language: { code: "pt_BR" } },
    });
    assert.equal(first()["sent_via"], "template");
    assert.equal(first()["body"], "*Mensagem Automatica:*\nBom dia!");
  });

  it("sem resposta do oficial fica a confirmar e nunca cai na reserva às cegas", async () => {
    addSchedule();
    meta = "timeout";
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    meta = "ok";
    await runTick(db, new Date("2026-12-14T10:01:30.000Z"));
    await runTick(db, new Date("2026-12-14T10:20:00.000Z"));
    assert.equal(metaSends.length, 1);
    assert.equal(omniSends.length, 0);
    assert.equal(first()["status"], "unconfirmed");
    assert.equal(first()["meta_status"], "unconfirmed");
    assert.equal(first()["provider"], "meta");
  });
});

describe("Reserva: Z-API Omni após falha confirmada do oficial", () => {
  it("recusa do oficial por moeda (131042) envia uma única vez pela reserva", async () => {
    const schedule = addSchedule();
    meta = "reject";
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    await runTick(db, new Date("2026-12-14T10:01:30.000Z"));
    assert.equal(metaSends.length, 1);
    assert.equal(omniSends.length, 1);
    assert.deepEqual(omniSends[0], {
      recipient: { identifier: "5511958195475" },
      content: { type: "TEXT", body: { message: "*Mensagem Automatica:*\nBom dia!" } },
    });
    assert.equal(messages().length, 1);
    assert.equal(first()["status"], "accepted");
    assert.equal(first()["provider"], "zapi");
    assert.equal(first()["provider_message_id"], "M1");
    assert.equal(first()["meta_status"], "failed");
    assert.match(String(first()["meta_error"]), /moeda da conta WhatsApp Business/);
    assert.equal(schedule["last_status"], "accepted");
  });

  it("falha avisada pela Meta depois do aceite (131047) passa para a reserva, e avisos repetidos não duplicam", async () => {
    addSchedule();
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    assert.equal(first()["status"], "accepted");
    const failed = metaStatus("wamid.1", "failed", 131047, "Re-engagement message");
    const at = new Date("2026-12-14T10:00:40.000Z");
    assert.equal(await receiveWebhook(db, "d-1", "whatsapp.status", failed, at), "done");
    assert.equal(first()["status"], "pending");
    assert.equal(first()["provider"], "zapi");
    assert.equal(first()["meta_status"], "failed");
    assert.match(String(first()["meta_error"]), /24 horas/);
    assert.equal(omniSends.length, 0);
    // The same delivery again, and Meta repeating the status under a new delivery id.
    assert.equal(await receiveWebhook(db, "d-1", "whatsapp.status", failed, at), "done");
    await receiveWebhook(db, "d-2", "whatsapp.status", failed, at);

    await Promise.all([
      runTick(db, new Date("2026-12-14T10:01:30.000Z")),
      runTick(db, new Date("2026-12-14T10:01:30.000Z")),
    ]);
    await receiveWebhook(db, "d-3", "whatsapp.status", failed, at);
    await runTick(db, new Date("2026-12-14T10:02:30.000Z"));
    assert.equal(metaSends.length, 1);
    assert.equal(omniSends.length, 1);
    assert.equal(messages().length, 1);
    assert.equal(first()["status"], "accepted");
    assert.equal(first()["provider_message_id"], "M1");
    assert.equal(first()["meta_message_id"], "wamid.1");
  });

  it("a falha da Meta que chega antes de o envio ser registrado é aplicada depois, sem perder a reserva", async () => {
    addSchedule();
    const failed = metaStatus("wamid.1", "failed", 131042, CURRENCY);
    const at = new Date("2026-12-14T10:00:10.000Z");
    assert.equal(await receiveWebhook(db, "d-1", "whatsapp.status", failed, at), "deferred");
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    await runTick(db, new Date("2026-12-14T10:01:30.000Z"));
    assert.equal(metaSends.length, 1);
    assert.equal(omniSends.length, 1);
    assert.equal(first()["provider"], "zapi");
  });

  it("mensagem já entregue pelo oficial nunca vai para a reserva", async () => {
    addSchedule();
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    await receiveWebhook(db, "d-1", "whatsapp.status", metaStatus("wamid.1", "delivered"));
    await receiveWebhook(db, "d-2", "whatsapp.status", metaStatus("wamid.1", "failed", 131047));
    await runTick(db, new Date("2026-12-14T10:01:30.000Z"));
    assert.equal(first()["status"], "delivered");
    assert.equal(omniSends.length, 0);
  });

  it("com a reserva desconectada, aguarda sem repetir o oficial e envia uma única vez ao reconectar", async () => {
    const schedule = addSchedule();
    meta = "reject";
    connected = false;
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    await runTick(db, new Date("2026-12-14T10:01:30.000Z"));
    assert.equal(metaSends.length, 1);
    assert.equal(omniSends.length, 0);
    assert.equal(first()["status"], "waiting_connection");
    assert.equal(first()["meta_status"], "failed");
    assert.equal(first()["expires_at"], "2026-12-14T19:30:00.000Z");
    assert.equal(schedule["last_status"], "waiting_connection");
    assert.equal(schedule["next_run_at"], "2026-12-15T10:00:00.000Z");

    connected = true;
    await runTick(db, new Date("2026-12-14T13:00:00.000Z"));
    await runTick(db, new Date("2026-12-14T13:01:00.000Z"));
    assert.equal(metaSends.length, 1);
    assert.equal(omniSends.length, 1);
    assert.equal(first()["status"], "accepted");
  });

  it("se os dois caminhos falham até o fim do horário, o envio do dia é encerrado sem sair", async () => {
    addSchedule();
    meta = "reject";
    connected = false;
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    connected = true;
    await runTick(db, new Date("2026-12-14T19:31:00.000Z"));
    assert.equal(omniSends.length, 0);
    assert.equal(first()["status"], "expired");
    assert.match(String(first()["error"]), /oficial falhou e a reserva/);
  });

  it("reserva sem assinatura ativa tenta de novo a cada 15 minutos, dentro do prazo", async () => {
    addSchedule();
    meta = "reject";
    omni = "unsubscribed";
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    assert.equal(first()["status"], "pending");
    assert.equal(first()["next_attempt_at"], "2026-12-14T10:15:30.000Z");
    await runTick(db, new Date("2026-12-14T10:05:00.000Z"));
    assert.equal(omniSends.length, 1);
    omni = "ok";
    await runTick(db, new Date("2026-12-14T10:16:00.000Z"));
    assert.equal(metaSends.length, 1);
    assert.equal(omniSends.length, 2);
    assert.equal(first()["status"], "accepted");
  });

  it("sem resposta da reserva fica a confirmar e não é reenviada sozinha; o aviso de entrega resolve", async () => {
    addSchedule({ next_run_at: new Date().toISOString(), window_start: null, window_end: null });
    meta = "reject";
    omni = "timeout";
    await runTick(db, new Date());
    omni = "ok";
    await runTick(db, new Date(Date.now() + 60_000));
    assert.equal(omniSends.length, 1);
    assert.equal(first()["status"], "unconfirmed");
    const payload = { type: "DeliveryCallback", phone: "551158195475", messageId: "M9", zaapId: "Z9", momment: Date.now(), instanceId: "instance" };
    assert.equal(await receiveZapiWebhook(db, payload, JSON.stringify(payload)), "done");
    assert.equal(await receiveZapiWebhook(db, payload, JSON.stringify(payload)), "done");
    assert.equal(first()["status"], "sent");
    const read = { type: "MessageStatusCallback", status: "READ", ids: ["M9"], momment: Date.now(), instanceId: "instance" };
    assert.equal(await receiveZapiWebhook(db, read, JSON.stringify(read)), "done");
    assert.equal(first()["status"], "read");
    assert.equal(omniSends.length, 1);
  });

  it("não guarda avisos sobre conversas que não são deste painel", async () => {
    const other = { type: "MessageStatusCallback", status: "READ", ids: ["OUTRA"], phone: "5511999990000", momment: Date.now() };
    assert.equal(await receiveZapiWebhook(db, other, JSON.stringify(other)), "ignored");
    assert.equal((tables["whatsapp_webhook_events"] ?? []).length, 0);
  });

  it("o envio seguinte substitui o anterior que ainda não saiu, sem acumular mensagens", async () => {
    addSchedule({ interval_value: 3, interval_unit: "hours" });
    meta = "reject";
    connected = false;
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    await runTick(db, new Date("2026-12-14T13:00:30.000Z"));
    connected = true;
    await runTick(db, new Date("2026-12-14T13:05:00.000Z"));
    assert.deepEqual(messages().map((message) => message["status"]), ["expired", "accepted"]);
    assert.equal(omniSends.length, 1);
  });
});

describe("Enviar agora", () => {
  it("segue a mesma prioridade e informa o caminho usado", async () => {
    addSchedule();
    assert.deepEqual(await sendScheduleNow(identity, "schedule-1"), { ok: true, route: "official", error: null });
    assert.equal(omniSends.length, 0);
    assert.equal(first()["kind"], "manual");
    meta = "reject";
    assert.deepEqual(await sendScheduleNow(identity, "schedule-1"), { ok: true, route: "fallback", error: null });
    assert.equal(metaSends.length, 2);
    assert.equal(omniSends.length, 1);
  });

  it("tocar duas vezes com os dois caminhos indisponíveis mantém uma única ocorrência e não repete o oficial", async () => {
    addSchedule({ next_run_at: "2099-01-01T10:00:00.000Z" });
    meta = "reject";
    connected = false;
    const one = await sendScheduleNow(identity, "schedule-1");
    const two = await sendScheduleNow(identity, "schedule-1");
    assert.equal(one.ok, false);
    assert.match(one.error ?? "", /Oficial: .*Reserva: /);
    assert.equal(two.ok, false);
    assert.equal(messages().length, 1);
    assert.equal(metaSends.length, 1);
    assert.equal(omniSends.length, 0);
    connected = true;
    await runTick(db, new Date());
    assert.equal(omniSends.length, 1);
    assert.equal(first()["status"], "accepted");
  });

  it("não inicia outro envio enquanto o anterior está a confirmar", async () => {
    addSchedule();
    meta = "timeout";
    await sendScheduleNow(identity, "schedule-1");
    meta = "ok";
    await assert.rejects(sendScheduleNow(identity, "schedule-1"), /a confirmar/);
    assert.equal(metaSends.length, 1);
    assert.equal(omniSends.length, 0);
  });
});
