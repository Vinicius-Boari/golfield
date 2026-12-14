const CURRENCY_ERROR = "A Meta bloqueou a entrega porque a moeda da conta WhatsApp Business não foi configurada. Configure a moeda na área de cobrança da Meta e depois tente enviar novamente.";

/** Explain only the cause named by Meta; 131042 alone can mean other billing problems. */
export function whatsappDeliveryError(detail: string | null) {
  if (!detail) return { message: detail, actionUrl: null };
  if (!/currency is not configured/i.test(detail)) return { message: detail, actionUrl: null };
  let actionUrl: string | null = null;
  const candidate = detail.match(/https:\/\/[^\s"<>]+/)?.[0];
  if (candidate) {
    try {
      const url = new URL(candidate);
      if (
        url.origin === "https://business.facebook.com" &&
        !url.username && !url.password &&
        url.pathname === "/billing_hub/accounts/details/" &&
        url.searchParams.get("wizard_name") === "CHANGE_COUNTRY_CURRENCY"
      ) actionUrl = url.href;
    } catch { /* An invalid provider URL never becomes a clickable action. */ }
  }
  return { message: CURRENCY_ERROR, actionUrl };
}