import { AsyncLocalStorage } from "node:async_hooks";
type WaitUntil = (promise: Promise<unknown>) => void;
// Holds the Worker's ctx.waitUntil for the current request so background work survives the response.
export const waitUntilStore = new AsyncLocalStorage<WaitUntil | undefined>();
export function getWaitUntil(): WaitUntil | undefined {
  return waitUntilStore.getStore();
}
