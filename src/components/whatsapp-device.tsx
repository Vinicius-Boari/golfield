import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, QrCode, RefreshCw, RotateCw, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getWhatsappDevice,
  getWhatsappDeviceQr,
  prepareWhatsappDevice,
  restartWhatsappDevice,
} from "@/lib/whatsapp.functions";

export const whatsappDeviceKey = ["whatsapp-device"] as const;
// Z-API: the QR Code expires every 20 seconds; fetch a new one every 10–20 s and stop after 3 unread ones.
const QR_REFRESH_MS = 15_000;
const QR_MAX_CALLS = 3;
const SECRET_LABELS: Record<string, string> = {
  ZAPI_INSTANCE_ID: "ID da instância",
  ZAPI_INSTANCE_TOKEN: "Token da instância",
  ZAPI_CLIENT_TOKEN: "Token de segurança da conta (Client-Token)",
};

type Phase =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "showing"; image: string }
  | { kind: "expired" }
  | { kind: "passkey" }
  | { kind: "error"; message: string };

export function WhatsappDevice() {
  const qc = useQueryClient();
  const fetchState = useServerFn(getWhatsappDevice);
  const fetchQr = useServerFn(getWhatsappDeviceQr);
  const prepare = useServerFn(prepareWhatsappDevice);
  const restart = useServerFn(restartWhatsappDevice);
  const [qrRun, setQrRun] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const scanning = phase.kind === "loading" || phase.kind === "showing";
  const state = useQuery({
    queryKey: whatsappDeviceKey,
    queryFn: () => fetchState(),
    refetchInterval: scanning ? 5_000 : 60_000,
  });
  const data = state.data;
  const configured = !!data?.configured;
  const connected = configured && !!data?.connected;

  const prepareMutation = useMutation({ mutationFn: () => prepare() });
  const prepareOnce = prepareMutation.mutate;
  useEffect(() => {
    if (configured) prepareOnce();
  }, [configured, prepareOnce]);

  useEffect(() => {
    if (!qrRun) return;
    let cancelled = false;
    let calls = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const step = async () => {
      if (cancelled) return;
      if (calls >= QR_MAX_CALLS) {
        setPhase({ kind: "expired" });
        return;
      }
      calls++;
      try {
        const result = await fetchQr();
        if (cancelled) return;
        if (result.connected) {
          setPhase({ kind: "idle" });
          await qc.invalidateQueries({ queryKey: whatsappDeviceKey });
          return;
        }
        if (result.needsPasskey) return setPhase({ kind: "passkey" });
        if (!result.qr)
          return setPhase({ kind: "error", message: result.error ?? "Não foi possível gerar o QR Code." });
        setPhase({ kind: "showing", image: result.qr });
        timer = setTimeout(step, QR_REFRESH_MS);
      } catch (error) {
        if (!cancelled)
          setPhase({
            kind: "error",
            message: error instanceof Error ? error.message : "Não foi possível gerar o QR Code.",
          });
      }
    };
    void step();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [qrRun, fetchQr, qc]);

  // The device was read while the QR Code was on screen: stop asking for new codes.
  useEffect(() => {
    if (connected) {
      setQrRun(0);
      setPhase({ kind: "idle" });
    }
  }, [connected]);

  const startQr = () => {
    setPhase({ kind: "loading" });
    setQrRun((run) => run + 1);
  };
  const restartMutation = useMutation({
    mutationFn: () => restart(),
    onSuccess: async () => {
      toast.success("Conexão reiniciada. Conferindo o estado do aparelho…");
      await qc.invalidateQueries({ queryKey: whatsappDeviceKey });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4" data-testid="whatsapp-device">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Smartphone className="size-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <h3 className="font-semibold">Conectar dispositivo</h3>
            <p className="text-xs text-muted-foreground">
              As mensagens automáticas saem pelo WhatsApp do celular da empresa, como um aparelho conectado.
            </p>
          </div>
        </div>
        {state.isLoading ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        ) : state.isError ? (
          <Badge variant="destructive">Erro</Badge>
        ) : !configured ? (
          <Badge variant="outline">Configuração pendente</Badge>
        ) : data?.error ? (
          <Badge variant="destructive">Sem resposta</Badge>
        ) : connected ? (
          <Badge>Conectado</Badge>
        ) : (
          <Badge variant="secondary">Desconectado</Badge>
        )}
      </div>

      {state.isError && (
        <p className="text-sm text-destructive">Não foi possível consultar o estado do dispositivo.</p>
      )}

      {data && !configured && (
        <div className="space-y-2 border-l-2 border-warning pl-4 text-sm">
          <p className="font-medium">Falta cadastrar a instância da Z-API</p>
          <ol className="list-decimal space-y-1 pl-4 text-muted-foreground leading-relaxed">
            <li>Crie uma conta em z-api.io e uma instância para o número da empresa.</li>
            <li>No painel da Z-API, abra a instância e copie o ID e o Token da instância.</li>
            <li>Em Segurança, gere e ative o Token de segurança da conta.</li>
            <li>
              No Lovable, abra Configurações do projeto → Segredos e cadastre cada valor com o nome
              indicado abaixo.
            </li>
            <li>Volte aqui e toque em Atualizar.</li>
          </ol>
          <ul className="space-y-1 text-xs">
            {Object.entries(SECRET_LABELS).map(([name, label]) => (
              <li key={name} className="flex flex-wrap items-center gap-2">
                <code className="font-mono">{name}</code>
                <span className="text-muted-foreground">{label}</span>
                <Badge variant={data.missing.includes(name) ? "outline" : "secondary"}>
                  {data.missing.includes(name) ? "Falta cadastrar" : "Cadastrado"}
                </Badge>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Esses valores ficam guardados só no servidor. Não os envie pelo chat nem os cole no painel.
          </p>
        </div>
      )}

      {configured && data?.error && <p className="text-sm text-destructive break-words">{data.error}</p>}

      {connected && (
        <p className="text-sm text-muted-foreground">
          {data?.smartphoneConnected
            ? "O aparelho está conectado e o celular está com internet."
            : "O aparelho está conectado, mas o celular parece estar sem internet: as mensagens podem atrasar até ele voltar."}
        </p>
      )}

      {configured && !data?.error && !connected && (
        <div className="space-y-3">
          <ol className="list-decimal space-y-1 pl-4 text-sm text-muted-foreground leading-relaxed">
            <li>Abra o WhatsApp Business no celular da empresa.</li>
            <li>Toque em Aparelhos conectados e depois em Conectar aparelho.</li>
            <li>Aponte a câmera para o QR Code que aparece aqui.</li>
          </ol>
          {phase.kind === "showing" && (
            <div className="space-y-2">
              <img
                src={phase.image}
                alt="QR Code para conectar o WhatsApp Business"
                width={240}
                height={240}
                className="size-60 rounded-md border bg-white p-2"
              />
              <p className="text-xs text-muted-foreground">
                O código muda a cada 15 segundos e esta tela confere a conexão sozinha.
              </p>
            </div>
          )}
          {phase.kind === "loading" && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Gerando o QR Code…
            </p>
          )}
          {phase.kind === "expired" && (
            <p className="text-sm text-muted-foreground">
              O QR Code não foi lido a tempo. Gere um novo quando estiver com o celular em mãos.
            </p>
          )}
          {phase.kind === "passkey" && (
            <p className="text-sm text-muted-foreground break-words">
              Este celular pede a Chave de Acesso do WhatsApp para conectar. Conclua a conexão pelo
              painel da Z-API (app.z-api.io), na página da instância, e depois toque em Atualizar aqui.
            </p>
          )}
          {phase.kind === "error" && <p className="text-sm text-destructive break-words">{phase.message}</p>}
          {!scanning && (
            <Button onClick={startQr}>
              <QrCode className="size-4" />
              {phase.kind === "idle" ? "Mostrar QR Code" : "Gerar novo QR Code"}
            </Button>
          )}
        </div>
      )}

      {configured && prepareMutation.data && !prepareMutation.data.singleQueue && (
        <p className="border-l-2 border-warning pl-3 text-xs text-muted-foreground">
          Não foi possível desligar a fila própria da Z-API. O painel só entrega mensagens com o
          aparelho conectado, mas confira essa opção no painel da Z-API.
        </p>
      )}
      {configured && prepareMutation.data && !prepareMutation.data.callbacks && (
        <p className="border-l-2 border-warning pl-3 text-xs text-muted-foreground">
          Os avisos de entrega da Z-API ainda não foram ativados. As mensagens saem normalmente, mas
          o painel pode não mostrar “entregue” e “lida”.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={state.isFetching}
          onClick={() => {
            if (configured) prepareOnce();
            void state.refetch();
          }}
        >
          <RefreshCw className={`size-4 ${state.isFetching ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
        {configured && (
          <Button
            variant="outline"
            size="sm"
            disabled={restartMutation.isPending}
            onClick={() => restartMutation.mutate()}
          >
            {restartMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}
            Reiniciar conexão
          </Button>
        )}
      </div>
    </div>
  );
}
