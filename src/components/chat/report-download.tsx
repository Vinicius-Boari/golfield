import { useState } from "react";
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  downloadChatReportExcel,
  downloadChatReportPdf,
} from "@/lib/chat-report-export";

export function ReportDownload({ messageId, iconOnly = false }: { messageId: string; iconOnly?: boolean }) {
  const [preparing, setPreparing] = useState(false);

  const report = () => document.getElementById(`chat-message-${messageId}`);

  const downloadPdf = async () => {
    const content = report();
    if (!content) {
      toast.error("Não foi possível localizar o relatório.");
      return;
    }
    setPreparing(true);
    try {
      await downloadChatReportPdf(content);
      toast.success("Download do PDF iniciado.");
    } catch (error) {
      console.error("Falha ao gerar PDF do relatório:", error);
      toast.error("Não foi possível gerar o PDF. Tente novamente.");
    } finally {
      setPreparing(false);
    }
  };

  const downloadExcel = () => {
    const content = report();
    if (!content) {
      toast.error("Não foi possível localizar o relatório.");
      return;
    }
    try {
      downloadChatReportExcel(content);
      toast.success("Download do Excel iniciado.");
    } catch {
      toast.error("Não foi possível gerar o Excel. Tente novamente.");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size={iconOnly ? "icon-sm" : "sm"}
          className={iconOnly ? "size-6 text-muted-foreground [&_svg]:size-3.5" : "gap-2 text-muted-foreground"}
          aria-label={preparing ? "Gerando PDF…" : "Baixar"}
          title={iconOnly ? "Baixar relatório" : undefined}
          disabled={preparing}
        >
          {preparing ? <Loader2 className="animate-spin" /> : <Download />}
          {!iconOnly && (preparing ? "Gerando PDF…" : "Baixar")}
          {!iconOnly && !preparing && <ChevronDown className="size-3.5" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem disabled={preparing} onSelect={() => void downloadPdf()}>
          <FileText />
          PDF
        </DropdownMenuItem>
        <DropdownMenuItem disabled={preparing} onSelect={downloadExcel}>
          <FileSpreadsheet />
          Excel
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
