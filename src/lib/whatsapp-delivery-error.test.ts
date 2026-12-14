import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { whatsappDeliveryError } from "./whatsapp-delivery-error";

const url = "https://business.facebook.com/billing_hub/accounts/details/?business_id=123&asset_id=456&wizard_name=CHANGE_COUNTRY_CURRENCY&account_type=whatsapp-business-account";
const detail = `Message failed to send because your WhatsApp Business account currency is not configured. Visit ${url} to resolve this issue.`;

describe("WhatsApp delivery error guidance", () => {
  it("identifies the reported currency cause and keeps Meta's account-specific action", () => {
    const result = whatsappDeliveryError(detail);
    assert.match(result.message ?? "", /moeda da conta WhatsApp Business/);
    assert.equal(result.actionUrl, url);
  });
  it("does not infer a currency problem from payment code 131042 alone", () => {
    assert.deepEqual(whatsappDeliveryError("131042: Business eligibility payment issue"), {
      message: "131042: Business eligibility payment issue", actionUrl: null,
    });
  });
  it("does not expose an action for another domain or billing action", () => {
    for (const invalid of [url.replace("business.facebook.com", "business.facebook.com.evil.test"), url.replace("CHANGE_COUNTRY_CURRENCY", "OTHER"), url.replace("https://", "https://user@")]) {
      assert.equal(whatsappDeliveryError(detail.replace(url, invalid)).actionUrl, null);
    }
  });
  it("explains currency errors without inventing a missing action URL", () => {
    assert.equal(whatsappDeliveryError("currency is not configured").actionUrl, null);
  });
  it("preserves unrelated failures and empty states", () => {
    assert.deepEqual(whatsappDeliveryError("A IA não conseguiu montar a mensagem."), {
      message: "A IA não conseguiu montar a mensagem.", actionUrl: null,
    });
    assert.deepEqual(whatsappDeliveryError(null), { message: null, actionUrl: null });
  });
});