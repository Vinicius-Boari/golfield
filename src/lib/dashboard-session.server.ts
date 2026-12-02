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

export async function startDashboardSession() {
  const session = await issueDashboardSession(sessionSecret());
  setCookie(DASHBOARD_COOKIE, session.token, {
    httpOnly: true,
    secure: new URL(getRequest().url).protocol === "https:",
    sameSite: "lax",
    path: "/",
    expires: new Date(session.expiresAt),
  });
  return session.expiresAt;
}
