import { AsyncLocalStorage } from "node:async_hooks";
type WaitUntil = (promise: Promise<unknown>) => void;
type BackgroundRequest = Request & { waitUntil?: WaitUntil };
// Holds the Worker's ctx.waitUntil for the current request so background work survives the response.
export const waitUntilStore = new AsyncLocalStorage<WaitUntil | undefined>();
export function getWaitUntil(request?: Request): WaitUntil | undefined {
  // Nitro attaches the deployment context to the request, not our custom entry's ctx.
  const runtimeRequest = request as BackgroundRequest | undefined;
  if (typeof runtimeRequest?.waitUntil === "function") {
    return runtimeRequest.waitUntil.bind(runtimeRequest);
  }
  return waitUntilStore.getStore();
}

/** Refuse before starting work if the host cannot retain it after the HTTP response. */
export function startBackgroundWork(request: Request, work: () => Promise<unknown>): boolean {
  const waitUntil = getWaitUntil(request);
  if (!waitUntil) return false;
  waitUntil(Promise.resolve().then(work));
  return true;
}
