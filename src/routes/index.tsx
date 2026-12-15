import { printOrders } from "@/lib/print-orders";
import { displayBooleanValue, sheetValueFromDisplay } from "@/lib/boolean-labels";
import { earlierMonthTitles, fieldSuggestions } from "@/lib/field-suggestions";
import { SuggestInput } from "@/components/suggest-input";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { getDashboardSession, validateDashboardLogin } from "@/lib/dashboard-login.functions";
import {
  dashboardViewSchema,
  filterDashboardRows,
  validOrderRows,
  orderColumns,
  orderHiddenWithoutNumber,
} from "@/lib/dashboard-view";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo, useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Search,
  Download,
  RefreshCw,
  Database,
  LayoutDashboard,
  TrendingUp,
  Activity,
  Sparkles,
  Calendar,
  Filter,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  CheckCircle2,
  Circle,
  ArrowUpRight,
  Menu,
  X,
  Box,
  Lock,
  User,
  Eye,
  EyeOff,
  ExternalLink,
  Plus,
  Pencil,
  Printer,
} from "lucide-react";

import {
  getSheetData,
  listSheets,
  getLatestAutoMonth,
  appendSheetRow,
  updateSheetRow,
  createSheetMonth,
} from "@/lib/sheets.functions";
import { MONTH_HEADERS, monthSchema } from "@/lib/sheet-month";
import { dashboardColumnOrder } from "@/lib/dashboard-column-order";
import { findDuplicateOrders, type DuplicateOrder } from "@/lib/order-duplicates";
import {
  removeDashboardTab,
  restoreDashboardTab,
  tabsForNewMonth,
  visibleTabTitles,
} from "@/lib/dashboard-tabs";
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

import {
  classifyColumns,
  countBy,
  downloadCSV,
  isNumericLike,
  parseDate,
  timeSeries,
  toNumber,
} from "@/lib/dashboard-utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ThemeToggle } from "@/components/theme-toggle";
import { DashboardSettings } from "@/components/dashboard-settings";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GolField DashBoard" },
      {
        name: "description",
        content:
          "Painel operacional GolField com pedidos, liberação, notas fiscais e entregas conectado ao Google Sheets.",
      },
      { property: "og:title", content: "GolField DashBoard" },
      {
        property: "og:description",
        content: "Pedidos, liberação, notas fiscais e entregas no painel GolField.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});

const CHART_COLORS = [
  "oklch(0.62 0.22 264)",
  "oklch(0.7 0.2 200)",
  "oklch(0.75 0.18 145)",
  "oklch(0.78 0.19 70)",
  "oklch(0.7 0.22 25)",
  "oklch(0.65 0.22 320)",
  "oklch(0.72 0.18 100)",
  "oklch(0.68 0.2 235)",
];

function LoginPage({ onLogin }: { onLogin: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const validate = useServerFn(validateDashboardLogin);
  const [loggingIn, setLoggingIn] = useState(false);
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loggingIn) return;
    setLoggingIn(true);
    setError("");
    try {
      const result = await validate({ data: { username, password } });
      if (!result.allowed) {
        setError("Credenciais inválidas");
        return;
      }
      localStorage.setItem("auth_token", "authorized");
      localStorage.setItem("auth_expiry", String(result.expiresAt));
      setPassword("");
      onLogin();
    } catch {
      setError("Não foi possível entrar. Tente novamente.");
    } finally {
      setLoggingIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 ambient-bg">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full glass p-8 rounded-lg border border-border shadow-panel space-y-8"
      >
        <div className="text-center space-y-2">
          <div className="h-16 w-16 bg-primary rounded-lg flex items-center justify-center mx-auto mb-4 shadow-lg ">
            <Lock className="h-8 w-8 text-primary-foreground" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">GolField</h1>
          <p className="text-muted-foreground">Área Restrita</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium px-1">Usuário</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Seu usuário"
                className="pl-10 h-12 rounded-lg bg-background/50 border-border focus:ring-primary/20"
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium px-1">Senha</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Sua senha"
                className="pl-10 h-12 rounded-lg bg-background/50 border-border focus:ring-primary/20"
                required
              />
              <Button variant="ghost"
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          {error && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-sm text-destructive text-center font-medium"
            >
              {error}
            </motion.p>
          )}

          <Button
            type="submit"
            disabled={loggingIn}
            className="w-full h-12 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-lg  transition-all active:scale-95"
          >
            Entrar no Painel
          </Button>
        </form>
      </motion.div>
    </div>
  );
}

function DashboardPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingLogin, setCheckingLogin] = useState(true);
  useEffect(() => {
    void getDashboardSession()
      .then((session) => setIsAuthenticated(session.allowed))
      .catch(() => setIsAuthenticated(false))
      .finally(() => setCheckingLogin(false));
  }, []);

  const sheetsQuery = useQuery({
    queryKey: ["sheets"],
    queryFn: () => listSheets(),
    refetchInterval: 60_000,
    enabled: isAuthenticated,
  });

  const [activeSheet, setActiveSheet] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [extraTabs, setExtraTabs] = useState<string[]>([]);
  const [hiddenTabs, setHiddenTabs] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem("extra_tabs") ?? "[]");
      if (Array.isArray(raw) && raw.every((value) => typeof value === "string")) setExtraTabs(raw);
      const hidden: unknown = JSON.parse(localStorage.getItem("hidden_tabs") ?? "[]");
      if (Array.isArray(hidden) && hidden.every((value) => typeof value === "string")) setHiddenTabs(hidden);
    } catch {
      /* Ignore invalid saved tab preferences. */
    }
  }, []);

  const visibleTitles = useMemo(
    () => visibleTabTitles(extraTabs, hiddenTabs),
    [extraTabs, hiddenTabs],
  );

  const availableSheets = useMemo(() => {
    if (!isAuthenticated) return [];
    return (sheetsQuery.data?.sheets ?? [])
      .filter((s) => visibleTitles.includes(s.title.toUpperCase().trim()))
      .sort(
        (a, b) =>
          visibleTitles.indexOf(a.title.toUpperCase().trim()) -
          visibleTitles.indexOf(b.title.toUpperCase().trim()),
      );
  }, [sheetsQuery.data, isAuthenticated, visibleTitles]);

  const autoMonthQuery = useQuery({
    queryKey: ["auto-month"],
    queryFn: () => getLatestAutoMonth(),
    refetchInterval: 10 * 60_000,
    enabled: isAuthenticated,
  });
  // When the panel opens a new month by itself, each browser switches its menu once
  // to that month plus the one before it; later choices of the person are kept.
  useEffect(() => {
    const sheets = sheetsQuery.data?.sheets;
    const latest = autoMonthQuery.data?.[0];
    if (!sheets || !latest) return;
    if (localStorage.getItem("auto_month_applied") === latest.period) return;
    const sheet = sheets.find(
      (item) => item.title.toUpperCase().trim() === latest.title.toUpperCase().trim(),
    );
    if (!sheet) return;
    let savedHidden: string[] = [];
    try {
      const raw: unknown = JSON.parse(localStorage.getItem("hidden_tabs") ?? "[]");
      if (Array.isArray(raw)) savedHidden = raw.filter((value) => typeof value === "string");
    } catch {
      /* Ignore invalid saved tab preferences. */
    }
    const next = tabsForNewMonth(
      sheet.title,
      sheets.map((item) => item.title),
      savedHidden,
    );
    setExtraTabs(next.extraTabs);
    setHiddenTabs(next.hiddenTabs);
    localStorage.setItem("extra_tabs", JSON.stringify(next.extraTabs));
    localStorage.setItem("hidden_tabs", JSON.stringify(next.hiddenTabs));
    localStorage.setItem("auto_month_applied", latest.period);
    setActiveSheet(sheet.title);
  }, [autoMonthQuery.data, sheetsQuery.data]);

  const addExtraTab = (title: string) => {
    const up = title.toUpperCase().trim();
    if (visibleTitles.includes(up)) return;
    const next = restoreDashboardTab(title, extraTabs, hiddenTabs);
    setExtraTabs(next.extraTabs);
    setHiddenTabs(next.hiddenTabs);
    localStorage.setItem("extra_tabs", JSON.stringify(next.extraTabs));
    localStorage.setItem("hidden_tabs", JSON.stringify(next.hiddenTabs));
    setActiveSheet(title);
  };

  const removeExtraTab = (title: string) => {
    const next = removeDashboardTab(title, extraTabs, hiddenTabs);
    setExtraTabs(next.extraTabs);
    setHiddenTabs(next.hiddenTabs);
    localStorage.setItem("extra_tabs", JSON.stringify(next.extraTabs));
    localStorage.setItem("hidden_tabs", JSON.stringify(next.hiddenTabs));
    if (activeSheet === title || activeSheet === null) setActiveSheet(null);
    toast.success(`Mês "${title}" removido do painel.`);
  };

  useEffect(() => {
    if (!isAuthenticated || !sheetsQuery.data) return;
    try {
      const raw = sessionStorage.getItem("golfield_pending_view");
      if (!raw) return;
      const view = dashboardViewSchema.parse(JSON.parse(raw));
      if (
        !view.sheetTitle ||
        !sheetsQuery.data.sheets.some((sheet) => sheet.title === view.sheetTitle)
      )
        return;
      setActiveSheet(view.sheetTitle);
      if (!visibleTitles.includes(view.sheetTitle.toUpperCase().trim())) {
        const next = restoreDashboardTab(view.sheetTitle, extraTabs, hiddenTabs);
        setExtraTabs(next.extraTabs);
        setHiddenTabs(next.hiddenTabs);
        localStorage.setItem("extra_tabs", JSON.stringify(next.extraTabs));
        localStorage.setItem("hidden_tabs", JSON.stringify(next.hiddenTabs));
      }
    } catch {
      sessionStorage.removeItem("golfield_pending_view");
    }
  }, [isAuthenticated, sheetsQuery.data, visibleTitles, extraTabs, hiddenTabs]);

  if (checkingLogin)
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <RefreshCw className="size-5 animate-spin" />
      </div>
    );
  if (!isAuthenticated) {
    return <LoginPage onLogin={() => setIsAuthenticated(true)} />;
  }

  const current =
    (availableSheets.some((sheet) => sheet.title === activeSheet) ? activeSheet : null) ??
    availableSheets[availableSheets.length - 1]?.title ??
    null;

  return (
    <div className="min-h-screen bg-background text-foreground ambient-bg">
      <div className="flex">
        {/* Sidebar */}
        <Sidebar
          spreadsheetTitle={sheetsQuery.data?.title}
          sheets={sheetsQuery.data?.sheets ?? []}
          visibleTitles={visibleTitles}
          onAddTab={addExtraTab}
          onRemoveTab={removeExtraTab}
          current={current}
          onSelect={(t) => {
            setActiveSheet(t);
            setSidebarOpen(false);
          }}
          open={sidebarOpen}
          collapsed={sidebarCollapsed}
          onClose={() => setSidebarOpen(false)}
        />

        <div className={cn("flex-1 min-w-0", !sidebarCollapsed && "lg:pl-72")}>
          <Header
            onMenu={() => setSidebarOpen(true)}
            onToggleSidebar={() => setSidebarCollapsed((value) => !value)}
            sidebarCollapsed={sidebarCollapsed}
            sheetTitle={current}
          />
          <main className="px-4 md:px-8 pb-16 pt-6 space-y-6">
            {sheetsQuery.isError ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
                Erro ao conectar: {(sheetsQuery.error as Error).message}
              </div>
            ) : current ? (
              <SheetDashboard key={current} sheetTitle={current} />
            ) : (
              <div className="text-muted-foreground text-sm flex items-center gap-2">
                {sheetsQuery.isPending ? "Carregando planilhas…" : "Nenhum mês no painel. Adicione um mês pelo botão +."}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

function Sidebar({
  spreadsheetTitle,
  sheets,
  visibleTitles,
  onAddTab,
  onRemoveTab,
  current,
  onSelect,
  open,
  collapsed,
  onClose,
}: {
  spreadsheetTitle?: string;
  sheets: { id: number; title: string; rowCount: number }[];
  visibleTitles: string[];
  onAddTab: (title: string) => void;
  onRemoveTab: (title: string) => void;
  current: string | null;
  onSelect: (t: string) => void;
  open: boolean;
  collapsed: boolean;
  onClose: () => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [monthName, setMonthName] = useState("");
  const [createError, setCreateError] = useState("");
  const [monthToRemove, setMonthToRemove] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const createMonthFn = useServerFn(createSheetMonth);
  const createMutation = useMutation({
    mutationFn: (title: string) => createMonthFn({ data: { title } }),
    onSuccess: async (month) => {
      queryClient.setQueryData(
        ["sheets"],
        (
          previous:
            | { title: string; sheets: { id: number; title: string; rowCount: number }[] }
            | undefined,
        ) =>
          previous
            ? {
                ...previous,
                sheets: [...previous.sheets.filter((sheet) => sheet.id !== month.id), month],
              }
            : previous,
      );
      onAddTab(month.title);
      setCreateOpen(false);
      setMonthName("");
      toast.success(`Mês "${month.title}" criado.`);
      await queryClient.invalidateQueries({ queryKey: ["sheets"] });
    },
    onError: (error: Error) => setCreateError(error.message),
  });
  const visibleSheets = sheets
    .filter((s) => visibleTitles.includes(s.title.toUpperCase().trim()))
    .sort(
      (a, b) =>
        visibleTitles.indexOf(a.title.toUpperCase().trim()) -
        visibleTitles.indexOf(b.title.toUpperCase().trim()),
    );
  const addableSheets = sheets.filter((s) => !visibleTitles.includes(s.title.toUpperCase().trim()));

  return (
    <>
      {/* Mobile overlay */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-overlay z-40 lg:hidden"
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      <aside
        id="dashboard-sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-72 bg-sidebar border-r flex flex-col transition-transform duration-300",
          open ? "translate-x-0" : "-translate-x-full",
          collapsed ? "lg:hidden" : "lg:translate-x-0",
        )}
      >
        <div className="flex items-center justify-between px-6 py-5 border-b">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-primary flex items-center justify-center text-primary-foreground shadow-lg ">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <div className="font-bold tracking-tight text-sm text-foreground">GolField</div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                DashBoard
              </div>
            </div>
          </div>
          <Button variant="ghost"
            className="lg:hidden text-muted-foreground"
            onClick={onClose}
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="px-4 py-4 space-y-1 flex-1 overflow-y-auto scrollbar-thin">
          <div className="px-2 py-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Planilha
          </div>
          <div className="px-2 pb-3 text-xs text-muted-foreground line-clamp-2">
            {spreadsheetTitle ?? "Carregando…"}
          </div>
          <div className="px-2 py-2 flex items-center gap-2">
            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-muted-foreground"
                  aria-label="Adicionar aba"
                  title="Adicionar aba"
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent side="right" align="start" className="w-64 p-2">
                <Button
                  className="w-full justify-start gap-2 mb-2"
                  onClick={() => {
                    setPickerOpen(false);
                    setCreateError("");
                    setCreateOpen(true);
                  }}
                >
                  <Plus className="size-4" /> Criar novo mês
                </Button>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground px-2 py-1.5">
                  Adicionar aba da planilha
                </div>
                <div className="max-h-72 overflow-y-auto scrollbar-thin">
                  {addableSheets.length === 0 ? (
                    <div className="px-2 py-3 text-xs text-muted-foreground">
                      Todas as abas já estão visíveis.
                    </div>
                  ) : (
                    addableSheets.map((s) => (
                      <Button variant="ghost"
                        key={s.id}
                        onClick={() => {
                          onAddTab(s.title);
                          setPickerOpen(false);
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-sm text-foreground hover:bg-muted text-left"
                      >
                        <Plus className="h-3.5 w-3.5 opacity-60 shrink-0" />
                        <span className="truncate flex-1">{s.title.trim()}</span>
                      </Button>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>
            <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Abas
            </span>
          </div>
          {visibleSheets.map((s) => {
            const active = s.title === current;
            return (
              <div key={s.id} className="group relative">
                <Button variant="ghost"
                  onClick={() => onSelect(s.title)}
                  className={cn(
                    "w-full flex items-center gap-2 pl-3 pr-10 py-2 rounded-lg text-sm transition-all",
                    active
                      ? "bg-accent text-primary font-semibold"
                      : "hover:bg-muted text-muted-foreground hover:text-foreground",
                  )}
                >
                  {active ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 shrink-0 opacity-40" />
                  )}
                  <span className="truncate flex-1 text-left">{s.title.trim()}</span>
                </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMonthToRemove(s.title);
                    }}
                    className={cn(
                      "absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 rounded flex items-center justify-center",
                      active
                        ? "text-primary hover:bg-primary/10 hover:text-destructive"
                        : "text-muted-foreground hover:bg-muted hover:text-destructive",
                    )}
                    aria-label={`Excluir mês ${s.title}`}
                    title="Excluir mês do painel"
                  >
                    <X className="h-3 w-3" />
                  </Button>
              </div>
            );
          })}
        </div>

        <div className="px-4 py-3 no-print space-y-2">
          <Button
            asChild
            variant="ghost"
            className="w-full h-12 justify-start gap-3 border border-border bg-primary/10 hover:bg-primary/20"
          >
            <Link to="/chat">
              <img src="/golfield-assistant.svg" alt="" className="size-7 rounded" />
              <span className="font-medium">GolField IA</span>
            </Link>
          </Button>
          <DashboardSettings />
        </div>
        <div className="px-6 py-4 border-t text-[11px] text-muted-foreground flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-success"></span>
          </span>
          Sincronizando a cada 30s
        </div>
      </aside>
      <AlertDialog open={monthToRemove !== null} onOpenChange={(value) => { if (!value) setMonthToRemove(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir mês do painel?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              Deseja remover o mês "{monthToRemove}" do painel? Os pedidos e dados na planilha serão preservados. Você poderá adicionar esse mês novamente pelo botão +.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => {
                if (monthToRemove === null) return;
                onRemoveTab(monthToRemove);
                setMonthToRemove(null);
              }}>Excluir mês</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog
        open={createOpen}
        onOpenChange={(value) => {
          if (!createMutation.isPending) setCreateOpen(value);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Criar novo mês</DialogTitle>
            <DialogDescription>Nova aba na planilha GolField.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (createMutation.isPending) return;
              const parsed = monthSchema.safeParse({ title: monthName });
              if (!parsed.success) {
                setCreateError(parsed.error.issues[0]?.message ?? "Confira o nome.");
                return;
              }
              setCreateError("");
              createMutation.mutate(parsed.data.title);
            }}
          >
            <div className="space-y-2">
              <label htmlFor="new-month-name" className="text-sm font-medium">
                Nome do mês
              </label>
              <Input
                id="new-month-name"
                autoFocus
                value={monthName}
                onChange={(event) => setMonthName(event.target.value)}
                maxLength={100}
                placeholder="Ex.: JANEIRO 2027"
                disabled={createMutation.isPending}
              />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Colunas</p>
              <ol className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {MONTH_HEADERS.map((header, index) => (
                  <li key={header}>
                    {index + 1}. {header}
                  </li>
                ))}
              </ol>
            </div>
            {createError && (
              <p role="alert" className="text-sm text-destructive break-words">
                {createError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={createMutation.isPending}
                onClick={() => setCreateOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={createMutation.isPending || !monthName.trim()}>
                {createMutation.isPending ? (
                  <RefreshCw className="mr-2 size-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 size-4" />
                )}
                {createMutation.isPending ? "Criando…" : "Criar mês"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Header({ onMenu, onToggleSidebar, sidebarCollapsed, sheetTitle }: {
  onMenu: () => void;
  onToggleSidebar: () => void;
  sidebarCollapsed: boolean;
  sheetTitle: string | null;
}) {
  return (
    <header className="sticky top-0 z-30 bg-card border-b">
      <div className="flex items-center gap-3 px-4 md:px-8 h-16">
        <Button
          variant="outline"
          className="hidden lg:inline-flex shrink-0 gap-2 border-primary/30 bg-primary/10 text-primary font-semibold hover:bg-primary/20 hover:text-primary"
          onClick={onToggleSidebar}
          aria-label={sidebarCollapsed ? "Mostrar menu lateral" : "Esconder menu lateral"}
          title={sidebarCollapsed ? "Mostrar menu lateral" : "Esconder menu lateral"}
          aria-controls="dashboard-sidebar"
          aria-expanded={!sidebarCollapsed}
        >
          {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          <span>{sidebarCollapsed ? "Mostrar menu lateral" : "Esconder menu lateral"}</span>
        </Button>
        <Button variant="ghost"
          className="lg:hidden text-muted-foreground"
          onClick={onMenu}
          aria-label="Abrir menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
        <div className="flex items-center gap-2 min-w-0">
          <LayoutDashboard className="h-4 w-4 text-muted-foreground shrink-0" />
          <span className="hidden sm:inline text-sm text-muted-foreground">Operações /</span>
          <span className="font-semibold truncate">
            {sheetTitle?.trim() ?? "Painel"}
          </span>
          <Badge
            variant="secondary"
            className="hidden sm:inline-flex ml-2 text-[10px] font-medium bg-success/10 text-success text-success border-none"
          >
            <Activity className="h-3 w-3 mr-1" /> Sincronizado
          </Badge>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

function SheetDashboard({ sheetTitle }: { sheetTitle: string }) {
  const dataQuery = useQuery({
    queryKey: ["sheet", sheetTitle],
    queryFn: () => getSheetData({ data: { title: sheetTitle } }),
    refetchInterval: 30_000,
  });
  // Field suggestions also draw on the month(s) just before this one.
  const sheetsQuery = useQuery({ queryKey: ["sheets"], queryFn: () => listSheets() });
  const earlierTitles = useMemo(
    () =>
      earlierMonthTitles(
        sheetTitle,
        (sheetsQuery.data?.sheets ?? []).map((sheet) => sheet.title),
      ),
    [sheetTitle, sheetsQuery.data],
  );
  const earlierMonths = useQueries({
    queries: earlierTitles.map((title) => ({
      queryKey: ["sheet", title],
      queryFn: () => getSheetData({ data: { title } }),
      staleTime: 5 * 60_000,
    })),
    combine: (results) =>
      results.flatMap((result) =>
        result.data ? [{ headers: result.data.headers, rows: result.data.rows }] : [],
      ),
  });

  if (dataQuery.isLoading) return <LoadingSkeleton />;
  if (dataQuery.error)
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
        Erro ao carregar: {(dataQuery.error as Error).message}
      </div>
    );
  if (!dataQuery.data) return null;

  return (
    <DashboardContent
      headers={dataQuery.data.headers}
      sourceHeaders={dataQuery.data.sourceHeaders}
      rows={dataQuery.data.rows}
      earlierMonths={earlierMonths}
      sheetTitle={sheetTitle}
      lastUpdated={dataQuery.dataUpdatedAt}
      isFetching={dataQuery.isFetching}
      refetch={() => dataQuery.refetch()}
    />
  );
}

function DashboardContent({
  headers,
  sourceHeaders,
  rows,
  earlierMonths,
  sheetTitle,
  lastUpdated,
  isFetching,
  refetch,
}: {
  headers: string[];
  sourceHeaders: string[];
  rows: Record<string, string>[];
  earlierMonths: { headers: string[]; rows: Record<string, string>[] }[];
  sheetTitle: string;
  lastUpdated: number;
  isFetching: boolean;
  refetch: () => void;
}) {
  const cols = useMemo(() => classifyColumns(headers, rows), [headers, rows]);
  const suggestions = useMemo(
    () => fieldSuggestions(headers, rows, new Date(), earlierMonths),
    [headers, rows, earlierMonths],
  );

  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [dateFromEntrada, setDateFromEntrada] = useState<string>("");
  const [dateToEntrada, setDateToEntrada] = useState<string>("");
  const [dateFromSaida, setDateFromSaida] = useState<string>("");
  const [dateToSaida, setDateToSaida] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [showOnlyEnvio, setShowOnlyEnvio] = useState(false);
  const [isPrintingAll, setIsPrintingAll] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [showPrintOptions, setShowPrintOptions] = useState(false);
  const [showPdfOptions, setShowPdfOptions] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const topScrollRef = useRef<HTMLDivElement>(null);
  const topScrollContentRef = useRef<HTMLDivElement>(null);
  const floatingHeadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tableScroll = tableScrollRef.current;
    const topScroll = topScrollRef.current;
    const topContent = topScrollContentRef.current;
    const floatingHead = floatingHeadRef.current;
    if (!tableScroll || !topScroll || !topContent || !floatingHead) return;
    const updatePosition = () => {
      const rect = tableScroll.getBoundingClientRect();
      const panelBottom = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const top = Math.max(0, panelBottom);
      const headHeight = tableScroll.querySelector("thead")?.getBoundingClientRect().height ?? 48;
      const fixed = !isPrintingAll && !isGeneratingPdf && rect.top < top + 14 && rect.bottom > top + 14 + headHeight;
      floatingHead.style.display = fixed ? "block" : "none";
      topScroll.classList.toggle("orders-table-top-scroll-fixed", fixed);
      if (fixed) {
        for (const element of [topScroll, floatingHead]) {
          element.style.left = `${rect.left}px`;
          element.style.width = `${tableScroll.clientWidth}px`;
        }
        topScroll.style.top = `${top}px`;
        floatingHead.style.top = `${top + 14}px`;
        floatingHead.scrollLeft = tableScroll.scrollLeft;
      } else {
        topScroll.style.removeProperty("left");
        topScroll.style.removeProperty("width");
        topScroll.style.removeProperty("top");
      }
    };
    const updateWidth = () => {
      topContent.style.width = `${tableScroll.scrollWidth}px`;
      topScroll.scrollLeft = tableScroll.scrollLeft;
      const table = tableScroll.querySelector("table");
      const floatingTable = floatingHead.querySelector("table");
      if (table && floatingTable) {
        floatingTable.style.width = `${table.getBoundingClientRect().width}px`;
        const widths = Array.from(table.querySelectorAll("thead th"), (cell) => cell.getBoundingClientRect().width);
        floatingTable.querySelectorAll("th").forEach((cell, index) => {
          cell.style.width = `${widths[index] ?? 0}px`;
        });
      }
      updatePosition();
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(tableScroll);
    const table = tableScroll.querySelector("table");
    if (table) observer.observe(table);
    window.addEventListener("resize", updateWidth);
    window.addEventListener("scroll", updatePosition, { passive: true });
    tableScroll.addEventListener("scroll", updatePosition, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateWidth);
      window.removeEventListener("scroll", updatePosition);
      tableScroll.removeEventListener("scroll", updatePosition);
    };
  }, [headers, rows.length, page, isPrintingAll, isGeneratingPdf]);

  const handleDownloadPdf = async (all: boolean) => {
    setIsGeneratingPdf(true);
    if (all) setIsPrintingAll(true);
    setShowPdfOptions(false);

    // Wait for state update and re-render
    setTimeout(async () => {
      const element = reportRef.current;
      if (!element) return;

      const opt = {
        margin: 10,
        pagebreak: { mode: ["avoid-all", "css", "legacy"] },
        filename: `relatorio-${sheetTitle.toLowerCase().replace(/\s+/g, "-")}-${new Date().toLocaleDateString("pt-BR")}.pdf`,
        image: { type: "jpeg" as const, quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          letterRendering: true,
        },
        jsPDF: { unit: "mm", format: "a4", orientation: "landscape" as const },
      };

      try {
        const { default: html2pdf } = await import("html2pdf.js");
        await html2pdf().set(opt).from(element).save();
      } finally {
        setIsGeneratingPdf(false);
        setIsPrintingAll(false);
      }
    }, 500);
  };

  const validRows = useMemo(() => validOrderRows(headers, rows), [headers, rows]);
  const pedidoColumns = useMemo(() => orderColumns(headers), [headers]);
  const tableHeaders = useMemo(() => dashboardColumnOrder(sheetTitle, headers), [sheetTitle, headers]);
  const view = useMemo(
    () =>
      dashboardViewSchema.parse({
        sheetTitle,
        search,
        filters,
        dateFromEntrada,
        dateToEntrada,
        dateFromSaida,
        dateToSaida,
        sortKey,
        sortDir,
        showOnlyEnvio,
        page,
      }),
    [
      sheetTitle,
      search,
      filters,
      dateFromEntrada,
      dateToEntrada,
      dateFromSaida,
      dateToSaida,
      sortKey,
      sortDir,
      showOnlyEnvio,
      page,
    ],
  );
  const filtered = useMemo(() => filterDashboardRows(headers, rows, view), [headers, rows, view]);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("golfield_pending_view");
      if (!raw) return;
      const pending = dashboardViewSchema.parse(JSON.parse(raw));
      if (pending.sheetTitle !== sheetTitle) return;
      setSearch(pending.search);
      setFilters(pending.filters);
      setDateFromEntrada(pending.dateFromEntrada);
      setDateToEntrada(pending.dateToEntrada);
      setDateFromSaida(pending.dateFromSaida);
      setDateToSaida(pending.dateToSaida);
      setSortKey(pending.sortKey);
      setSortDir(pending.sortDir);
      setShowOnlyEnvio(pending.showOnlyEnvio);
      setPage(pending.page);
      sessionStorage.removeItem("golfield_pending_view");
    } catch {
      sessionStorage.removeItem("golfield_pending_view");
    }
  }, [sheetTitle]);
  useEffect(() => {
    sessionStorage.setItem("golfield_dashboard_view", JSON.stringify(view));
  }, [view]);

  // KPIs
  const totalRecords = filtered.length;
  const previousCount = validRows.length;
  const sumCol = cols.numericCols[0];
  const sumValue = sumCol ? filtered.reduce((acc, r) => acc + toNumber(r[sumCol]), 0) : null;
  const uniqueClients = cols.categoricalCols[0]
    ? new Set(filtered.map((r) => (r[cols.categoricalCols[0]] ?? "").trim()).filter(Boolean)).size
    : null;

  const statusCol =
    headers.find((h) => /status|ok|liberad|conferenc/i.test(h)) ?? cols.categoricalCols[0];
  const deliveredCol =
    headers.find((h) => h.toUpperCase().trim() === "ENTREGUE") ??
    headers.find((h) => h.toUpperCase().trim() === "OK");

  const countLiberados = filtered.filter((r) => {
    const val = (r[statusCol] ?? "").toUpperCase().trim();
    return val === "TRUE" || val === "VERDADEIRO" || val === "OK" || val === "SIM";
  }).length;

  const countOk = deliveredCol
    ? filtered.filter((r) =>
        ["OK", "SIM", "TRUE", "VERDADEIRO"].includes(
          (r[deliveredCol] ?? "").toUpperCase().trim(),
        ),
      ).length
    : 0;

  const countNaoLiberados = filtered.length - countLiberados;
  const completion = filtered.length ? Math.round((countLiberados / filtered.length) * 100) : 0;

  // Chart data
  const barCol = cols.categoricalCols[0];
  const pieCol = cols.categoricalCols[1] ?? cols.categoricalCols[0];
  const barData = barCol ? countBy(filtered, barCol, 8) : [];
  const pieData = pieCol ? countBy(filtered, pieCol, 6) : [];

  const dateFieldForChart =
    headers.find((h) => h.toUpperCase().trim() === "ENVIO DO P") ?? cols.dateCols[0];
  const lineData = dateFieldForChart ? timeSeries(filtered, dateFieldForChart, sumCol) : [];

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  useEffect(() => setSelectedRows(new Set()), [sheetTitle]);
  const pageRowIds = pageRows.map((r) => r.__rowIndex ?? "").filter(Boolean);
  const allPageSelected = pageRowIds.length > 0 && pageRowIds.every((id) => selectedRows.has(id));
  const toggleRow = (id: string) =>
    setSelectedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const togglePage = () =>
    setSelectedRows((prev) => {
      const next = new Set(prev);
      pageRowIds.forEach((id) => (allPageSelected ? next.delete(id) : next.add(id)));
      return next;
    });

  const toggleSort = (h: string) => {
    if (sortKey === h) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(h);
      setSortDir("asc");
    }
  };

  const activeFilterCount =
    Object.values(filters).filter((v) => v && v !== "__all__").length +
    (search.trim() ? 1 : 0) +
    (dateFromEntrada || dateToEntrada ? 1 : 0) +
    (dateFromSaida || dateToSaida ? 1 : 0) +
    (showOnlyEnvio ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setFilters({});
    setDateFromEntrada("");
    setDateToEntrada("");
    setDateFromSaida("");
    setDateToSaida("");
    setPage(1);
    setShowOnlyEnvio(false);
  };

  const renderTableHead = () => (
    <thead className="bg-muted/40">
      <tr>
        <th className="px-3 py-3 w-8 no-print">
          <input
            type="checkbox"
            aria-label="Selecionar todos desta página"
            checked={allPageSelected}
            onChange={togglePage}
            className="h-4 w-4 accent-primary cursor-pointer"
          />
        </th>
        <th className="text-left font-semibold text-xs uppercase tracking-wider text-muted-foreground px-4 py-3 whitespace-nowrap no-print">
          Ações
        </th>
        {tableHeaders.map((h) => (
          <th
            key={h}
            className="text-left font-semibold text-xs uppercase tracking-wider text-muted-foreground px-4 py-3 whitespace-nowrap select-none cursor-pointer hover:text-foreground"
            onClick={() => toggleSort(h)}
          >
            <span className="inline-flex items-center gap-1">
              {pedidoColumns.includes(h) ? "Pedido" : h}
              <ChevronsUpDown
                className={cn("h-3 w-3", sortKey === h ? "opacity-100" : "opacity-30")}
              />
            </span>
          </th>
        ))}
        <th className="text-left font-semibold text-xs uppercase tracking-wider text-muted-foreground px-4 py-3 whitespace-nowrap no-print">
          Ações
        </th>
      </tr>
    </thead>
  );

  return (
    <div ref={reportRef} className={cn("space-y-7", isGeneratingPdf && "pdf-mode")}>
      <div className="flex flex-wrap items-end justify-between gap-3 no-print">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-muted-foreground">VISÃO OPERACIONAL</p>
          <h1 className="text-3xl font-extrabold">Pedidos · {sheetTitle.trim()}</h1>
        </div>
        <span className="text-xs text-muted-foreground flex items-center gap-2"><span className="size-2 rounded-full bg-success" /> Google Sheets</span>
      </div>
      {/* KPI strip */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total de Pedidos"
          value={totalRecords.toLocaleString("pt-BR")}
          icon={<Database className="h-4 w-4" />}
          accent="text-primary bg-primary/10"
        />
        <KpiCard
          label="Liberado"
          value={countLiberados.toLocaleString("pt-BR")}
          delta={`${completion}% de aproveitamento`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          accent="text-success bg-success/10"
          progress={completion}
        />
        <KpiCard
          label="Não Liberado"
          value={countNaoLiberados.toLocaleString("pt-BR")}
          icon={<X className="h-4 w-4" />}
          accent="text-destructive bg-destructive/10"
        />
        <KpiCard
          label="Entregue"
          value={countOk.toLocaleString("pt-BR")}
          icon={<Box className="h-4 w-4" />}
          accent="text-info bg-info/10"
        />
      </div>

      {/* Filters + Table */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Filter className="size-4 shrink-0 text-primary" />
              <h2 className="text-sm font-bold">Filtros e pedidos</h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Escolha o que quer ver. A tabela abaixo muda na hora, sem precisar confirmar.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {activeFilterCount === 0
                ? "Nenhum filtro ligado"
                : activeFilterCount === 1
                  ? "1 filtro ligado"
                  : `${activeFilterCount} filtros ligados`}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={resetFilters}
              disabled={activeFilterCount === 0}
              className="h-8 rounded-lg px-3"
            >
              <X className="mr-1 h-3.5 w-3.5" /> Limpar filtros
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="orders-search" className={filterLabelClass}>
            Buscar em todas as colunas
          </label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="orders-search"
              placeholder="Digite o número do pedido, o cliente ou a nota fiscal…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className={cn(
                "h-10 rounded-lg px-9",
                search.trim() ? activeFilterClass : "border-muted-foreground/20",
              )}
            />
            {search && (
              <button
                type="button"
                aria-label="Apagar busca"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {FILTER_COLUMNS.map(({ column: colName, label }) => {
            const actualHeader = headers.find(
              (h) => h.toLowerCase().trim() === colName.toLowerCase().trim(),
            );
            if (!actualHeader) return null;

            const options = Array.from(
              new Set(validRows.map((r) => (r[actualHeader] ?? "").trim()).filter(Boolean)),
            )
              .sort()
              .slice(0, 100);
            const value = filters[actualHeader] ?? "__all__";

            return (
              <div key={colName} className="flex min-w-0 flex-col gap-1.5">
                <span className={filterLabelClass}>{label}</span>
                <Select
                  value={value}
                  onValueChange={(v) => {
                    setFilters((f) => ({ ...f, [actualHeader]: v }));
                    setPage(1);
                  }}
                >
                  <SelectTrigger
                    aria-label={label}
                    className={cn(
                      "h-10 rounded-lg",
                      value !== "__all__" ? activeFilterClass : "border-muted-foreground/20",
                    )}
                  >
                    <SelectValue placeholder="Todos" />
                  </SelectTrigger>
                  <SelectContent className="max-h-[300px]">
                    <SelectItem value="__all__">Todos</SelectItem>
                    {colName.toUpperCase() === "NF" ? (
                      <>
                        <SelectItem value="__has_nf__">Com nota fiscal</SelectItem>
                        <SelectItem value="__no_nf__">Sem nota fiscal</SelectItem>
                      </>
                    ) : (
                      options.map((o) => (
                        <SelectItem key={o} value={o}>
                          {displayBooleanValue(o)}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            );
          })}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <DateRangeFilter
            label="Data de entrada"
            from={dateFromEntrada}
            to={dateToEntrada}
            onFrom={(v) => {
              setDateFromEntrada(v);
              setPage(1);
            }}
            onTo={(v) => {
              setDateToEntrada(v);
              setPage(1);
            }}
          />
          <DateRangeFilter
            label="Data de saída"
            from={dateFromSaida}
            to={dateToSaida}
            onFrom={(v) => {
              setDateFromSaida(v);
              setPage(1);
            }}
            onTo={(v) => {
              setDateToSaida(v);
              setPage(1);
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pt-3 border-t border-muted/30">
          <p className="text-sm font-medium" aria-live="polite">
            {activeFilterCount > 0
              ? `Mostrando ${filtered.length.toLocaleString("pt-BR")} de ${validRows.length.toLocaleString("pt-BR")} pedidos`
              : `${filtered.length.toLocaleString("pt-BR")} pedidos neste mês`}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <AddRecordButton
              sheetTitle={sheetTitle}
              headers={headers}
              sourceHeaders={sourceHeaders}
              suggestions={suggestions}
              rows={rows}
              onAdded={refetch}
            />

            <div className="relative">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowPrintOptions(!showPrintOptions)}
                className="h-8 px-4 rounded-lg border-muted-foreground/20 hover:bg-muted bg-primary/5 text-primary hover:text-primary hover:bg-primary/10"
              >
                <Printer className="h-3.5 w-3.5 mr-1" /> Imprimir
              </Button>

              <AnimatePresence>
                {showPrintOptions && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute right-0 mt-2 w-48 glass rounded-lg border border-border shadow-panel z-50 p-2 space-y-1"
                  >
                    <Button variant="ghost"
                      onClick={() => {
                        setShowPrintOptions(false);
                        printOrders(sheetTitle, headers, pageRows, "Página atual");
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-primary/10 transition-colors flex items-center justify-between"
                    >
                      <span>Página Atual</span>
                      <span className="text-[10px] opacity-50">Apenas esta pág.</span>
                    </Button>
                    <Button variant="ghost"
                      onClick={() => {
                        setShowPrintOptions(false);
                        printOrders(sheetTitle, headers, filtered, "Todos");
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg text-sm hover:bg-primary/10 transition-colors flex items-center justify-between"
                    >
                      <span>Tudo</span>
                      <span className="text-[10px] opacity-50">Todas as pág.</span>
                    </Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Button
              size="sm"
              variant="outline"
              className="h-8 px-4 rounded-lg border-muted-foreground/20 hover:bg-muted bg-success/5 text-success hover:text-success hover:bg-success/10"
              onClick={() => {
                const spreadsheetId = "1LoDg7FS0Aadc9WX-lPYHF8QNS3dfPWelAVPBccH-q4c";
                window.open(
                  `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=0`,
                  "_blank",
                );
              }}
            >
              <ExternalLink className="h-3.5 w-3.5 mr-1" /> Editar Planilha
            </Button>

            <Button
              size="sm"
              variant="ghost"
              onClick={() => refetch()}
              title="Buscar de novo os pedidos na planilha"
              className="h-8 rounded-lg px-3 text-xs text-muted-foreground"
            >
              <RefreshCw className={cn("mr-1 h-3.5 w-3.5", isFetching && "animate-spin")} />
              Atualizar
              <span className="ml-1 opacity-70">
                (última às{" "}
                {new Date(lastUpdated).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                )
              </span>
            </Button>
          </div>
        </div>

        {selectedRows.size > 0 && (
          <BulkEditBar
            sheetTitle={sheetTitle}
            headers={headers}
            sourceHeaders={sourceHeaders}
            suggestions={suggestions}
            rows={rows.filter((r) => selectedRows.has(r.__rowIndex ?? ""))}
            onClear={() => setSelectedRows(new Set())}
            onSaved={refetch}
          />
        )}
        <div ref={floatingHeadRef} className="orders-table-floating-head no-print" role="region" aria-label="Cabeçalho fixo dos pedidos" style={{ display: "none" }}>
          <table className="dashboard-table text-sm" style={{ tableLayout: "fixed" }}>
            {renderTableHead()}
          </table>
        </div>
        <div className="rounded-lg border bg-card overflow-hidden">
          <div className="orders-table-top-scroll-slot">
            <div
              ref={topScrollRef}
              className="orders-table-top-scroll overflow-x-auto overflow-y-hidden scrollbar-thin no-print"
              role="region"
              aria-label="Rolagem horizontal superior da tabela"
              tabIndex={0}
              style={isPrintingAll || isGeneratingPdf ? { display: "none" } : undefined}
              onScroll={(event) => {
                if (tableScrollRef.current)
                  tableScrollRef.current.scrollLeft = event.currentTarget.scrollLeft;
              }}
            >
              <div
                ref={topScrollContentRef}
                className="h-px"
                style={{ height: 1 }}
                aria-hidden="true"
              />
            </div>
          </div>
          <div
            ref={tableScrollRef}
            className="orders-table-scroll overflow-auto scrollbar-thin"
            style={
              isPrintingAll || isGeneratingPdf
                ? { maxHeight: "none", overflow: "visible" }
                : undefined
            }
            onScroll={(event) => {
              if (topScrollRef.current)
                topScrollRef.current.scrollLeft = event.currentTarget.scrollLeft;
            }}
          >
            <table className="dashboard-table w-full text-sm">
              {renderTableHead()}
              <tbody>
                <AnimatePresence initial={false}>
                  {(isPrintingAll || isGeneratingPdf || window.matchMedia("print").matches
                    ? isPrintingAll || isGeneratingPdf
                      ? filtered
                      : pageRows
                    : pageRows
                  ).map((row, idx) => (
                    <motion.tr
                      key={`${safePage}-${idx}`}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15, delay: idx * 0.01 }}
                      className="border-t hover:bg-muted/30 transition-colors"
                    >
                      <td className="px-3 py-2.5 no-print">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar pedido ${row[pedidoColumns[0] ?? ""] ?? ""}`}
                          checked={selectedRows.has(row.__rowIndex ?? "")}
                          onChange={() => toggleRow(row.__rowIndex ?? "")}
                          className="h-4 w-4 accent-primary cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-left whitespace-nowrap no-print">
                        <div className="flex items-center gap-1">
                          <ViewRecordButton headers={headers} row={row} />
                          <EditRecordButton
                            sheetTitle={sheetTitle}
                            headers={headers}
                            sourceHeaders={sourceHeaders}
                            suggestions={suggestions}
                            rows={rows}
                            row={row}
                            onSaved={refetch}
                          />
                        </div>
                      </td>
                      {tableHeaders.map((h) => {
                        const v = row[h] ?? "";
                        return (
                          <td
                            key={h}
                            className="px-4 py-2.5 whitespace-nowrap max-w-[260px] truncate"
                          >
                            <CellRender value={v} header={h} />
                          </td>
                        );
                      })}
                      <td className="px-4 py-2.5 text-left whitespace-nowrap no-print">
                        <div className="flex items-center gap-1">
                          <ViewRecordButton headers={headers} row={row} />
                          <EditRecordButton
                            sheetTitle={sheetTitle}
                            headers={headers}
                            sourceHeaders={sourceHeaders}
                            suggestions={suggestions}
                            rows={rows}
                            row={row}
                            onSaved={refetch}
                          />
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
                {pageRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={tableHeaders.length + 3}
                      className="px-4 py-12 text-center text-muted-foreground text-sm"
                    >
                      Nenhum registro encontrado para os filtros aplicados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-2 px-4 py-3 border-t bg-muted/20 text-xs no-print">
            <div className="text-muted-foreground">
              Página {safePage} de {totalPages}
            </div>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-7"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-7"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function CellRender({ value, header }: { value: string; header: string }) {
  const v = displayBooleanValue(value).trim();
  if (!v)
    return (
      <span
        className="missing-field inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold"
        aria-label={`${header}: não preenchido`}
        title={`${header}: não preenchido`}
      >
        Não preenchido
      </span>
    );
  if (/^(ok|true|sim|liberad|conclu|entregue)/i.test(v))
    return (
      <Badge className="bg-success/15 text-success text-success border-success/20 hover:bg-success/20">
        {v}
      </Badge>
    );
  if (/^(false|nao|não|pendente|atras)/i.test(v))
    return (
      <Badge variant="outline" className="border-warning/30 text-warning text-warning">
        {v}
      </Badge>
    );
  if (isNumericLike(v) && /valor|preco|total|receita/i.test(header))
    return (
      <span className="tabular-nums font-medium">
        R$ {toNumber(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
      </span>
    );
  return <span>{v}</span>;
}

function KpiCard({
  label,
  value,
  delta,
  icon,
  accent,
  progress,
}: {
  label: string;
  value: string;
  delta?: string;
  icon: React.ReactNode;
  accent: string;
  progress?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-lg border bg-card p-5 relative overflow-hidden"
    >
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-muted-foreground">
          {label}
        </span>
        <div
          className={cn(
            "h-9 w-9 rounded-lg flex items-center justify-center",
            accent,
          )}
        >
          {icon}
        </div>
      </div>
      <div className="text-3xl font-extrabold tabular-nums">{value}</div>
      {delta && (
        <div className="mt-1.5 text-xs text-muted-foreground flex items-center gap-1">
          <ArrowUpRight className="h-3 w-3" />
          {delta}
        </div>
      )}
      {progress !== undefined && (
        <div className="mt-3 h-1.5 rounded-full bg-muted overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="h-full rounded-full bg-success"
          />
        </div>
      )}
    </motion.div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={cn("glass rounded-lg p-5 shadow-panel", className)}
    >
      <div className="mb-4">
        <div className="text-sm font-semibold">{title}</div>
        {subtitle && <div className="text-xs text-muted-foreground truncate">{subtitle}</div>}
      </div>
      {children}
    </motion.div>
  );
}

function EmptyChart() {
  return (
    <div className="h-[260px] flex items-center justify-center text-xs text-muted-foreground">
      Dados insuficientes
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 rounded-lg bg-muted/40" />
        ))}
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="h-72 rounded-lg bg-muted/40 lg:col-span-2" />
        <div className="h-72 rounded-lg bg-muted/40" />
        <div className="h-64 rounded-lg bg-muted/40 lg:col-span-3" />
      </div>
      <div className="h-96 rounded-lg bg-muted/40" />
    </div>
  );
}

/** Explains, before saving, why a record without an order number will not be listed. */
function HiddenOrderNotice({
  headers,
  values,
}: {
  headers: string[];
  values: Record<string, string>;
}) {
  if (!orderHiddenWithoutNumber(headers, values)) return null;
  const column = orderColumns(headers)[0];
  return (
    <div
      role="status"
      className="sm:col-span-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-foreground"
    >
      <p className="font-medium">Este registro não vai aparecer na lista</p>
      <p className="mt-0.5">
        O painel só mostra e conta pedidos com número em {column}. Coloque um número nesse campo
        para ele aparecer na tabela e na busca.
      </p>
    </div>
  );
}

/** Tells, before saving, that the typed order number or NF is already in the month. */
function DuplicateWarning({
  duplicates,
  confirming,
}: {
  duplicates: DuplicateOrder[];
  confirming: boolean;
}) {
  if (duplicates.length === 0) return null;
  return (
    <div
      role="alert"
      className="sm:col-span-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground"
    >
      <p className="font-medium">Atenção: número repetido neste mês</p>
      <ul className="mt-1 space-y-0.5">
        {duplicates.map((item) => (
          <li key={item.column}>
            {item.column} {item.value} já está na{" "}
            {item.lines.length > 1 ? "linhas" : "linha"} {item.lines.slice(0, 5).join(", ")}
            {item.lines.length > 5 ? "…" : ""}
            {item.client ? ` (${item.client})` : ""}.
          </li>
        ))}
      </ul>
      {confirming && (
        <p className="mt-1 font-medium">
          Nada foi salvo ainda. Confira o número ou clique de novo para salvar mesmo assim.
        </p>
      )}
    </div>
  );
}

function AddRecordButton({
  sheetTitle,
  headers,
  sourceHeaders,
  suggestions,
  rows,
  onAdded,
}: {
  sheetTitle: string;
  headers: string[];
  sourceHeaders: string[];
  suggestions: Record<string, string[]>;
  rows: Record<string, string>[];
  onAdded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const qc = useQueryClient();
  const duplicates = useMemo(
    () => (open ? findDuplicateOrders(headers, rows, values) : []),
    [open, headers, rows, values],
  );
  const duplicateKey = JSON.stringify(duplicates);
  // The repeated numbers the person already saw and chose to save anyway.
  const [acknowledged, setAcknowledged] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      const row = sourceHeaders.map((h) =>
        headers.includes(h) ? sheetValueFromDisplay(values[h] ?? "") : "",
      );
      return appendSheetRow({ data: { title: sheetTitle, values: row } });
    },
    onSuccess: () => {
      toast.success("Registro adicionado à planilha!");
      setValues({});
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["sheet", sheetTitle] });
      onAdded();
    },
    onError: (e: Error) => toast.error(`Erro ao adicionar: ${e.message}`),
  });

  return (
    <>
      <Button
        size="sm"
        className="h-9 px-4"
        onClick={() => setOpen(true)}
      >
        <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar registro
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Adicionar registro · {sheetTitle.trim()}</DialogTitle>
            <DialogDescription>
              Os dados serão enviados em tempo real para a planilha do Google Sheets.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (duplicates.length > 0 && acknowledged !== duplicateKey) {
                setAcknowledged(duplicateKey);
                return;
              }
              mutation.mutate();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2"
          >
            {headers.map((h) => (
              <div key={h} className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{h}</label>
                <SuggestInput
                  aria-label={h}
                  options={suggestions[h] ?? []}
                  value={values[h] ?? ""}
                  onChange={(value) => setValues((v) => ({ ...v, [h]: value }))}
                  className="h-9"
                />
              </div>
            ))}

            <HiddenOrderNotice headers={headers} values={values} />
            <DuplicateWarning
              duplicates={duplicates}
              confirming={duplicates.length > 0 && acknowledged === duplicateKey}
            />

            <DialogFooter className="sm:col-span-2 mt-4 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={mutation.isPending}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={mutation.isPending}
                className="bg-primary text-primary-foreground"
              >
                {mutation.isPending ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> Enviando…
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5 mr-1" />{" "}
                    {duplicates.length > 0 && acknowledged === duplicateKey
                      ? "Adicionar mesmo assim"
                      : "Adicionar à planilha"}
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function EditRecordButton({
  sheetTitle,
  headers,
  sourceHeaders,
  suggestions,
  rows,
  row,
  onSaved,
}: {
  sheetTitle: string;
  headers: string[];
  sourceHeaders: string[];
  suggestions: Record<string, string[]>;
  rows: Record<string, string>[];
  row: Record<string, string> & { __rowIndex?: string };
  onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const qc = useQueryClient();
  const rowIndex = Number(row.__rowIndex);
  const duplicates = useMemo(
    () => (open ? findDuplicateOrders(headers, rows, values, row.__rowIndex) : []),
    [open, headers, rows, values, row.__rowIndex],
  );
  const duplicateKey = JSON.stringify(duplicates);
  const [acknowledged, setAcknowledged] = useState("");

  const openDialog = () => {
    const init: Record<string, string> = {};
    headers.forEach((h) => (init[h] = displayBooleanValue(row[h] ?? "")));
    setValues(init);
    setOpen(true);
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const arr = sourceHeaders.map((h) =>
        headers.includes(h) ? sheetValueFromDisplay(values[h] ?? "") : (row[h] ?? ""),
      );
      return updateSheetRow({ data: { title: sheetTitle, rowIndex, values: arr } });
    },
    onSuccess: () => {
      toast.success("Registro atualizado na planilha!");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["sheet", sheetTitle] });
      onSaved();
    },
    onError: (e: Error) => toast.error(`Erro ao atualizar: ${e.message}`),
  });

  if (!rowIndex) return null;

  return (
    <>
      <Button variant="ghost"
        onClick={openDialog}
        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
        title="Editar registro"
      >
        <Pencil className="h-3 w-3" />
        Editar
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar registro · linha {rowIndex}</DialogTitle>
            <DialogDescription>
              As alterações serão salvas em tempo real na planilha do Google Sheets.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (duplicates.length > 0 && acknowledged !== duplicateKey) {
                setAcknowledged(duplicateKey);
                return;
              }
              mutation.mutate();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2"
          >
            {headers.map((h) => (
              <div key={h} className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{h}</label>
                <SuggestInput
                  aria-label={h}
                  options={suggestions[h] ?? []}
                  value={values[h] ?? ""}
                  onChange={(value) => setValues((v) => ({ ...v, [h]: value }))}
                  className="h-9"
                />
              </div>
            ))}

            <HiddenOrderNotice headers={headers} values={values} />
            <DuplicateWarning
              duplicates={duplicates}
              confirming={duplicates.length > 0 && acknowledged === duplicateKey}
            />

            <DialogFooter className="sm:col-span-2 mt-4 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={mutation.isPending}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={mutation.isPending}
                className="bg-primary text-primary-foreground"
              >
                {mutation.isPending ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" /> Salvando…
                  </>
                ) : (
                  <>
                    <Pencil className="h-3.5 w-3.5 mr-1" />{" "}
                    {duplicates.length > 0 && acknowledged === duplicateKey
                      ? "Salvar mesmo assim"
                      : "Salvar alterações"}
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ViewRecordButton({ headers, row }: { headers: string[]; row: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost"
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center h-7 w-7 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
        title="Visualizar registro"
        aria-label="Visualizar registro"
      >
        <Eye className="h-3.5 w-3.5" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Pedido {row[orderColumns(headers)[0] ?? ""] ?? ""}</DialogTitle>
            <DialogDescription>Todas as informações deste pedido.</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-2">
            {headers.map((h) => (
              <div key={h} className="border-b px-1 py-3">
                <dt className="text-xs font-medium text-muted-foreground">{h}</dt>
                <dd className="text-sm mt-0.5 break-words">
                  {displayBooleanValue(row[h] ?? "").trim() || (
                    <span className="missing-field">Não preenchido</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </>
  );
}

function BulkEditBar({
  sheetTitle,
  headers,
  sourceHeaders,
  suggestions,
  rows,
  onClear,
  onSaved,
}: {
  sheetTitle: string;
  headers: string[];
  sourceHeaders: string[];
  suggestions: Record<string, string[]>;
  rows: (Record<string, string> & { __rowIndex?: string })[];
  onClear: () => void;
  onSaved: () => void;
}) {
  const editable = headers.filter((header) => header.trim().toUpperCase() !== "PEDIDO");
  const defaultCol = editable.find((h) => /liberad/i.test(h)) ?? editable[0] ?? "";
  const [column, setColumn] = useState(defaultCol);
  const [value, setValue] = useState("");
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      for (const row of rows) {
        const rowIndex = Number(row.__rowIndex);
        if (!rowIndex) continue;
        const arr = sourceHeaders.map((h) =>
          h === column ? sheetValueFromDisplay(value) : (row[h] ?? ""),
        );
        await updateSheetRow({ data: { title: sheetTitle, rowIndex, values: arr } });
      }
    },
    onSuccess: () => {
      toast.success(`${rows.length} pedido(s) atualizado(s)!`);
      qc.invalidateQueries({ queryKey: ["sheet", sheetTitle] });
      onClear();
      onSaved();
    },
    onError: (e: Error) => toast.error(`Erro ao atualizar: ${e.message}`),
  });
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-info/40 bg-info/10 px-4 py-3 no-print">
      <span className="text-sm font-semibold text-info">
        {rows.length} selecionado(s)
      </span>
      <span className="text-sm text-muted-foreground">Definir</span>
      <select
        aria-label="Coluna"
        value={column}
        onChange={(e) => setColumn(e.target.value)}
        className="h-8 rounded-md border bg-background px-2 text-sm"
      >
        {editable.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span className="text-sm text-muted-foreground">como</span>
      <SuggestInput
        aria-label="Novo valor"
        options={suggestions[column] ?? []}
        value={value}
        onChange={setValue}
        placeholder="ex.: SIM, NÃO, OK…"
        className="h-8"
        wrapperClassName="w-full sm:w-44"
      />
      <Button
        size="sm"
        disabled={mutation.isPending || !column}
        onClick={() => mutation.mutate()}
        className="h-8 bg-primary text-primary-foreground"
      >
        {mutation.isPending ? "Aplicando…" : "Aplicar"}
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="h-8"
        onClick={() => printOrders(sheetTitle, headers, rows, "Selecionados")}
      >
        <Printer className="h-3.5 w-3.5 mr-1" /> Imprimir selecionados
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-8"
        onClick={onClear}
        disabled={mutation.isPending}
      >
        Limpar seleção
      </Button>
    </div>
  );
}

const filterLabelClass = "px-1 text-xs font-medium text-muted-foreground";
const activeFilterClass = "border-primary bg-primary/5 text-foreground";

/** Spreadsheet column each dropdown filters, with the name people read on screen. */
const FILTER_COLUMNS = [
  { column: "Liberado", label: "Liberado" },
  { column: "Impresso", label: "Impresso" },
  { column: "Envio", label: "Envio" },
  { column: "R.Separação", label: "Responsável pela separação" },
  { column: "Conferencia", label: "Conferência" },
  { column: "Entregador", label: "Entregador" },
  { column: "NF", label: "Nota fiscal" },
];

function DateRangeFilter({
  label,
  from,
  to,
  onFrom,
  onTo,
}: {
  label: string;
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  const active = Boolean(from || to);
  const inputClass = cn(
    "h-10 min-w-0 flex-1 rounded-lg",
    active ? activeFilterClass : "border-muted-foreground/20",
  );
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className={cn(filterLabelClass, "mb-1.5")}>{label}</legend>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <span className="text-xs text-muted-foreground">de</span>
        <Input
          type="date"
          aria-label={`${label}: de`}
          value={from}
          max={to || undefined}
          onChange={(e) => onFrom(e.target.value)}
          className={inputClass}
        />
        <span className="text-xs text-muted-foreground">até</span>
        <Input
          type="date"
          aria-label={`${label}: até`}
          value={to}
          min={from || undefined}
          onChange={(e) => onTo(e.target.value)}
          className={inputClass}
        />
      </div>
    </fieldset>
  );
}
