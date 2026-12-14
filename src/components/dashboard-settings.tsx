import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, ExternalLink, Loader2, LogIn, Settings, ShieldCheck, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  disconnectChatgptAccount,
  finishChatgptLogin,
  getChatgptStatus,
  startChatgptLogin,
} from "@/lib/chatgpt.functions";
import { WhatsappSchedules } from "@/components/whatsapp-schedules";
import { WhatsappDevice } from "@/components/whatsapp-device";

export const chatgptStatusKey = ["chatgpt-status"] as const;

export function DashboardSettings() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="w-full h-10 justify-start gap-3 text-muted-foreground">
          <Settings className="size-4" />
          Configurações
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Configurações</DialogTitle>
          <DialogDescription>WhatsApp, conta e conexão de IA do GolField</DialogDescription>
        </DialogHeader>
        <section aria-labelledby="whatsapp-settings-title" className="space-y-3 border-t pt-5">
          <div>
            <h2 id="whatsapp-settings-title" className="font-semibold">Mensagens de WhatsApp</h2>
            <p className="text-xs text-muted-foreground">Caminho principal, reserva, números cadastrados e envios automáticos</p>
          </div>
          {open && <WhatsappDevice />}
          <WhatsappSchedules />
        </section>
        {open && <ChatgptConnection />}
      </DialogContent>
    </Dialog>
  );
}

function ChatgptConnection() {
  const qc = useQueryClient();
  const fetchStatus = useServerFn(getChatgptStatus);
  const start = useServerFn(startChatgptLogin);
  const finish = useServerFn(finishChatgptLogin);
  const disconnect = useServerFn(disconnectChatgptAccount);
  const [awaitingCallback, setAwaitingCallback] = useState(false);
  const [callbackUrl, setCallbackUrl] = useState("");
  const status = useQuery({ queryKey: chatgptStatusKey, queryFn: () => fetchStatus() });

  const startMutation = useMutation({
    mutationFn: async () => {
      const popup = window.open("", "chatgpt-login", "width=520,height=760");
      try {
        const { authorizationUrl } = await start();
        if (popup) popup.location.href = authorizationUrl;
        else window.open(authorizationUrl, "_blank", "noopener");
        setAwaitingCallback(true);
      } catch (error) {
        popup?.close();
        throw error;
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const finishMutation = useMutation({
    mutationFn: () => finish({ data: { callbackUrl } }),
    onSuccess: async () => {
      setAwaitingCallback(false);
      setCallbackUrl("");
      await qc.invalidateQueries({ queryKey: chatgptStatusKey });
      toast.success("Conta ChatGPT conectada. A IA já pode responder.");
    },
    onError: async (e: Error) => {
      await qc.invalidateQueries({ queryKey: chatgptStatusKey });
      toast.error(e.message);
    },
  });
  const disconnectMutation = useMutation({
    mutationFn: () => disconnect(),
    onSuccess: async (result) => {
      await qc.invalidateQueries({ queryKey: chatgptStatusKey });
      toast.success(
        result.revoked
          ? "Conta ChatGPT desconectada."
          : "Desconectada aqui. Confirme também em ChatGPT → Configurações → Apps.",
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const data = status.data;
  const connected = !!data?.connected;
  const active = connected && !!data?.planUsage;

  return (
    <section aria-labelledby="chatgpt-connection-title" className="space-y-5 border-t pt-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <img src="/golfield-assistant.svg" alt="" className="size-10 shrink-0" />
          <div className="min-w-0">
            <h2 id="chatgpt-connection-title" className="font-semibold">ChatGPT</h2>
            <p className="text-xs text-muted-foreground">Cotas da sua assinatura</p>
          </div>
        </div>
        {status.isLoading ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        ) : (
          <Badge variant={active ? "default" : "secondary"}>
            {active ? "Conectado" : connected ? "Sem permissão de cotas" : "Não conectado"}
          </Badge>
        )}
      </div>

      <dl className="divide-y border-y text-sm">
        <div className="flex flex-wrap justify-between gap-2 py-3">
          <dt className="text-muted-foreground">Conta ChatGPT</dt>
          <dd className="min-w-0 truncate">{data?.email ?? (connected ? "Conta conectada" : "Nenhuma conta autorizada")}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-2 py-3">
          <dt className="text-muted-foreground">Forma de uso</dt>
          <dd>Somente cotas do ChatGPT</dd>
        </div>
        {data?.model && (
          <div className="flex flex-wrap justify-between gap-2 py-3">
            <dt className="text-muted-foreground">Modelo</dt>
            <dd>{data.model}</dd>
          </div>
        )}
        <div className="flex flex-wrap justify-between gap-2 py-3">
          <dt className="text-muted-foreground">Respostas da IA</dt>
          <dd>{active ? "Ativas" : "Pausadas"}</dd>
        </div>
      </dl>

      {!active && !awaitingCallback && (
        <Button onClick={() => startMutation.mutate()} disabled={startMutation.isPending} className="w-full sm:w-auto">
          {startMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <LogIn className="size-4" />}
          Continuar com ChatGPT
        </Button>
      )}

      {awaitingCallback && (
        <div className="space-y-3 border-l-2 border-primary pl-4">
          <p className="text-sm font-medium">Passo final</p>
          <ol className="list-decimal space-y-1 pl-4 text-sm text-muted-foreground leading-relaxed">
            <li>Na janela que abriu, entre na sua conta ChatGPT e autorize o GolField a usar seu plano.</li>
            <li>No fim, a janela mostrará uma página que não carrega (endereço começando com http://127.0.0.1). Isso é esperado.</li>
            <li>Copie o endereço inteiro dessa página e cole abaixo.</li>
          </ol>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              finishMutation.mutate();
            }}
          >
            <Input
              aria-label="Endereço de retorno do login"
              value={callbackUrl}
              onChange={(event) => setCallbackUrl(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <Button type="submit" disabled={finishMutation.isPending || callbackUrl.trim().length < 10}>
              {finishMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
              Concluir conexão
            </Button>
          </form>
          <Button variant="link" className="h-auto p-0 text-xs" onClick={() => setAwaitingCallback(false)}>
            Cancelar
          </Button>
        </div>
      )}

      {connected && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button asChild variant="outline">
            <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-4" />
              Ver uso no ChatGPT
            </a>
          </Button>
          <Button variant="outline" onClick={() => disconnectMutation.mutate()} disabled={disconnectMutation.isPending}>
            {disconnectMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <Unplug className="size-4" />}
            Desconectar
          </Button>
        </div>
      )}

      <div className="flex items-start gap-2 border-t pt-4 text-xs text-muted-foreground leading-relaxed">
        <ShieldCheck className="size-4 shrink-0 text-primary" />
        <p>
          O login acontece no site da OpenAI; o GolField nunca vê sua senha. Sem créditos Lovable
          ou API paga: as respostas usam apenas as cotas do seu plano ChatGPT.
        </p>
      </div>
    </section>
  );
}
