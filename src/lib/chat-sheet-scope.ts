export function selectedSheetScope(
  selected: string[] | undefined,
  fallback: string,
  available: string[],
) {
  const titles = [...new Set(selected?.length ? selected : [fallback])];
  if (!titles.length || titles.some((title) => !available.includes(title)))
    throw new Error("Um dos meses selecionados não está disponível. Revise a seleção de meses.");
  return titles;
}

export function requireSelectedSheet(title: string, selected: readonly string[]) {
  if (!selected.includes(title))
    throw new Error(
      "Esta aba não está entre os meses marcados. Use somente os meses selecionados.",
    );
}

// Every turn reads the whole selection before the model can answer or propose a write.
export async function readSelectedSheets<T>(
  selected: readonly string[],
  read: (title: string) => Promise<T>,
) {
  const results: T[] = [];
  for (const title of selected) results.push(await read(title));
  return results;
}
