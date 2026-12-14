import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SEND_ATTEMPTS,
  classifyMetaResponse,
  afterSend,
  classifySendResponse,
  planOccurrence,
  retryDelayMs,
  samePhone,
  zapiDeliveryIsUncertain,
  zapiMessageState,
} from "./whatsapp-occurrence";
import { occurrenceDeadline } from "./whatsapp-schedule";

const now = new Date("2026-12-14T10:05:00.000Z");

describe("Envio pendente de WhatsApp", () => {
  it("vale até o fim do horário de funcionamento do dia", () => {
    const sevenInBrazil = new Date("2026-12-14T10:00:00.000Z");
    assert.equal(
      occurrenceDeadline(sevenInBrazil, { start: "07:00", end: "16:30" }).toISOString(),
      "2026-12-14T19:30:00.000Z",
    );
  });
  it("sem horário de funcionamento, vale até o fim do dia no Brasil", () => {
    assert.equal(
      occurrenceDeadline(new Date("2026-12-14T10:00:00.000Z")).toISOString(),
      "2026-12-15T02:59:59.999Z",
    );
  });
  it("com o aparelho desconectado fica aguardando, e é enviada ao reconectar", () => {
    const occurrence = { expiresAt: "2026-12-14T19:30:00.000Z", kind: "scheduled" };
    assert.equal(planOccurrence(occurrence, { now, scheduleActive: true, ready: false }), "wait");
    assert.equal(planOccurrence(occurrence, { now, scheduleActive: true, ready: true }), "send");
  });
  it("depois do prazo não é mais enviada, mesmo com o aparelho conectado", () => {
    const occurrence = { expiresAt: "2026-12-14T10:00:00.000Z", kind: "scheduled" };
    assert.equal(planOccurrence(occurrence, { now, scheduleActive: true, ready: true }), "expire");
  });
  it("não sai se o envio foi pausado; o envio manual ignora a pausa", () => {
    const context = { now, scheduleActive: false, ready: true };
    assert.equal(planOccurrence({ expiresAt: null, kind: "scheduled" }, context), "cancel");
    assert.equal(planOccurrence({ expiresAt: null, kind: "manual" }, context), "send");
  });
});

describe("Resultado do envio pela Z-API", () => {
  it("resposta com identificador é envio aceito e nunca é repetido", () => {
    const outcome = classifySendResponse(200, { zaapId: "Z1", messageId: "M1", id: "M1" }, "");
    assert.deepEqual(outcome, { kind: "accepted", messageId: "M1", queueId: "Z1" });
    assert.deepEqual(afterSend(outcome, 1, now), { status: "accepted", nextAttemptAt: null });
  });
  it("sem resposta ou com erro interno fica a confirmar, sem reenvio automático", () => {
    for (const outcome of [classifySendResponse(null, null, ""), classifySendResponse(502, null, "bad gateway")]) {
      assert.equal(outcome.kind, "unknown");
      assert.deepEqual(afterSend(outcome, 1, now), { status: "unconfirmed", nextAttemptAt: null });
    }
    assert.equal(classifySendResponse(200, {}, "{}").kind, "unknown");
  });
  it("recusa por desconexão volta a aguardar a conexão", () => {
    const outcome = classifySendResponse(400, { error: "You are not connected" }, "");
    assert.equal(afterSend(outcome, 1, now).status, "waiting_connection");
  });
  it("outras recusas tentam de novo com espera crescente e param no limite", () => {
    const outcome = classifySendResponse(400, { error: "Invalid request" }, "");
    assert.deepEqual(afterSend(outcome, 1, now), {
      status: "pending",
      nextAttemptAt: new Date("2026-12-14T10:06:00.000Z"),
    });
    assert.equal(retryDelayMs(3), 5 * 60_000);
    assert.equal(retryDelayMs(40), 15 * 60_000);
    assert.equal(afterSend(outcome, MAX_SEND_ATTEMPTS, now).status, "failed");
  });
  it("traduz os avisos de status e reconhece falhas incertas", () => {
    assert.equal(zapiMessageState("SENT"), "sent");
    assert.equal(zapiMessageState("RECEIVED"), "delivered");
    assert.equal(zapiMessageState("READ"), "read");
    assert.equal(zapiMessageState("OTHER"), null);
    assert.equal(zapiDeliveryIsUncertain("Timeout on send message"), true);
    assert.equal(zapiDeliveryIsUncertain("Phone number does not exist"), false);
  });
  it("reconhece o mesmo número com ou sem o nono dígito", () => {
    assert.equal(samePhone("5511958195475", "551158195475"), true);
    assert.equal(samePhone("5511958195475", "5511958195476"), false);
  });
});

describe("Resultado do envio pelo WhatsApp oficial", () => {
  it("só o identificador da mensagem conta como aceite", () => {
    assert.deepEqual(classifyMetaResponse(200, { messages: [{ id: "wamid.1" }] }, ""), {
      kind: "accepted", messageId: "wamid.1", queueId: null,
    });
    assert.equal(classifyMetaResponse(200, {}, "{}").kind, "unknown");
  });
  it("sem resposta ou com erro interno é ambíguo e não libera a reserva", () => {
    for (const outcome of [classifyMetaResponse(null, null, ""), classifyMetaResponse(503, null, ""), classifyMetaResponse(408, null, "")])
      assert.equal(outcome.kind, "unknown");
  });
  it("recusa clara (moeda 131042, fora das 24 horas 131047) é falha confirmada", () => {
    const currency = classifyMetaResponse(400, { error: { code: 131042, error_data: { details: "account currency is not configured" } } }, "");
    assert.equal(currency.kind, "rejected");
    assert.equal(currency.kind === "rejected" && currency.code, 131042);
    assert.match(currency.kind === "rejected" ? currency.detail : "", /moeda/);
    const window = classifyMetaResponse(400, { error: { code: 131047, message: "Re-engagement" } }, "");
    assert.match(window.kind === "rejected" ? window.detail : "", /24 horas/);
    assert.equal(classifyMetaResponse(401, { type: "unauthorized" }, "unauthorized").kind, "rejected");
  });
});
