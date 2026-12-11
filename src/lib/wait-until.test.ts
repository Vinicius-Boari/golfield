import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getWaitUntil, startBackgroundWork, waitUntilStore } from "./wait-until";

describe("WhatsApp background execution", () => {
  it("uses Nitro's request context without needing the custom server entry", async () => {
    const retained: Promise<unknown>[] = [];
    const request = Object.assign(new Request("https://golfield.app/api/public/whatsapp/tick"), {
      waitUntil(promise: Promise<unknown>) {
        assert.equal(this, request);
        retained.push(promise);
      },
    });
    let finish!: () => void;
    let complete = false;
    const gate = new Promise<void>((resolve) => { finish = resolve; });
    assert.equal(startBackgroundWork(request, async () => { await gate; complete = true; }), true);
    assert.equal(complete, false, "HTTP acknowledgement must not wait for the report");
    assert.equal(retained.length, 1);
    finish();
    await retained[0];
    assert.equal(complete, true, "retained work finishes after acknowledgement");
  });

  it("does not start or claim work when background execution is unavailable", () => {
    let calls = 0;
    assert.equal(startBackgroundWork(new Request("https://golfield.app"), async () => { calls++; }), false);
    assert.equal(calls, 0);
  });

  it("preserves the custom worker context fallback", () => {
    const retained: Promise<unknown>[] = [];
    waitUntilStore.run((promise) => { retained.push(promise); }, () => {
      assert.equal(startBackgroundWork(new Request("https://golfield.app"), async () => {}), true);
    });
    assert.equal(retained.length, 1);
    assert.equal(getWaitUntil(), undefined);
  });
});