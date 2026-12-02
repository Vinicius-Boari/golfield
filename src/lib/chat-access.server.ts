import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type ChatIdentity = { supabase: SupabaseClient<Database>; userId: string };
export async function authenticateChat(request: Request): Promise<ChatIdentity> {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!token || !url || !key) throw new Error("Entre na sua conta para usar o chat.");
  const supabase = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) throw new Error("Sua sessão expirou. Entre novamente.");
  return { supabase, userId: data.user.id };
}

export async function requireDashboardAccess(identity: ChatIdentity) {
  const { data, error } = await identity.supabase
    .from("dashboard_access")
    .select("expires_at")
    .eq("user_id", identity.userId)
    .maybeSingle();
  if (error) throw new Error("Não foi possível verificar o acesso ao painel.");
  if (!data || Date.parse(data.expires_at) <= Date.now())
    throw new Error("Confirme a senha do painel para acessar a planilha pelo chat.");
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
