import { selectedSheetScope } from "./chat-sheet-scope";

export function reportSheetScope(selected: readonly string[], available: string[]) {
  if (!selected.length) throw new Error("Escolha pelo menos um mês para o relatório da IA.");
  return selectedSheetScope([...selected], "", available);
}