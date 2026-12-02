import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { useAppAccount } from "@/components/account-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Loader2, Mail } from "lucide-react";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) => ({
    next:
      typeof search.next === "string" &&
      search.next.startsWith("/") &&
      !search.next.startsWith("//")
        ? search.next
        : "/chat",
    mode: search.mode === "recovery" ? "recovery" : "login",
  }),
  head: () => ({
    meta: [
      { title: "Entrar · GolField IA" },
      {
        name: "description",
        content: "Acesse sua conta GolField para conversar com a IA e reencontrar seu histórico.",
      },
      { property: "og:title", content: "Entrar · GolField IA" },
      {
        property: "og:description",
        content: "Acesso privado às conversas do assistente GolField.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});
function AuthPage() {
  const { next, mode: routeMode } = Route.useSearch();
  const navigate = useNavigate();
  const { user } = useAppAccount();
  const [mode, setMode] = useState<"login" | "signup" | "reset" | "recovery">(
    routeMode === "recovery" ? "recovery" : "login",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (user && routeMode !== "recovery") window.location.assign(next);
  }, [user, next, routeMode]);
  const social = async (provider: "google" | "lovable") => {
    setBusy(true);
    setError("");
    try {
      sessionStorage.setItem("golfield_auth_next", next);
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: `${window.location.origin}/auth?next=${encodeURIComponent(next)}`,
      });
      if (result.error) throw result.error;
      if (!result.redirected) window.location.assign(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "signup") {
        const { error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth?next=${encodeURIComponent(next)}`,
          },
        });
        if (authError) throw authError;
        setNotice("Confira seu e-mail para confirmar a conta e entrar.");
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth?mode=recovery&next=${encodeURIComponent(next)}`,
        });
        if (authError) throw authError;
        setNotice(
          "Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha.",
        );
      } else if (mode === "recovery") {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        window.location.assign(next);
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        window.location.assign(next);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível entrar.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="min-h-dvh bg-chat-surface text-chat-foreground flex items-center justify-center p-5">
      <div className="w-full max-w-sm space-y-6">
        <Button variant="ghost" size="sm" onClick={() => navigate({ to: "/" })}>
          <ArrowLeft /> Painel
        </Button>
        <img src="/golfield-assistant.svg" alt="" className="h-12 w-12" />
        <div>
          <h1 className="text-2xl font-semibold">
            {mode === "signup"
              ? "Criar conta"
              : mode === "reset"
                ? "Recuperar senha"
                : mode === "recovery"
                  ? "Nova senha"
                  : "Entrar no GolField IA"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">Suas conversas, na sua conta.</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          {mode !== "recovery" && (
            <div className="space-y-2">
              <label htmlFor="account-email" className="text-sm">
                E-mail
              </label>
              <Input
                id="account-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          )}
          {mode !== "reset" && (
            <div className="space-y-2">
              <label htmlFor="account-password" className="text-sm">
                Senha
              </label>
              <Input
                id="account-password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-sm text-chat-foreground">
              {notice}
            </p>
          )}
          <Button className="w-full" disabled={busy} type="submit">
            {busy ? <Loader2 className="animate-spin" /> : <Mail />}
            {mode === "signup"
              ? "Criar conta"
              : mode === "reset"
                ? "Enviar link"
                : mode === "recovery"
                  ? "Salvar senha"
                  : "Entrar"}
          </Button>
        </form>
        {(mode === "login" || mode === "signup") && (
          <div className="space-y-2 border-t pt-5">
            <Button
              variant="outline"
              className="w-full google-signin"
              disabled={busy}
              onClick={() => social("google")}
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              Continuar com Google
            </Button>
            <Button
              variant="outline"
              className="w-full"
              disabled={busy}
              onClick={() => social("lovable")}
            >
              <LovableMark className="h-[18px] w-[18px]" />
              Continuar com Lovable
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="link"
            onClick={() => {
              setMode(mode === "signup" ? "login" : "signup");
              setError("");
              setNotice("");
            }}
          >
            {mode === "signup" ? "Já tenho uma conta" : "Criar conta"}
          </Button>
          <Button
            size="sm"
            variant="link"
            onClick={() => {
              setMode(mode === "reset" ? "login" : "reset");
              setError("");
              setNotice("");
            }}
          >
            {mode === "reset" ? "Voltar para entrar" : "Esqueci a senha"}
          </Button>
        </div>
      </div>
    </main>
  );
}
