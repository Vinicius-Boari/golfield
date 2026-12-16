import { createContext, useContext, type ComponentProps } from "react";
import { defaultComponents } from "streamdown";
import { ReportDownload } from "@/components/chat/report-download";

export const ReportMessageContext = createContext("");

export function ReportTable(props: ComponentProps<typeof defaultComponents.table>) {
  const messageId = useContext(ReportMessageContext);
  return (
    <div className="relative my-4 [&>div]:my-0">
      <defaultComponents.table {...props} />
      {messageId && (
        <div className="absolute right-16 top-2" aria-label="Download da tabela">
          <ReportDownload messageId={messageId} iconOnly />
        </div>
      )}
    </div>
  );
}