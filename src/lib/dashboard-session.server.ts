import { getCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import {
  DASHBOARD_COOKIE,
  issueDashboardSession,
  verifyDashboardSession,
} from "./dashboard-session";

function sessionSecret() {
  const secret = process.env["DASHBOARD_SESSION_SECRET"];
  if (!secret) throw new Error("Não foi possível verificar o acesso ao painel.");
  return secret;
}

export async function readDashboardSession(request?: Request) {
  const cookie = request
    ? request.headers
        .get("cookie")
        ?.split(";")
        .map((value) => value.trim())
        .find((value) => value.startsWith(`${DASHBOARD_COOKIE}=`))
        ?.slice(DASHBOARD_COOKIE.length + 1)
    : getCookie(DASHBOARD_COOKIE);
  return verifyDashboardSession(cookie, sessionSecret());
}

// The Lovable preview runs inside the editor's frame, where a "lax" cookie is never stored;
// there the cookie is partitioned to that frame instead. Every other host keeps the strict default.
function cookieScope() {
  const url = new URL(getRequest().url);
  const forwarded = getRequest().headers.get("x-forwarded-host") ?? url.hostname;
  const host = forwarded.split(":")[0] ?? "";
  const embeddedPreview = host.endsWith(".lovableproject.com") || host.startsWith("id-preview--");
  if (embeddedPreview) return { secure: true, sameSite: "none" as const, partitioned: true };
  return { secure: url.protocol === "https:", sameSite: "lax" as const };
}

export async function startDashboardSession() {
  const session = await issueDashboardSession(sessionSecret());
  setCookie(DASHBOARD_COOKIE, session.token, {
    httpOnly: true,
    ...cookieScope(),
    path: "/",
    expires: new Date(session.expiresAt),
  });
  return session.expiresAt;
}
