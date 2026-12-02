import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { requireChatInferenceBilling } from "./chat-billing-policy";

describe("ChatGPT subscription-only billing", () => {
  it("blocks inference before a paid model can run without ChatGPT plan authorization", () => {
    let modelCalls = 0;
    assert.throws(() => {
      requireChatInferenceBilling();
      modelCalls += 1;
    });
    assert.equal(modelCalls, 0);
  });
});