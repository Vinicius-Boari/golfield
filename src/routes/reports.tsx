import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  queryOptions,
  useSuspenseQuery,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Plus, FileText, Pencil, Trash2, Play, Clock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ChatWorkspace } from "@/components/chat/chat-workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { MessageResponse } from "@/components/ai-elements/message";
import {
  listReports,
  saveReport,
  deleteReport,
  reportHistory,
  runReportNow,
  generatedReports,
  markReportViewed,
} from "@/lib/reports.functions";
import { listSheets } from "@/lib/sheets.functions";
import { threadsQuery } from "@/lib/chat-queries";
import { reportSchema, type ReportInput } from "@/lib/report-schedule";
import { ReportNotification } from "@/components/report-notification";
const reportsQuery = queryOptions({ queryKey: ["reports"], queryFn: () => listReports() });
type Report = Awaited<ReturnType<typeof listReports>>[number];
const defaults: ReportInput = {
  title: "",
  instruction: "",
  sheets: [],
  frequency: "daily",
  interval_hours: 1,
  interval_value: 1,
  interval_unit: "hours",
  month_day: 1,
  time_of_day: "09:00",
  weekday: 1,
  active: false,
};
const days = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
];
const date = (value: string | null) =>
  value
    ? new Date(value).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";
const frequency = (r: Report) =>
  r.frequency === "hourly"
    ? "A cada hora"
    : r.frequency === "custom"
      ? `A cada ${r.interval_value} ${{ minutes: "minutos", hours: "horas", days: "dias", weeks: "semanas", months: "meses" }[r.interval_unit as "hours"] ?? r.interval_unit}`
      : r.frequency === "monthly"
        ? `Mensal, dia ${r.month_day} às ${r.time_of_day}`
        : r.frequency === "weekly"
          ? `${days[r.weekday]} às ${r.time_of_day}`
          : `Diário às ${r.time_of_day}`;
export const Route = createFileRoute("/reports")({
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(reportsQuery),
      context.queryClient.ensureQueryData(threadsQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Relatórios · GolField IA" },
      {
        name: "description",
        content:
          "Relatórios operacionais personalizados GolField com instruções, meses e horários.",
      },
      { property: "og:title", content: "Relatórios · GolField IA" },
      {
        property: "og:description",
        content: "Relatórios e histórico de análises operacionais GolField.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReportsPage,
});
function ReportsPage() {
  const { data: reports } = useSuspenseQuery(reportsQuery);
  const sheets = useQuery({ queryKey: ["sheets"], queryFn: () => listSheets() });
  const qc = useQueryClient();
  const save = useServerFn(saveReport),
    remove = useServerFn(deleteReport),
    run = useServerFn(runReportNow);
  const [form, setForm] = useState<ReportInput | null>(null);
  const [deleting, setDeleting] = useState<Report | null>(null);
  const [history, setHistory] = useState<Report | null>(null);
  const [page, setPage] = useState(0);
  const [generatedOpen, setGeneratedOpen] = useState(false);
  const [generatedPage, setGeneratedPage] = useState(0);
  const [openedRun, setOpenedRun] = useState<string | null>(null);
  const generated = useQuery({
    queryKey: ["generated-reports", generatedPage],
    queryFn: () => generatedReports({ data: { page: generatedPage } }),
    enabled: generatedOpen,
    refetchInterval: generatedOpen ? 30000 : false,
  });
  const markViewed = useServerFn(markReportViewed);
  const historyData = useQuery({
    queryKey: ["report-history", history?.id, page],
    queryFn: () =>
      history ? reportHistory({ data: { id: history.id, page } }) : Promise.resolve([]),
    enabled: !!history,
    refetchInterval: history ? 10000 : false,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["reports"] });
  const saving = useMutation({
    mutationFn: (data: ReportInput) => save({ data }),
    onSuccess: () => {
      setForm(null);
      void refresh();
      toast.success("Relatório salvo.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const deletion = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      setDeleting(null);
      void refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const generation = useMutation({
    mutationFn: (id: string) => run({ data: { id } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["report-history"] });
      void refresh();
    },
    onError: (e: Error) => {
      toast.error(e.message);
      void refresh();
    },
  });
  const edit = (r: Report) => reportSchema.parse({ ...r, frequency: r.frequency });
  return (
    <ChatWorkspace>
      <header className="min-h-16 py-3 border-b px-5 md:px-8 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <FileText className="size-5 text-primary" />
          <h1 className="font-semibold">Relatórios</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setGeneratedOpen(true)}>
            <FileText />
            Relatórios Gerados
            <ReportNotification />
          </Button>
          <Button onClick={() => setForm({ ...defaults })}>
            <Plus />
            Novo relatório
          </Button>
        </div>
      </header>
      <main className="overflow-y-auto flex-1 px-5 md:px-8 py-7">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-6">
            <Clock className="size-4" />
            Horário de Brasília · {reports.length} relatórios
          </div>
          <p className="text-xs text-muted-foreground mb-6">
            Resultados compartilhados pelo acesso do painel · Horários conferidos na nuvem
          </p>
          {!reports.length ? (
            <div className="py-20 text-center">
              <FileText className="size-12 mx-auto mb-5 text-muted-foreground" />
              <h2 className="font-semibold mb-5">Nenhum relatório cadastrado</h2>
              <Button onClick={() => setForm({ ...defaults })}>
                <Plus />
                Adicionar relatório
              </Button>
            </div>
          ) : (
            <div className="divide-y border-y">
              {reports.map((r) => (
                <section key={r.id} className="py-6 flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="font-semibold break-words">{r.title}</h2>
                      <p className="text-xs text-muted-foreground mt-2">
                        {frequency(r)} · {r.sheets.join(", ")}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Próxima execução: {date(r.next_run_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs">{r.active ? "Ativo" : "Inativo"}</span>
                      <Switch
                        aria-label={`Ativar ${r.title}`}
                        checked={r.active}
                        disabled={saving.isPending}
                        onCheckedChange={(active) => saving.mutate({ ...edit(r), active })}
                      />
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words line-clamp-3">
                    {r.instruction}
                  </p>
                  {r.pause_reason && (
                    <p role="alert" className="text-sm text-destructive">
                      Pausado: {r.pause_reason}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setHistory(r);
                        setPage(0);
                      }}
                    >
                      <FileText />
                      Resultados
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={generation.isPending}
                      onClick={() => {
                        setHistory(r);
                        setPage(0);
                        generation.mutate(r.id);
                      }}
                    >
                      {generation.isPending && generation.variables === r.id ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Play />
                      )}
                      Gerar agora
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Editar ${r.title}`}
                      title="Editar relatório"
                      onClick={() => setForm(edit(r))}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Excluir ${r.title}`}
                      title="Excluir relatório"
                      onClick={() => setDeleting(r)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </main>
      <Dialog
        open={!!form}
        onOpenChange={(open) => {
          if (!open) setForm(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Editar relatório" : "Novo relatório"}</DialogTitle>
            <DialogDescription>Instrução, meses e horário de Brasília</DialogDescription>
          </DialogHeader>
          {form && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = reportSchema.safeParse(form);
                if (!parsed.success) {
                  toast.error("Preencha o nome, a instrução e pelo menos um mês.");
                  return;
                }
                saving.mutate(parsed.data);
              }}
              className="space-y-5"
            >
              <label className="block text-sm space-y-2">
                <span>Nome do relatório</span>
                <Input
                  required
                  maxLength={100}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </label>
              <label className="block text-sm space-y-2">
                <span>Instrução para a IA</span>
                <Textarea
                  required
                  className="min-h-32"
                  maxLength={20000}
                  value={form.instruction}
                  onChange={(e) => setForm({ ...form, instruction: e.target.value })}
                />
              </label>
              <fieldset>
                <legend className="text-sm mb-2">Meses</legend>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-40 overflow-y-auto">
                  {sheets.data?.sheets.map((s) => (
                    <label key={s.id} className="text-xs flex items-center gap-2 py-1">
                      <Checkbox
                        checked={form.sheets.includes(s.title)}
                        onCheckedChange={(on) =>
                          setForm({
                            ...form,
                            sheets: on
                              ? [...form.sheets, s.title]
                              : form.sheets.filter((t) => t !== s.title),
                          })
                        }
                      />
                      {s.title}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm">Frequência</label>
                  <Select
                    value={form.frequency}
                    onValueChange={(v) =>
                      setForm({ ...form, frequency: reportSchema.shape.frequency.parse(v) })
                    }
                  >
                    <SelectTrigger aria-label="Frequência">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hourly">De hora em hora</SelectItem>
                      <SelectItem value="daily">Diário</SelectItem>
                      <SelectItem value="weekly">Semanal</SelectItem>
                      <SelectItem value="monthly">Mensal</SelectItem>
                      <SelectItem value="custom">Personalizado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {form.frequency === "custom" ? (
                  <div className="space-y-2">
                    <label className="text-sm">Intervalo</label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        min={1}
                        max={525600}
                        aria-label="Quantidade do intervalo"
                        value={form.interval_value}
                        onChange={(e) =>
                          setForm({ ...form, interval_value: Number(e.target.value) })
                        }
                      />
                      <Select
                        value={form.interval_unit}
                        onValueChange={(v) =>
                          setForm({
                            ...form,
                            interval_unit: reportSchema.shape.interval_unit.parse(v),
                          })
                        }
                      >
                        <SelectTrigger aria-label="Unidade do intervalo">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="minutes">Minutos</SelectItem>
                          <SelectItem value="hours">Horas</SelectItem>
                          <SelectItem value="days">Dias</SelectItem>
                          <SelectItem value="weeks">Semanas</SelectItem>
                          <SelectItem value="months">Meses</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ) : (
                  form.frequency !== "hourly" && (
                    <label className="text-sm space-y-2">
                      <span>Horário</span>
                      <Input
                        type="time"
                        required
                        value={form.time_of_day}
                        onChange={(e) => setForm({ ...form, time_of_day: e.target.value })}
                      />
                    </label>
                  )
                )}
              </div>
              {form.frequency === "weekly" && (
                <Select
                  value={String(form.weekday)}
                  onValueChange={(v) => setForm({ ...form, weekday: Number(v) })}
                >
                  <SelectTrigger aria-label="Dia da semana">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {days.map((d, i) => (
                      <SelectItem key={d} value={String(i)}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {form.frequency === "monthly" && (
                <label className="block text-sm space-y-2">
                  <span>Dia do mês</span>
                  <Input
                    type="number"
                    min={1}
                    max={31}
                    value={form.month_day}
                    onChange={(e) => setForm({ ...form, month_day: Number(e.target.value) })}
                  />
                </label>
              )}
              <label className="flex items-center gap-3 text-sm">
                <Switch
                  checked={form.active}
                  onCheckedChange={(active) => setForm({ ...form, active })}
                />
                Ativar geração automática
              </label>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setForm(null)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={saving.isPending}>
                  {saving.isPending && <Loader2 className="animate-spin" />}Salvar relatório
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir relatório?</DialogTitle>
            <DialogDescription>
              “{deleting?.title}” e seus resultados serão excluídos. A planilha não será alterada.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={deletion.isPending}
              onClick={() => {
                if (deleting) deletion.mutate(deleting.id);
              }}
            >
              <Trash2 />
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!history}
        onOpenChange={(open) => {
          if (!open) setHistory(null);
        }}
      >
        <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{history?.title}</DialogTitle>
            <DialogDescription>Histórico de relatórios · Brasília</DialogDescription>
          </DialogHeader>
          {generation.isPending && (
            <p role="status" className="text-sm text-muted-foreground">
              Pensando...
            </p>
          )}
          {historyData.isPending ? (
            <Loader2 className="animate-spin" />
          ) : historyData.data?.length ? (
            <div className="divide-y">
              {historyData.data.map((r) => (
                <article key={r.id} className="py-5 space-y-3">
                  <div className="text-xs text-muted-foreground">
                    {date(r.created_at)} ·{" "}
                    {r.status === "completed"
                      ? "Concluído"
                      : r.status === "running"
                        ? "Pensando..."
                        : r.status === "unknown"
                          ? "Resultado incerto"
                          : "Falha"}
                  </div>
                  {r.error && <p className="text-sm text-destructive">{r.error}</p>}
                  {r.result && <MessageResponse>{r.result}</MessageResponse>}
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum resultado ainda.</p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={!page} onClick={() => setPage((p) => p - 1)}>
              Anterior
            </Button>
            <Button
              variant="outline"
              disabled={(historyData.data?.length ?? 0) < 20}
              onClick={() => setPage((p) => p + 1)}
            >
              Próximo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={generatedOpen} onOpenChange={setGeneratedOpen}>
        <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Relatórios Gerados</DialogTitle>
            <DialogDescription>Resultados compartilhados do GolField</DialogDescription>
          </DialogHeader>
          {generated.isPending ? (
            <Loader2 className="animate-spin" />
          ) : !generated.data?.length ? (
            <p className="text-sm text-muted-foreground">Nenhum relatório gerado ainda.</p>
          ) : (
            <div className="divide-y">
              {generated.data.map((r) => (
                <article key={r.id} className="py-4 space-y-3">
                  <Button
                    variant="ghost"
                    className="w-full justify-start h-auto whitespace-normal text-left"
                    onClick={async () => {
                      setOpenedRun(r.id);
                      if (!r.viewed_at) {
                        await markViewed({ data: { id: r.id } });
                        void qc.invalidateQueries({ queryKey: ["unread-reports"] });
                        void qc.invalidateQueries({ queryKey: ["generated-reports"] });
                      }
                    }}
                  >
                    <FileText />
                    <span className="flex-1">
                      {r.ai_reports?.title ?? "Relatório"}
                      <span className="block text-xs text-muted-foreground">
                        {date(r.created_at)}
                      </span>
                    </span>
                    {!r.viewed_at && <span className="text-xs text-destructive">Novo</span>}
                  </Button>
                  {openedRun === r.id && (
                    <div className="space-y-3">
                      {r.error && <p className="text-sm text-destructive">{r.error}</p>}
                      {r.result && <MessageResponse>{r.result}</MessageResponse>}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={!generatedPage}
              onClick={() => setGeneratedPage((p) => p - 1)}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              disabled={(generated.data?.length ?? 0) < 20}
              onClick={() => setGeneratedPage((p) => p + 1)}
            >
              Próximo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ChatWorkspace>
  );
}
