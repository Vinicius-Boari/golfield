# Project architecture

- Keep spreadsheet gateway operations in `sheets.server.ts` and expose RPC wrappers in `sheets.functions.ts`; server-to-server callers must not invoke RPC stubs.
- Chat conversations use route-derived thread IDs and owner-scoped Cloud tables; persist complete UI message parts and send every saved turn to the model.
- AI spreadsheet access requires the server-verified dashboard session; proposed writes are stored and committed only after human confirmation with conflict checks.
- Use the AI Gateway SDK Responses stream and AI Elements for chat; keep model calls and credentials inside server handlers.
- Enforce inference billing authorization on the server before acquiring conversation locks, saving turns or invoking models; fail closed while a required provider authorization is unavailable to prevent unapproved charges.
- Expose provider connection settings in a dashboard dialog; display unavailable authorization honestly and never simulate OAuth or infer authorization from local settings, because hosted ChatGPT plan usage requires a provider-approved integration.
- Dashboard and chat reuse the same filtering logic and session-scoped view description so AI queries reflect the selected sheet and filters without trusting client-supplied records.
- Dashboard login issues an HttpOnly HMAC-signed cookie expiring at Brasilia midnight; chat uses the same server-verified shared principal and explicitly owner-scoped privileged queries because the panel has one shared account, not separate Cloud identities. Never accept localStorage flags as authorization or expose this principal's rows through anonymous policies.
