import { useQuery } from "@tanstack/react-query";
import { unreadReports } from "@/lib/reports.functions";
export function ReportNotification() {
  const { data: count } = useQuery({
    queryKey: ["unread-reports"],
    queryFn: () => unreadReports(),
    refetchInterval: 60000,
    retry: false,
  });
  return count ? (
    <span
      aria-label={`${count} relatórios não visualizados`}
      className="ml-auto min-w-5 h-5 px-1 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center"
    >
      {count}
    </span>
  ) : null;
}
