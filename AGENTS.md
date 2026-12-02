# Project architecture

- Keep spreadsheet gateway operations in `sheets.server.ts` and expose RPC wrappers in `sheets.functions.ts`; server-to-server callers must not invoke RPC stubs.
- Chat conversations use route-derived thread IDs and owner-scoped Cloud tables; persist complete UI message parts and send every saved turn to the model.
- AI spreadsheet access requires a signed-in account and a server-verified dashboard authorization; proposed writes are stored and committed only after human confirmation with conflict checks.
- Use the AI Gateway SDK Responses stream and AI Elements for chat; keep model calls and credentials inside server handlers.
- Dashboard and chat reuse the same filtering logic and session-scoped view description so AI queries reflect the selected sheet and filters without trusting client-supplied records.