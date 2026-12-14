// Runs the real scheduler against an in-memory database and a simulated Z-API, without sending anything.
import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { receiveZapiWebhook, runTick } from "./whatsapp.server";

type Row = Record<string, unknown>;
const UNIQUE: Record<string, string[][]> = {
  whatsapp_messages: [["schedule_id", "scheduled_for"], ["provider_message_id"]],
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
        provider_message_id: null, provider_queue_id: null, processed_at: null, last_attempt_at: null,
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
let sendBehaviour: "ok" | "timeout" = "ok";
let sends: { phone: string; message: string }[] = [];
const realFetch = globalThis.fetch;
const messages = () => tables["whatsapp_messages"] ?? [];

function addSchedule(patch: Row = {}) {
  const row: Row = {
    id: "schedule-1", user_id: "user-1", active: true, mode: "fixed", name: "Galpão", phone: "5511958195475",
    message: "Bom dia!", selected_sheets: [], start_at: "2026-12-14T10:00:00.000Z", interval_value: 1, interval_unit: "days",
    weekdays: [0, 1, 2, 3, 4, 5, 6], window_start: "07:00", window_end: "16:30", next_run_at: "2026-12-14T10:00:00.000Z",
    last_status: null, last_error: null, last_sent_at: null, last_report: null, ...patch,
  };
  (tables["whatsapp_schedules"] ??= []).push(row);
  return row;
}

beforeEach(() => {
  tables = {};
  seq = 0;
  connected = false;
  sendBehaviour = "ok";
  sends = [];
  Object.assign(process.env, { ZAPI_INSTANCE_ID: "instance", ZAPI_SECRET_KEY: "secret" });
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer secret");
    assert.ok(url.startsWith("https://api.omni.z-api.io/v1/channels/instance/"));
    if (url.endsWith("/zapi/status")) return Response.json({ connected, smartphoneConnected: connected });
    if (url.endsWith("/send-text")) {
      sends.push(JSON.parse(String(init?.body)));
      if (sendBehaviour === "timeout") throw new DOMException("timed out", "TimeoutError");
      return Response.json({ messageId: `M${sends.length}` });
    }
    throw new Error(`unexpected request ${url.split("/").at(-1)}`);
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("Envio automático pelo dispositivo conectado", () => {
  it("recusa do canal desconectado mantém o envio aguardando a conexão", async () => {
    const { zapiSendText } = await import("./zapi.server");
    globalThis.fetch = (async () =>
      Response.json(
        { code: "BUSINESS_RULE_VIOLATION", subCode: "CHANNEL_DISCONNECTED", message: "Channel is disconnected" },
        { status: 422 },
      )) as typeof fetch;
    const outcome = await zapiSendText("5511958195475", "oi");
    assert.equal(outcome.kind, "rejected");
    assert.equal(outcome.kind === "rejected" && outcome.disconnected, true);
  });

  it("guarda o envio do dia enquanto o aparelho está desconectado e envia uma única vez ao reconectar", async () => {
    const schedule = addSchedule();
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    await runTick(db, new Date("2026-12-14T10:01:30.000Z"));
    assert.equal(messages().length, 1);
    assert.equal(messages()[0]?.["status"], "waiting_connection");
    assert.equal(messages()[0]?.["expires_at"], "2026-12-14T19:30:00.000Z");
    assert.equal(schedule["last_status"], "waiting_connection");
    assert.equal(schedule["next_run_at"], "2026-12-15T10:00:00.000Z");
    assert.equal(sends.length, 0);

    connected = true;
    await runTick(db, new Date("2026-12-14T13:00:00.000Z"));
    await runTick(db, new Date("2026-12-14T13:01:00.000Z"));
    assert.equal(sends.length, 1);
    assert.deepEqual(sends[0], {
      recipient: { identifier: "5511958195475" },
      content: { type: "TEXT", body: { message: "*Mensagem Automatica:*\nBom dia!" } },
    });
    assert.equal(messages().length, 1);
    assert.equal(messages()[0]?.["status"], "accepted");
    assert.equal(messages()[0]?.["provider_message_id"], "M1");
    assert.equal(schedule["last_status"], "accepted");
  });

  it("não envia depois do fim do horário de funcionamento do dia", async () => {
    addSchedule();
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    connected = true;
    await runTick(db, new Date("2026-12-14T19:31:00.000Z"));
    assert.equal(sends.length, 0);
    assert.equal(messages()[0]?.["status"], "expired");
  });

  it("sem resposta do serviço fica a confirmar e nunca é reenviada sozinha", async () => {
    addSchedule();
    connected = true;
    sendBehaviour = "timeout";
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    sendBehaviour = "ok";
    await runTick(db, new Date("2026-12-14T10:01:30.000Z"));
    await runTick(db, new Date("2026-12-14T10:20:00.000Z"));
    assert.equal(sends.length, 1);
    assert.equal(messages()[0]?.["status"], "unconfirmed");
    assert.equal(messages()[0]?.["body"], "*Mensagem Automatica:*\nBom dia!");
  });

  it("um envio a confirmar é resolvido pelo aviso de entrega do mesmo número", async () => {
    addSchedule();
    connected = true;
    sendBehaviour = "timeout";
    await runTick(db, new Date());
    const payload = { type: "DeliveryCallback", phone: "551158195475", messageId: "M9", zaapId: "Z9", momment: Date.now(), instanceId: "instance" };
    assert.equal(await receiveZapiWebhook(db, payload, JSON.stringify(payload)), "done");
    assert.equal(messages()[0]?.["status"], "sent");
    const read = { type: "MessageStatusCallback", status: "READ", ids: ["M9"], momment: Date.now(), instanceId: "instance" };
    assert.equal(await receiveZapiWebhook(db, read, JSON.stringify(read)), "done");
    assert.equal(messages()[0]?.["status"], "read");
  });

  it("não guarda avisos sobre conversas que não são deste painel", async () => {
    const other = { type: "MessageStatusCallback", status: "READ", ids: ["OUTRA"], phone: "5511999990000", momment: Date.now() };
    assert.equal(await receiveZapiWebhook(db, other, JSON.stringify(other)), "ignored");
    const received = { type: "ReceivedCallback", phone: "5511999990000", text: { message: "oi" } };
    assert.equal(await receiveZapiWebhook(db, received, JSON.stringify(received)), "ignored");
    assert.equal((tables["whatsapp_webhook_events"] ?? []).length, 0);
  });

  it("o envio seguinte substitui o anterior que ainda não saiu, sem acumular mensagens", async () => {
    addSchedule({ interval_value: 3, interval_unit: "hours" });
    await runTick(db, new Date("2026-12-14T10:00:30.000Z"));
    await runTick(db, new Date("2026-12-14T13:00:30.000Z"));
    connected = true;
    await runTick(db, new Date("2026-12-14T13:05:00.000Z"));
    assert.deepEqual(messages().map((message) => message["status"]), ["expired", "accepted"]);
    assert.equal(sends.length, 1);
  });
});
