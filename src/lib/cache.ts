import type { ProcessParams, ProcessResult } from "./types";

/** Full-resolution outputs of this session, keyed by run id. */
export const outputCache = new Map<
  number,
  { url: string; sourceUrl: string; result: ProcessResult }
>();

let pendingParams: Partial<ProcessParams> | null = null;
const listeners = new Set<() => void>();

export function queueParams(p: Partial<ProcessParams>) {
  pendingParams = p;
  listeners.forEach((l) => l());
}

/** Subscribe to preset loads queued from another screen. */
export function subscribePending(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function takePending() {
  const p = pendingParams;
  pendingParams = null;
  return p;
}
