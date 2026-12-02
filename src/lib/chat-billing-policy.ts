// The AI may only answer through the user's own ChatGPT plan authorization.
// Never fall back to Lovable credits or a separately billed OpenAI API key.
export const CHATGPT_PLAN_SCOPE = "chatgpt.tokens.use.direct";

export const PAUSED_MESSAGE =
  "Respostas pausadas: a GolField IA ainda não tem uma conta conectada. Abra Configurações no painel e conclua a conexão para liberar as respostas.";

export type ChatgptPlanGrant = { hasTokens: boolean; scopes: readonly string[] } | null;

export function requireChatInferenceBilling(grant: ChatgptPlanGrant) {
  if (!grant || !grant.hasTokens || !grant.scopes.includes(CHATGPT_PLAN_SCOPE))
    throw new Error(PAUSED_MESSAGE);
}
