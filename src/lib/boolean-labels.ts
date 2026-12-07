// Shared labels for boolean-ish spreadsheet values: the sheet stores TRUE/FALSE,
// the interface always shows SIM/NÃO.

const TRUE_FORMS = new Set(["TRUE", "VERDADEIRO", "SIM", "YES"]);
const FALSE_FORMS = new Set(["FALSE", "FALSO", "NÃO", "NAO", "NO"]);

/** Sheet value -> what the person sees (TRUE -> SIM, FALSE -> NÃO). */
export function displayBooleanValue(value: string): string {
  const token = value.trim().toUpperCase();
  if (TRUE_FORMS.has(token)) return "SIM";
  if (FALSE_FORMS.has(token)) return "NÃO";
  return value;
}

/** What the person typed or saw -> what the sheet keeps (SIM -> TRUE, NÃO -> FALSE). */
export function sheetValueFromDisplay(value: string): string {
  const token = value.trim().toUpperCase();
  if (token === "SIM") return "TRUE";
  if (token === "NÃO" || token === "NAO") return "FALSE";
  return value;
}
