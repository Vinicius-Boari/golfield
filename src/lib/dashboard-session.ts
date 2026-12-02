// The browser stays signed in for a year after the panel login.
export const DASHBOARD_SESSION_MS = 365 * 24 * 60 * 60 * 1000;

// A server-owned principal for the dashboard's single shared account.
export const DASHBOARD_OWNER_ID = "8c12d5ca-474f-4f36-a715-f843c19770d6";
export const DASHBOARD_COOKIE = "golfield_dashboard_session";

async function signingKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function issueDashboardSession(secret: string, now = new Date()) {
  const expiresAt = now.getTime() + DASHBOARD_SESSION_MS;
  const payload = `${DASHBOARD_OWNER_ID}.${expiresAt}.${crypto.randomUUID()}`;
  const signature = await crypto.subtle.sign(
    "HMAC",
    await signingKey(secret),
    new TextEncoder().encode(payload),
  );
  const encoded = Array.from(new Uint8Array(signature), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return { token: `${payload}.${encoded}`, expiresAt };
}

export async function verifyDashboardSession(
  token: string | undefined,
  secret: string,
  now = Date.now(),
) {
  if (!token || token.length > 300) return null;
  const [owner, expiry, nonce, signature, extra] = token.split(".");
  if (
    owner !== DASHBOARD_OWNER_ID ||
    !expiry ||
    !nonce ||
    !signature ||
    extra !== undefined ||
    !/^[a-f0-9]{64}$/.test(signature)
  )
    return null;
  const expiresAt = Number(expiry);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return null;
  const bytes = Uint8Array.from(signature.match(/.{2}/g) ?? [], (byte) => parseInt(byte, 16));
  const valid = await crypto.subtle.verify(
    "HMAC",
    await signingKey(secret),
    bytes,
    new TextEncoder().encode(`${owner}.${expiry}.${nonce}`),
  );
  return valid ? { userId: owner, expiresAt } : null;
}
