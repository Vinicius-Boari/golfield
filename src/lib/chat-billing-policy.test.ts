import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CHATGPT_PLAN_SCOPE, requireChatInferenceBilling } from "./chat-billing-policy";

describe("ChatGPT subscription-only billing", () => {
  it("blocks inference when no ChatGPT account is connected", () => {
    assert.throws(() => requireChatInferenceBilling(null));
  });
  it("blocks inference when the account did not grant ChatGPT plan usage", () => {
    assert.throws(() =>
      requireChatInferenceBilling({ hasTokens: true, scopes: ["openid", "email", "profile"] }),
    );
  });
  it("blocks inference after the account was disconnected", () => {
    assert.throws(() => requireChatInferenceBilling({ hasTokens: false, scopes: [CHATGPT_PLAN_SCOPE] }));
  });
  it("allows inference only with the ChatGPT plan permission", () => {
    assert.doesNotThrow(() =>
      requireChatInferenceBilling({ hasTokens: true, scopes: ["openid", CHATGPT_PLAN_SCOPE] }),
    );
  });
});
