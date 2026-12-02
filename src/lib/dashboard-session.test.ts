import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DASHBOARD_OWNER_ID,
  issueDashboardSession,
  verifyDashboardSession,
} from "./dashboard-session";

const secret = "test-signing-secret-not-used-by-the-application";
const loginTime = new Date("2026-12-02T12:46:00Z");

describe("Single dashboard and chat login", () => {
  it("authorizes the same account for chat after the panel login, without another credential", async () => {
    const session = await issueDashboardSession(secret, loginTime);
    assert.deepEqual(await verifyDashboardSession(session.token, secret, loginTime.getTime()), {
      userId: DASHBOARD_OWNER_ID,
      expiresAt: new Date("2026-12-03T03:00:00Z").getTime(),
    });
  });

  it("does not authorize the old client-side authorized flag or a missing session", async () => {
    assert.equal(await verifyDashboardSession("authorized", secret), null);
    assert.equal(await verifyDashboardSession(undefined, secret), null);
  });

  it("expires the panel and chat session together at midnight in Brasilia", async () => {
    const session = await issueDashboardSession(secret, loginTime);
    assert.notEqual(
      await verifyDashboardSession(session.token, secret, Date.parse("2026-12-03T02:59:59Z")),
      null,
    );
    assert.equal(
      await verifyDashboardSession(session.token, secret, Date.parse("2026-12-03T03:00:00Z")),
      null,
    );
  });

  it("rejects a forged expiry or signature before granting chat access", async () => {
    const session = await issueDashboardSession(secret, loginTime);
    const forged = session.token.replace(
      String(session.expiresAt),
      String(session.expiresAt + 86400000),
    );
    assert.equal(await verifyDashboardSession(forged, secret, loginTime.getTime()), null);
    assert.equal(
      await verifyDashboardSession(session.token, "different-secret", loginTime.getTime()),
      null,
    );
  });
});
