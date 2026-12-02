import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  createChatThread,
  deleteChatThread,
  listChatThreads,
  renameChatThread,
} from "@/lib/chat.functions";
import { readDashboardView } from "@/lib/chat-transport";
import { threadsQuery } from "@/lib/chat-queries";
import { useAppAccount } from "@/components/account-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type Thread = Awaited<ReturnType<typeof listChatThreads>>[number];
export function ChatWorkspace({ threadId, children }: { threadId?: string; children: ReactNode }) {
  const { data: initial } = useSuspenseQuery(threadsQuery);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAppAccount();
  const [open, setOpen] = useState(false);
  const [older, setOlder] = useState<Thread[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initial.length === 50);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [editing, setEditing] = useState<Thread | null>(null);
  const [removing, setRemoving] = useState<Thread | null>(null);
  const [title, setTitle] = useState("");
  const create = useServerFn(createChatThread);
  const rename = useServerFn(renameChatThread);
  const remove = useServerFn(deleteChatThread);
  const list = useServerFn(listChatThreads);
  const creation = useMutation({
    mutationFn: () => create({ data: { sheetTitle: readDashboardView().sheetTitle } }),
    onSuccess: async (thread) => {
      await qc.invalidateQueries({ queryKey: ["chat-threads"] });
      await navigate({ to: "/chat/$threadId", params: { threadId: thread.id } });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const edit = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      return rename({ data: { threadId: editing.id, title } });
    },
    onSuccess: async () => {
      setEditing(null);
      await qc.invalidateQueries({ queryKey: ["chat-threads"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const deletion = useMutation({
    mutationFn: async () => {
      if (!removing) return;
      return remove({ data: { threadId: removing.id } });
    },
    onSuccess: async () => {
      const current = removing?.id === threadId;
      setRemoving(null);
      if (current) await navigate({ to: "/chat" });
      await qc.invalidateQueries({ queryKey: ["chat-threads"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const threads = [...initial, ...older.filter((t) => !initial.some((i) => i.id === t.id))];
  return (
    <div className="h-dvh bg-chat-surface text-chat-foreground flex overflow-hidden">
      {open && (
        <div
          className="fixed inset-0 z-40 bg-foreground/30 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={cn(
          "w-64 shrink-0 bg-chat-panel border-r flex flex-col z-50 fixed inset-y-0 left-0 transition-transform md:static md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center gap-3 px-5 h-20 shrink-0">
          <img src="/golfield-assistant.svg" alt="" className="h-9 w-9" />
          <div>
            <div className="font-semibold">GolField IA</div>
            <div className="text-xs text-muted-foreground">Conversas</div>
          </div>
          <Button
            className="ml-auto md:hidden"
            variant="ghost"
            size="icon-sm"
            aria-label="Fechar conversas"
            onClick={() => setOpen(false)}
          >
            <X />
          </Button>
        </div>
        <div className="px-4 pb-4 space-y-2">
          <Button
            className="w-full justify-start"
            onClick={() => creation.mutate()}
            disabled={creation.isPending}
          >
            {creation.isPending ? <Loader2 className="animate-spin" /> : <Plus />}Nova conversa
          </Button>
          <Button variant="ghost" className="w-full justify-start" asChild>
            <Link to="/">
              <ArrowLeft />
              Voltar ao painel
            </Link>
          </Button>
        </div>
        <nav aria-label="Histórico de conversas" className="flex-1 overflow-y-auto px-3 space-y-1">
          {threads.length === 0 && (
            <p className="p-3 text-sm text-muted-foreground">Nenhuma conversa ainda.</p>
          )}
          {threads.map((thread) => (
            <div
              key={thread.id}
              className={cn(
                "group flex items-center rounded-md",
                threadId === thread.id && "bg-accent text-accent-foreground",
              )}
            >
              <Link
                to="/chat/$threadId"
                params={{ threadId: thread.id }}
                onClick={() => setOpen(false)}
                className="min-w-0 flex-1 flex items-center gap-2 px-3 py-3 text-sm rounded-md hover:bg-accent hover:text-accent-foreground"
              >
                <MessageCircle className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{thread.title}</span>
              </Link>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0 mr-1"
                    aria-label={`Opções: ${thread.title}`}
                  >
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => {
                      setEditing(thread);
                      setTitle(thread.title);
                    }}
                  >
                    <Pencil className="size-4 mr-2" />
                    Renomear
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setRemoving(thread)}>
                    <Trash2 className="size-4 mr-2" />
                    Excluir conversa
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
          {hasMore && (
            <Button
              variant="ghost"
              className="w-full"
              disabled={loadingOlder}
              onClick={async () => {
                setLoadingOlder(true);
                try {
                  const rows = await list({ data: { page } });
                  setOlder((previous) => [...previous, ...rows]);
                  setPage((p) => p + 1);
                  setHasMore(rows.length === 50);
                } catch (e) {
                  toast.error(e instanceof Error ? e.message : "Erro ao carregar conversas.");
                } finally {
                  setLoadingOlder(false);
                }
              }}
            >
              {loadingOlder ? <Loader2 className="animate-spin" /> : null}Mais conversas
            </Button>
          )}
        </nav>
        <div className="border-t p-4 flex items-center gap-2">
          <div className="min-w-0 flex-1 text-xs text-muted-foreground truncate">
            {user?.email ?? "Minha conta"}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            title="Sair da conta"
            aria-label="Sair da conta"
            onClick={async () => {
              const { error } = await supabase.auth.signOut();
              if (error) toast.error(error.message);
              else await navigate({ to: "/auth", search: { next: "/chat", mode: "login" } });
            }}
          >
            <LogOut />
          </Button>
        </div>
      </aside>
      <div className="min-w-0 flex-1 flex flex-col">
        <div className="md:hidden flex items-center gap-2 px-4 py-2 border-b">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Abrir conversas"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </Button>
          <span className="text-sm font-semibold">GolField IA</span>
        </div>
        {children}
      </div>
      <Dialog
        open={!!editing}
        onOpenChange={(value) => {
          if (!value) setEditing(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Renomear conversa</DialogTitle>
            <DialogDescription>Nome da conversa</DialogDescription>
          </DialogHeader>
          <Input
            aria-label="Nome da conversa"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancelar
            </Button>
            <Button disabled={edit.isPending || !title.trim()} onClick={() => edit.mutate()}>
              <Check />
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!removing}
        onOpenChange={(value) => {
          if (!value) setRemoving(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir conversa?</DialogTitle>
            <DialogDescription>
              O histórico de “{removing?.title}” será excluído. Essa ação não altera a planilha.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={deletion.isPending}
              onClick={() => deletion.mutate()}
            >
              <Trash2 />
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
