import { ExternalLink, LockKeyhole, Settings, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function DashboardSettings() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" className="w-full justify-start gap-3 text-muted-foreground">
          <Settings className="size-4" />
          Configurações
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Configurações</DialogTitle>
          <DialogDescription>Conta e conexão de IA do GolField</DialogDescription>
        </DialogHeader>
        <section aria-labelledby="chatgpt-connection-title" className="space-y-5 border-t pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img src="/golfield-assistant.svg" alt="" className="size-10 shrink-0" />
              <div>
                <h2 id="chatgpt-connection-title" className="font-semibold">ChatGPT</h2>
                <p className="text-xs text-muted-foreground">Cotas da sua assinatura</p>
              </div>
            </div>
            <Badge variant="secondary">Não conectado</Badge>
          </div>

          <dl className="divide-y text-sm">
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-muted-foreground">Conta ChatGPT</dt>
              <dd>Nenhuma conta autorizada</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-muted-foreground">Forma de uso</dt>
              <dd>Somente cotas do ChatGPT</dd>
            </div>
            <div className="flex flex-wrap justify-between gap-2 py-3">
              <dt className="text-muted-foreground">Respostas da IA</dt>
              <dd>Pausadas</dd>
            </div>
          </dl>

          <div role="status" className="border-l-2 border-primary pl-4 space-y-2">
            <p className="text-sm font-medium">Aguardando habilitação da OpenAI</p>
            <p className="text-sm text-muted-foreground leading-relaxed">
              O GolField ainda não possui a autorização oficial para conectar sua assinatura
              neste site. O login com ChatGPT só poderá ser liberado após essa habilitação.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <Button disabled aria-describedby="chatgpt-connection-requirement">
              <LockKeyhole className="size-4" />
              Conectar ChatGPT
            </Button>
            <Button asChild variant="outline">
              <a
                href="https://openai.com/form/sign-in-with-chatgpt-interest/"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="size-4" />
                Solicitar habilitação
              </a>
            </Button>
          </div>
          <p id="chatgpt-connection-requirement" className="text-xs text-muted-foreground leading-relaxed">
            Solicitação à OpenAI para o site golfield.lovable.app. A solicitação não conecta
            sua conta nem garante aprovação. Não informe sua senha ou uma chave de API aqui.
          </p>
          <div className="flex items-start gap-2 border-t pt-4 text-xs text-muted-foreground leading-relaxed">
            <ShieldCheck className="size-4 shrink-0 text-primary" />
            <p>Sem consumo de créditos Lovable ou cobrança de API separada. O acesso ao painel permanece com o mesmo login.</p>
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}