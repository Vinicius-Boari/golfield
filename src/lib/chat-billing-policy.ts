// No approved ChatGPT-plan OAuth client is configured for this deployment.
// Do not fall back to workspace credits or separately billed OpenAI API calls.
export function requireChatInferenceBilling() {
  throw new Error(
    "Respostas pausadas para não consumir créditos do Lovable nem cobrar uma API separada. O uso das cotas do ChatGPT aguarda habilitação oficial da OpenAI para este site.",
  );
}