import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import {
  ArrowUpRight,
  CalendarRange,
  ChevronDown,
  Check,
  Clipboard,
  Loader2,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
  ConversationEmptyState,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
  MessageActions,
  MessageAction,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import {
  Tool,
  ToolHeader,
  ToolContent,
  ToolInput,
  ToolOutput,
} from "@/components/ai-elements/tool";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { getChatAccess, listChatActions, respondChatAction } from "@/lib/chat.functions";
import { createChatTransport, readDashboardView } from "@/lib/chat-transport";
import { dashboardViewSchema, type DashboardView } from "@/lib/dashboard-view";
import { actionValuesSchema, type ChatMessage, type ChatPart } from "@/lib/chat-contract";
import { threadQuery } from "@/lib/chat-queries";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { listSheets } from "@/lib/sheets.functions";

const toolTitles: Record<string, string> = {
  read_sheet: "Consultar planilha",
  find_order: "Localizar pedido",
  filter_orders: "Filtrar pedidos",
  prepare_record: "Preparar alteração",
  sync_sheet: "Sincronizar planilha",
};
type Action = Awaited<ReturnType<typeof listChatActions>>[number];

export function ChatWindow({
  threadId,
  initialMessages,
  initialSheet,
}: {
  threadId: string;
  initialMessages: ChatMessage[];
  initialSheet: string | null;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [sheetTitle, setSheetTitle] = useState(
    initialSheet ?? readDashboardView().sheetTitle ?? "",
  );
  const [selected, setSelected] = useState<string[]>(() => {
    const t = initialSheet ?? readDashboardView().sheetTitle;
    return t ? [t] : [];
  });
  const selectedRef = useRef<string[]>(selected);
  selectedRef.current = selected;
  useEffect(() => {
    if (selected[0] && selected[0] !== sheetTitle) setSheetTitle(selected[0]);
  }, [selected, sheetTitle]);
  const viewRef = useRef<DashboardView>(readDashboardView());
  viewRef.current =
    viewRef.current.sheetTitle === sheetTitle
      ? viewRef.current
      : dashboardViewSchema.parse({ sheetTitle });
  const access = useQuery({ queryKey: ["chat-access"], queryFn: () => getChatAccess() });
  const actions = useQuery({
    queryKey: ["chat-actions", threadId],
    queryFn: () => listChatActions({ data: { threadId } }),
  });
  const sheets = useQuery({
    queryKey: ["sheets"],
    queryFn: () => listSheets(),
    enabled: access.data?.allowed === true,
  });
  useEffect(() => {
    if (!selected.length && sheets.data?.sheets.length) {
      const last = sheets.data.sheets[sheets.data.sheets.length - 1]?.title;
      if (last) setSelected([last]);
    }
  }, [selected.length, sheets.data]);
  const transport = useMemo(
    () =>
      createChatTransport(
        () => viewRef.current,
        () => selectedRef.current,
        (part: ChatPart) => {
          if (part.type === "dynamic-tool" && part.state === "output-available") {
            if (part.output.actionId)
              void qc.invalidateQueries({ queryKey: ["chat-actions", threadId] });
            if (part.toolName === "sync_sheet")
              void qc.invalidateQueries({ queryKey: ["sheet", part.output.sheetTitle] });
          }
        },
      ),
    [qc, threadId],
  );
  const { messages, sendMessage, status, error, stop, setMessages, clearError } =
    useChat<ChatMessage>({
      id: threadId,
      messages: initialMessages,
      transport,
      onFinish: () => {
        void qc.invalidateQueries({ queryKey: ["chat-threads"] });
        textarea.current?.focus();
      },
      onError: () => {
        void qc.invalidateQueries({ queryKey: ["chat-access"] });
        textarea.current?.focus();
      },
    });
  const busy = status === "submitted" || status === "streaming";
  useEffect(() => {
    if (!busy && access.data?.allowed) textarea.current?.focus();
  }, [busy, access.data?.allowed, threadId]);
  const ask = async (text: string) => {
    if (busy || !text.trim() || !access.data?.allowed) return;
    clearError();
    setDraft("");
    textarea.current?.focus();
    await sendMessage({ text });
  };
  const refreshHistory = async () => {
    const result = await qc.fetchQuery(threadQuery(threadId));
    setMessages(result.messages);
    textarea.current?.focus();
  };
  return (
    <>
      <header className="h-16 shrink-0 border-b px-4 md:px-7 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img src="/golfield-assistant.svg" alt="" className="h-8 w-8" />
          <div>
            <h1 className="font-semibold text-sm">GolField IA</h1>
            <span className="text-xs text-muted-foreground">OpenAI</span>
          </div>
        </div>
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="size-4 text-muted-foreground shrink-0" />
          <span className="hidden lg:inline text-xs text-muted-foreground">Privado</span>
        </div>
      </header>
      <Conversation className="min-h-0">
        <ConversationContent className="max-w-3xl w-full mx-auto gap-6 px-4 md:px-8 py-8">
          {messages.length === 0 && (
            <ConversationEmptyState
              className="py-12"
              icon={<img src="/golfield-assistant.svg" alt="" className="h-14 w-14" />}
              title="GolField IA"
            />
          )}
          {messages
            .filter(
              (message) =>
                !(
                  busy &&
                  message.role === "assistant" &&
                  message.id === messages[messages.length - 1]?.id
                ),
            )
            .map((message) => (
              <Message key={message.id} from={message.role} className="max-w-full">
                <MessageContent
                  className={
                    message.role === "user"
                      ? "bg-chat-user text-chat-user-foreground rounded-md"
                      : "w-full"
                  }
                >
                  {message.parts.map((part, index) =>
                    part.type === "text" ? (
                      <MessageResponse
                        key={index}
                        isAnimating={
                          busy &&
                          message.role === "assistant" &&
                          message.id === messages[messages.length - 1]?.id
                        }
                      >
                        {part.text}
                      </MessageResponse>
                    ) : (
                      <div key={part.toolCallId} className="w-full min-w-0">
                        <Tool defaultOpen={false}>
                          <ToolHeader
                            type="dynamic-tool"
                            toolName={part.toolName}
                            state={part.state}
                            title={toolTitles[part.toolName] ?? "Ação no painel"}
                          />
                          <ToolContent>
                            <ToolInput input={part.input} />
                            {part.state !== "input-available" && (
                              <ToolOutput
                                output={
                                  part.state === "output-available" ? (
                                    <p className="p-3 text-sm">{part.output.text}</p>
                                  ) : undefined
                                }
                                errorText={
                                  part.state === "output-error" ? part.errorText : undefined
                                }
                              />
                            )}
                          </ToolContent>
                        </Tool>
                        {part.state === "output-available" && part.output.actionId && (
                          <ActionReview
                            action={actions.data?.find(
                              (action) => action.id === part.output.actionId,
                            )}
                            busy={busy}
                            onSaved={refreshHistory}
                          />
                        )}
                        {part.state === "output-available" && part.output.view && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              sessionStorage.setItem(
                                "golfield_pending_view",
                                JSON.stringify(part.output.view),
                              );
                              void navigate({ to: "/" });
                            }}
                          >
                            <ArrowUpRight />
                            Ver seleção no painel
                          </Button>
                        )}
                      </div>
                    ),
                  )}
                </MessageContent>
                {message.role === "assistant" &&
                  message.parts.some((part) => part.type === "text") && (
                    <MessageActions>
                      <MessageAction
                        tooltip="Copiar resposta"
                        label="Copiar resposta"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              message.parts
                                .filter((part) => part.type === "text")
                                .map((part) => part.text)
                                .join("\n"),
                            );
                            toast.success("Resposta copiada.");
                          } catch {
                            toast.error("Não foi possível copiar.");
                          }
                        }}
                      >
                        <Clipboard />
                      </MessageAction>
                    </MessageActions>
                  )}
              </Message>
            ))}
          {busy && (
            <div role="status" className="py-2 text-sm text-muted-foreground">
              <Shimmer>Pensando...</Shimmer>
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="text-sm text-destructive border-l-2 border-destructive pl-3"
            >
              {error.message}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="shrink-0 max-w-3xl w-full mx-auto px-4 md:px-8 pt-2 pb-5">
        {access.isPending ? (
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="size-4 animate-spin" />
            Verificando acesso…
          </p>
        ) : access.data?.allowed ? (
          <>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" disabled={busy} className="gap-2">
                    <CalendarRange className="size-4" />
                    Meses: {selected.length ? selected.join(", ") : "nenhum"}
                    <ChevronDown className="size-3.5 opacity-60" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-64 p-2">
                  <p className="px-2 pb-2 text-xs text-muted-foreground">
                    Escolha um ou mais meses para a IA analisar juntos
                  </p>
                  <div className="max-h-72 overflow-y-auto">
                    {sheets.data?.sheets.map((sheet) => {
                      const on = selected.includes(sheet.title);
                      return (
                        <label
                          key={sheet.id}
                          className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
                        >
                          <Checkbox
                            checked={on}
                            onCheckedChange={(v) =>
                              setSelected((prev) =>
                                v
                                  ? [...prev, sheet.title]
                                  : prev.length > 1
                                    ? prev.filter((t) => t !== sheet.title)
                                    : prev,
                              )
                            }
                          />
                          {sheet.title}
                        </label>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <PromptInput onSubmit={({ text }) => ask(text)}>
              <PromptInputTextarea
                ref={textarea}
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Mensagem para GolField IA…"
                aria-label="Mensagem para GolField IA"
                maxLength={20000}
                className="min-h-16 max-h-44"
              />
              <PromptInputFooter className="justify-end">
                <PromptInputSubmit
                  status={status}
                  onStop={() => {
                    void stop();
                  }}
                  disabled={!busy && !draft.trim()}
                  aria-label={busy ? "Interromper resposta" : "Enviar mensagem"}
                  className="shrink-0"
                />
              </PromptInputFooter>
            </PromptInput>
          </>
        ) : (
          <Button variant="outline" onClick={() => navigate({ to: "/" })}>
            Voltar ao painel
          </Button>
        )}
      </div>
    </>
  );
}

function ActionReview({
  action,
  busy,
  onSaved,
}: {
  action: Action | undefined;
  busy: boolean;
  onSaved: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const respond = useServerFn(respondChatAction);
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (confirm: boolean) => {
      if (!action) throw new Error("Alteração não encontrada.");
      return respond({ data: { actionId: action.id, confirm } });
    },
    onSuccess: async (result) => {
      setOpen(false);
      toast.success(result.text);
      await qc.invalidateQueries({ queryKey: ["chat-actions"] });
      await qc.invalidateQueries({ queryKey: ["sheet"] });
      await onSaved();
    },
    onError: async (e: Error) => {
      toast.error(e.message);
      await qc.invalidateQueries({ queryKey: ["chat-actions"] });
    },
  });
  if (!action) return <p className="text-xs text-muted-foreground">Carregando alteração…</p>;
  if (action.status !== "pending")
    return (
      <p className="text-xs text-muted-foreground">
        {action.status === "completed"
          ? "Salvo na planilha"
          : action.status === "cancelled"
            ? "Alteração cancelada"
            : action.status === "saving"
              ? "Salvando alteração…"
              : "Falha no envio. Consulte a planilha antes de solicitar outra alteração."}
      </p>
    );
  const payload = actionValuesSchema.safeParse(action.values);
  const before = z.array(z.string()).safeParse(action.before_values);
  if (!payload.success)
    return <p className="text-sm text-destructive">Não foi possível ler a alteração proposta.</p>;
  const changes = payload.data.headers
    .map((column, index) => ({
      column,
      value: payload.data.row[index] ?? "",
      before: before.success ? (before.data[index] ?? "") : "",
    }))
    .filter((change) =>
      action.kind === "add" ? change.value !== "" : change.value !== change.before,
    );
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={busy || mutation.isPending}
          onClick={() => setOpen(true)}
        >
          <Save />
          Revisar alteração
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || mutation.isPending}
          onClick={() => mutation.mutate(false)}
        >
          <X />
          Cancelar
        </Button>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {action.kind === "add" ? "Adicionar registro" : "Confirmar alteração"}
            </DialogTitle>
            <DialogDescription>
              {action.sheet_title}
              {action.row_index ? ` · Linha ${action.row_index}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[50vh] overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="p-2 text-left">Campo</th>
                  {action.kind === "edit" && <th className="p-2 text-left">Antes</th>}
                  <th className="p-2 text-left">Novo valor</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((change) => (
                  <tr key={change.column} className="border-b">
                    <td className="p-2 font-medium">{change.column}</td>
                    {action.kind === "edit" && (
                      <td className="p-2 break-all text-muted-foreground">
                        {change.before || "—"}
                      </td>
                    )}
                    <td className="p-2 break-all">{change.value || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={mutation.isPending}>
              Voltar
            </Button>
            <Button
              onClick={() => mutation.mutate(true)}
              disabled={mutation.isPending || changes.length === 0}
            >
              {mutation.isPending ? <Loader2 className="animate-spin" /> : <Check />}Confirmar e
              salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
