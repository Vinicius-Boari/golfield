// The AI may only answer through the user's own ChatGPT plan authorization.
// Never fall back to Lovable credits or a separately billed OpenAI API key.
export const CHATGPT_PLAN_SCOPE = "chatgpt.tokens.use.direct";

export const PAUSED_MESSAGE =
  "Respostas pausadas: conecte sua conta ChatGPT em Configurações para usar as cotas da sua assinatura. Nenhum crédito Lovable ou API paga é usado.";

export type ChatgptPlanGrant = { hasTokens: boolean; scopes: readonly string[] } | null;

export function requireChatInferenceBilling(grant: ChatgptPlanGrant) {
  if (!grant || !grant.hasTokens || !grant.scopes.includes(CHATGPT_PLAN_SCOPE))
    throw new Error(PAUSED_MESSAGE);
}
