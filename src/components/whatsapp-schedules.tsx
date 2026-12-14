import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowLeft,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  deleteWhatsappSchedule,
  listWhatsappSchedules,
  listWhatsappReportSheets,
  resendWhatsappMessage,
  saveWhatsappSchedule,
  sendWhatsappScheduleNow,
  setWhatsappScheduleActive,
} from "@/lib/whatsapp.functions";
import {
  ALL_WEEKDAYS,
  AUTOMATIC_MESSAGE_HEADER,
  INTERVAL_UNITS,
  UNIT_LABELS,
  WEEKDAY_LABELS,
  WEEKDAY_ORDER,
  describeWeekdays,
  describeWindow,
  formatPhone,
  scheduleSchema,
  type IntervalUnit,
  type ScheduleMode,
} from "@/lib/whatsapp-schedule";

const queryKey = ["whatsapp-schedules"] as const;
type Schedule = Awaited<ReturnType<typeof listWhatsappSchedules>>["schedules"][number];
type FormState = {
  id?: string;
  mode: ScheduleMode;
  name: string;
  ddd: string;
  number: string;
  message: string;
  selectedSheets: string[];
  startAt: string;
  intervalValue: string;
  intervalUnit: IntervalUnit;
  weekdays: number[];
  useWindow: boolean;
  windowStart: string;
  windowEnd: string;
  active: boolean;
};

function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function formatDate(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
function emptyForm(): FormState {
  return {
    mode: "fixed",
    name: "",
    ddd: "",
    number: "",
    message: "",
    selectedSheets: [],
    startAt: toLocalInput(new Date(Date.now() + 5 * 60_000)),
    intervalValue: "1",
    intervalUnit: "days",
    weekdays: ALL_WEEKDAYS,
    useWindow: false,
    windowStart: "08:00",
    windowEnd: "18:00",
    active: true,
  };
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Aguardando envio",
  waiting_connection: "Aguardando conexão",
  sending: "Enviando",
  unconfirmed: "A confirmar",
  expired: "Não enviada",
  accepted: "Aceita, aguardando entrega",
  sent: "Enviada, aguardando entrega",
  delivered: "Entregue",
  read: "Lida",
  failed: "Falhou",
  generating: "IA escrevendo",
};
const GENERATING_LIMIT_MS = 3 * 60_000;
const PROBLEM_STATUSES = ["failed", "expired"];
const DONE_STATUSES = ["accepted", "sent", "delivered", "read"];
const NOTICE_STATUSES = ["pending", "waiting_connection", "unconfirmed", "failed", "expired"];
const ROUTE_LABELS = { official: "WhatsApp oficial", fallback: "Reserva Z-API Omni" } as const;
function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function WhatsappSchedules() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          className="w-full h-12 justify-start gap-3 border border-border bg-success/10 hover:bg-success/20"
        >
          <span className="size-7 rounded bg-success text-background flex items-center justify-center">
            <MessageCircle className="size-4" />
          </span>
          <span className="font-medium">WhatsApp</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[88dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Mensagens de WhatsApp</DialogTitle>
          <DialogDescription>
            Números cadastrados com mensagens fixas ou relatórios da IA enviados no horário
            programado
          </DialogDescription>
        </DialogHeader>
        {open && <WhatsappPanel />}
      </DialogContent>
    </Dialog>
  );
}

function WhatsappPanel() {
  const qc = useQueryClient();
  const fetchList = useServerFn(listWhatsappSchedules);
  const fetchMonths = useServerFn(listWhatsappReportSheets);
  const save = useServerFn(saveWhatsappSchedule);
  const remove = useServerFn(deleteWhatsappSchedule);
  const toggle = useServerFn(setWhatsappScheduleActive);
  const sendNow = useServerFn(sendWhatsappScheduleNow);
  const resend = useServerFn(resendWhatsappMessage);
  const [form, setForm] = useState<FormState | null>(null);
  const [removing, setRemoving] = useState<Schedule | null>(null);
  const list = useQuery({ queryKey, queryFn: () => fetchList(), refetchInterval: 30_000 });
  const months = useQuery({ queryKey: ["whatsapp-report-sheets"], queryFn: () => fetchMonths(), enabled: form?.mode === "ai" });
  const refresh = () => qc.invalidateQueries({ queryKey });

  const saveMutation = useMutation({
    mutationFn: async (state: FormState) => {
      const parsed = scheduleSchema.safeParse({
        mode: state.mode,
        name: state.name,
        ddd: state.ddd,
        number: state.number,
        message: state.message,
        selectedSheets: state.selectedSheets,
        startAt: state.startAt ? new Date(state.startAt).toISOString() : "",
        intervalValue: Number(state.intervalValue),
        intervalUnit: state.intervalUnit,
        weekdays: state.weekdays,
        windowStart: state.useWindow ? state.windowStart : null,
        windowEnd: state.useWindow ? state.windowEnd : null,
        active: state.active,
      });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Confira os dados.");
      return save({ data: state.id ? { ...parsed.data, id: state.id } : parsed.data });
    },
    onSuccess: async () => {
      setForm(null);
      await refresh();
      toast.success("Número salvo. A mensagem será enviada no horário programado.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const removeMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: async () => {
      setRemoving(null);
      await refresh();
      toast.success("Número excluído.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const toggleMutation = useMutation({
    mutationFn: (input: { id: string; active: boolean }) => toggle({ data: input }),
    onSuccess: refresh,
    onError: (e: Error) => toast.error(e.message),
  });
  const sendMutation = useMutation({
    mutationFn: (id: string) => sendNow({ data: { id } }),
    onSuccess: async (result) => {
      await refresh();
      if (result.ok)
        toast.success(`Mensagem aceita pelo caminho ${ROUTE_LABELS[result.route]}. A entrega aparece no histórico quando for confirmada.`);
      else toast.error(result.error ?? "Não foi possível enviar.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resendMutation = useMutation({
    mutationFn: (id: string) => resend({ data: { id } }),
    onSuccess: async (result) => {
      await refresh();
      if (result.ok)
        toast.success(`Mensagem aceita pelo caminho ${ROUTE_LABELS[result.route]}. A entrega aparece no histórico quando for confirmada.`);
      else toast.error(result.error ?? "Não foi possível reenviar.");
    },
    onError: async (e: Error) => {
      await refresh();
      toast.error(e.message);
    },
  });

  if (form) {
    const set = (patch: Partial<FormState>) => setForm({ ...form, ...patch });
    return (
      <form
        className="space-y-4 border-t pt-5"
        onSubmit={(event) => {
          event.preventDefault();
          saveMutation.mutate(form);
        }}
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-ml-2"
          onClick={() => setForm(null)}
        >
          <ArrowLeft className="size-4" />
          Voltar
        </Button>
        <div className="space-y-2">
          <Label htmlFor="wa-name">Nome</Label>
          <Input
            id="wa-name"
            value={form.name}
            maxLength={100}
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="wa-ddd">Número de WhatsApp</Label>
          <div className="grid grid-cols-[auto_5rem_minmax(0,1fr)] gap-2">
            <span className="h-9 px-3 rounded-md border bg-muted text-sm font-medium flex items-center">
              +55
            </span>
            <div className="relative">
              <span
                aria-hidden
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
              >
                (
              </span>
              <Input
                id="wa-ddd"
                aria-label="DDD"
                placeholder="DDD"
                inputMode="numeric"
                maxLength={2}
                className="px-5 text-center"
                value={form.ddd}
                onChange={(e) => set({ ddd: e.target.value.replace(/\D/g, "").slice(0, 2) })}
              />
              <span
                aria-hidden
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground"
              >
                )
              </span>
            </div>
            <Input
              aria-label="Número"
              placeholder="XXXXX-XXXX"
              inputMode="numeric"
              maxLength={10}
              value={
                form.number.length > 5
                  ? `${form.number.slice(0, 5)}-${form.number.slice(5)}`
                  : form.number
              }
              onChange={(e) => set({ number: e.target.value.replace(/\D/g, "").slice(0, 9) })}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label id="wa-mode">O que enviar</Label>
          <div role="group" aria-labelledby="wa-mode" className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={form.mode === "fixed" ? "default" : "outline"}
              aria-pressed={form.mode === "fixed"}
              onClick={() => set({ mode: "fixed" })}
            >
              <MessageCircle className="size-4" />
              Mensagem fixa
            </Button>
            <Button
              type="button"
              variant={form.mode === "ai" ? "default" : "outline"}
              aria-pressed={form.mode === "ai"}
              onClick={() => set({ mode: "ai" })}
            >
              <Sparkles className="size-4" />
              Contexto para a IA
            </Button>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="wa-message">{form.mode === "ai" ? "Contexto" : "Mensagem fixa"}</Label>
          <Textarea
            id="wa-message"
            rows={4}
            maxLength={1000}
            placeholder={
              form.mode === "ai"
                ? "Ex.: Faça um relatório com o total de pedidos, quantos estão liberados, quantos foram entregues e quais ainda estão sem conferência."
                : undefined
            }
            value={form.message}
            onChange={(e) => set({ message: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            {form.mode === "ai" ? (
              <>
                A cada envio, a GolField IA lê os pedidos dos meses escolhidos, faz o que você pediu aqui e
                manda o resultado com <strong>{AUTOMATIC_MESSAGE_HEADER}</strong> na primeira linha.
                Usa a sua conta ChatGPT conectada.
              </>
            ) : (
              <>
                Enviada automaticamente com <strong>{AUTOMATIC_MESSAGE_HEADER}</strong> em negrito
                na primeira linha.
              </>
            )}
          </p>
        </div>
        {form.mode === "ai" && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Meses do relatório</legend>
            <p className="text-xs text-muted-foreground">Marque um ou mais meses. A IA consultará somente essa seleção em cada envio.</p>
            {months.isPending && <p className="text-sm text-muted-foreground">Carregando meses…</p>}
            {months.isError && <div className="text-sm text-destructive">Não foi possível carregar os meses. <Button type="button" variant="outline" size="sm" onClick={() => months.refetch()}>Tentar novamente</Button></div>}
            <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto rounded-md border border-border p-3">
              {[...new Set([...(months.data?.sheets.map((sheet) => sheet.title) ?? []), ...form.selectedSheets])].map((title) => (
                <label key={title} className="flex items-center gap-2 text-sm min-w-0">
                  <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={form.selectedSheets.includes(title)} onChange={(event) => set({ selectedSheets: event.target.checked ? [...form.selectedSheets, title] : form.selectedSheets.filter((selected) => selected !== title) })} />
                  <span className="break-words">{title}{months.data && !months.data.sheets.some((sheet) => sheet.title === title) ? " (indisponível)" : ""}</span>
                </label>
              ))}
            </div>
            {!form.selectedSheets.length && <p className="text-xs text-muted-foreground">Escolha pelo menos um mês para salvar o relatório.</p>}
          </fieldset>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="wa-start">Primeiro envio</Label>
            <Input
              id="wa-start"
              type="datetime-local"
              value={form.startAt}
              onChange={(e) => set({ startAt: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="wa-interval">Repetir a cada</Label>
            <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
              <Input
                id="wa-interval"
                type="number"
                min={1}
                inputMode="numeric"
                value={form.intervalValue}
                onChange={(e) => set({ intervalValue: e.target.value })}
              />
              <Select
                value={form.intervalUnit}
                onValueChange={(v) => set({ intervalUnit: v as IntervalUnit })}
              >
                <SelectTrigger aria-label="Unidade de tempo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTERVAL_UNITS.map((unit) => (
                    <SelectItem key={unit} value={unit}>
                      {UNIT_LABELS[unit]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-xs text-muted-foreground">
              {form.mode === "ai"
                ? "Menor intervalo com a IA: 15 minutos."
                : "Menor intervalo: 60 segundos."}
            </p>
          </div>
        </div>
        <div className="space-y-2">
          <Label id="wa-weekdays">Dias da semana</Label>
          <div role="group" aria-labelledby="wa-weekdays" className="flex flex-wrap gap-2">
            {WEEKDAY_ORDER.map((day) => {
              const selected = form.weekdays.includes(day);
              return (
                <Button
                  key={day}
                  type="button"
                  size="sm"
                  variant={selected ? "default" : "outline"}
                  aria-pressed={selected}
                  className="w-14"
                  onClick={() =>
                    set({
                      weekdays: selected
                        ? form.weekdays.filter((d) => d !== day)
                        : [...form.weekdays, day],
                    })
                  }
                >
                  {WEEKDAY_LABELS[day]}
                </Button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            A mensagem só é enviada nos dias marcados.
          </p>
        </div>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <Switch
              id="wa-window"
              checked={form.useWindow}
              onCheckedChange={(useWindow) => set({ useWindow })}
            />
            <Label htmlFor="wa-window">Horário de funcionamento</Label>
          </div>
          {form.useWindow ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="wa-window-start" className="text-xs text-muted-foreground">
                  Das
                </Label>
                <Input
                  id="wa-window-start"
                  type="time"
                  value={form.windowStart}
                  onChange={(e) => set({ windowStart: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="wa-window-end" className="text-xs text-muted-foreground">
                  Até
                </Label>
                <Input
                  id="wa-window-end"
                  type="time"
                  value={form.windowEnd}
                  onChange={(e) => set({ windowEnd: e.target.value })}
                />
              </div>
              <p className="col-span-2 text-xs text-muted-foreground">
                A mensagem só é enviada dentro desse horário (horário de Brasília).
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Sem limite: envia em qualquer horário do dia.
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Switch
            id="wa-active"
            checked={form.active}
            onCheckedChange={(active) => set({ active })}
          />
          <Label htmlFor="wa-active">Envio ativo</Label>
        </div>
        <Button type="submit" disabled={saveMutation.isPending} className="w-full sm:w-auto">
          {saveMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
          {form.id ? "Salvar alterações" : "Adicionar número"}
        </Button>
      </form>
    );
  }

  if (removing) {
    return (
      <div className="space-y-4 border-t pt-5">
        <p className="text-sm">
          Excluir <strong>{removing.name}</strong> ({formatPhone(removing.ddd, removing.number)})?
          As mensagens programadas para este número deixam de ser enviadas.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setRemoving(null)}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            disabled={removeMutation.isPending}
            onClick={() => removeMutation.mutate(removing.id)}
          >
            <Trash2 className="size-4" />
            Excluir número
          </Button>
        </div>
      </div>
    );
  }

  const schedules = list.data?.schedules ?? [];
  return (
    <section className="space-y-4 border-t pt-5">
      {list.data && !list.data.fallback && (
        <p className="border-l-2 border-warning pl-3 text-sm text-muted-foreground">
          {list.data.official
            ? "A reserva (Z-API Omni) ainda não foi configurada: se o WhatsApp oficial falhar, a mensagem não terá outro caminho."
            : "Nenhum caminho de envio está configurado. Você já pode cadastrar os números; veja “Caminhos de envio do WhatsApp” nas Configurações."}
        </p>
      )}
      <Button onClick={() => setForm(emptyForm())}>
        <Plus className="size-4" />
        Adicionar número
      </Button>
      {list.isLoading && <Loader2 className="size-5 animate-spin text-muted-foreground" />}
      {list.isError && (
        <p className="text-sm text-destructive">Não foi possível carregar os números.</p>
      )}
      {list.data && schedules.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhum número cadastrado ainda.</p>
      )}
      <ul className="divide-y border-y">
        {schedules.map((s) => (
          <li key={s.id} className="py-4 space-y-2">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
              <div className="min-w-0">
                <p className="font-semibold truncate">{s.name}</p>
                <p className="text-sm text-muted-foreground">{formatPhone(s.ddd, s.number)}</p>
              </div>
              <Switch
                aria-label={`Envio ativo: ${s.name}`}
                checked={s.active}
                disabled={toggleMutation.isPending}
                onCheckedChange={(active) => toggleMutation.mutate({ id: s.id, active })}
              />
            </div>
            {s.mode === "ai" ? (
              <div className="space-y-2 text-sm break-words">
                <p className="line-clamp-3 whitespace-pre-wrap">
                  <Sparkles className="mr-1 inline size-3.5 text-primary" />
                  <span className="font-semibold">Contexto para a IA:</span> {s.message}
                </p>
                <p className="text-xs text-muted-foreground">Meses: {s.selectedSheets.length ? s.selectedSheets.join(", ") : "Nenhum selecionado — edite para escolher antes do próximo envio."}</p>
                {s.lastReport && (
                  <div className="border-l-2 border-border pl-3 text-muted-foreground whitespace-pre-wrap line-clamp-6">
                    <p className="font-bold text-foreground">{AUTOMATIC_MESSAGE_HEADER}</p>
                    <p>{s.lastReport}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-sm whitespace-pre-wrap break-words line-clamp-4">
                <p className="font-bold">{AUTOMATIC_MESSAGE_HEADER}</p>
                <p>{s.message}</p>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              A cada {s.intervalValue} {UNIT_LABELS[s.intervalUnit]} ·{" "}
              {describeWeekdays(s.weekdays)} ·{" "}
              {describeWindow(s.windowStart, s.windowEnd)
                ? `${describeWindow(s.windowStart, s.windowEnd)} · `
                : ""}
              {s.active ? `próximo envio ${formatDate(s.nextRunAt)}` : "envio pausado"}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {s.lastStatus === "generating" && s.lastSentAt ? (
                Date.now() - new Date(s.lastSentAt).getTime() > GENERATING_LIMIT_MS ? (
                  <Badge variant="destructive">
                    A IA não concluiu a mensagem · {formatDate(s.lastSentAt)}
                  </Badge>
                ) : (
                  <Badge variant="secondary">IA escrevendo a mensagem…</Badge>
                )
              ) : s.lastStatus && s.lastSentAt ? (
                <Badge variant={PROBLEM_STATUSES.includes(s.lastStatus) ? "destructive" : "secondary"}>
                  {STATUS_LABELS[s.lastStatus] ?? s.lastStatus} · {formatDate(s.lastSentAt)}
                </Badge>
              ) : (
                <Badge variant="outline">Ainda não enviada</Badge>
              )}
              {s.occurrence?.scheduledFor && NOTICE_STATUSES.includes(s.occurrence.status) && (
                <Badge variant="outline">
                  Previsto para {formatDate(s.occurrence.scheduledFor)}
                  {s.occurrence.expiresAt &&
                  (s.occurrence.status === "pending" || s.occurrence.status === "waiting_connection")
                    ? ` · vale até ${formatTime(s.occurrence.expiresAt)}`
                    : ""}
                </Badge>
              )}
            </div>
            {s.occurrence?.officialError && (
              <p className="text-xs break-words text-muted-foreground" data-testid="whatsapp-official-failure">
                <span className="font-semibold">Principal (oficial) falhou:</span> {s.occurrence.officialError}{" "}
                {DONE_STATUSES.includes(s.occurrence.status)
                  ? "A mensagem seguiu pela reserva Z-API Omni."
                  : "A reserva Z-API Omni assumiu este envio."}
              </p>
            )}
            {s.lastStatus && NOTICE_STATUSES.includes(s.lastStatus) && s.lastError && (
              <div className="space-y-2 text-xs">
                <p
                  className={`break-words ${PROBLEM_STATUSES.includes(s.lastStatus) ? "text-destructive" : "text-muted-foreground"}`}
                >
                  {s.occurrence?.officialError ? <span className="font-semibold">Reserva: </span> : null}
                  {s.lastError}
                </p>
                {s.lastStatus === "unconfirmed" && s.occurrence?.status === "unconfirmed" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={resendMutation.isPending}
                    onClick={() => s.occurrence && resendMutation.mutate(s.occurrence.id)}
                  >
                    {resendMutation.isPending ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Send className="size-4" />
                    )}
                    Reenviar
                  </Button>
                )}
              </div>
            )}
            {s.history.length > 0 && (
              <div className="text-xs" data-testid="whatsapp-history">
                <p className="font-semibold text-muted-foreground">Últimos envios</p>
                <ul className="mt-1 space-y-1">
                  {s.history.map((h) => (
                    <li key={h.id} className="break-words text-muted-foreground">
                      {formatDate(h.scheduledFor ?? h.createdAt)}
                      {h.manual ? " (manual)" : ""} · {ROUTE_LABELS[h.route]} ·{" "}
                      <span className={PROBLEM_STATUSES.includes(h.status) ? "text-destructive" : "text-foreground"}>
                        {STATUS_LABELS[h.status] ?? h.status}
                      </span>
                      {h.officialError ? ` · oficial falhou: ${h.officialError}` : ""}
                      {h.error ? ` · reserva: ${h.error}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                size="sm"
                variant="outline"
                disabled={sendMutation.isPending}
                onClick={() => sendMutation.mutate(s.id)}
              >
                {sendMutation.isPending && sendMutation.variables === s.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Send className="size-4" />
                )}
                Enviar agora
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setForm({
                    id: s.id,
                    mode: s.mode,
                    name: s.name,
                    ddd: s.ddd,
                    number: s.number,
                    message: s.message,
                    selectedSheets: s.selectedSheets,
                    startAt: toLocalInput(new Date(s.startAt)),
                    intervalValue: String(s.intervalValue),
                    intervalUnit: s.intervalUnit,
                    weekdays: s.weekdays,
                    useWindow: !!(s.windowStart && s.windowEnd),
                    windowStart: s.windowStart ?? "08:00",
                    windowEnd: s.windowEnd ?? "18:00",
                    active: s.active,
                  })
                }
              >
                <Pencil className="size-4" />
                Editar
              </Button>
              <Button size="sm" variant="outline" onClick={() => setRemoving(s)}>
                <Trash2 className="size-4" />
                Excluir
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
