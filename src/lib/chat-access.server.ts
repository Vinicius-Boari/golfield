import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { readDashboardSession } from "./dashboard-session.server";

export type ChatIdentity = {
  supabase: SupabaseClient<Database>;
  userId: string;
  expiresAt: number;
};
export async function authenticateChat(request: Request): Promise<ChatIdentity> {
  const session = await readDashboardSession(request);
  if (!session) throw new Error("Sua sessão expirou. Entre novamente no painel.");
  // Only the server-verified shared dashboard account can reach these owner-scoped queries.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { supabase: supabaseAdmin, userId: session.userId, expiresAt: session.expiresAt };
}

export async function requireDashboardAccess(identity: ChatIdentity) {
  if (identity.expiresAt <= Date.now())
    throw new Error("Sua sessão expirou. Entre novamente no painel.");
}

export async function verifyDashboardPassword(password: string) {
  const expected = process.env["DASHBOARD_PASSWORD"];
  if (!expected) throw new Error("A senha do painel ainda não foi configurada com segurança.");
  const encoder = new TextEncoder();
  const [first, second] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(password)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const a = new Uint8Array(first);
  const b = new Uint8Array(second);
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  return difference === 0;
}
