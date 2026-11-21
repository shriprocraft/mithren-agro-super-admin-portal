"use client";

import * as React from "react";
import { errorMessage } from "./client";

export type Outcome = { ok: true; message: string } | { ok: false; error: string };

export interface ApiState<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  /** Fetches again, keeping the current data on screen until the new data arrives. */
  reload: () => void;
}

interface Settled<T> {
  /** The request this result belongs to. */
  request: object | null;
  data: T | undefined;
  error: string | null;
}

/**
 * Loads data from the API when the component mounts and whenever `deps` change. A newer load always wins over
 * an older one that finishes later, and nothing is set after unmount. `loading` is true until the current
 * request has answered; earlier data stays available meanwhile.
 */
export function useApi<T>(load: () => Promise<T>, deps: React.DependencyList): ApiState<T> {
  const [tick, setTick] = React.useState(0);
  // A new object whenever the inputs change: it names the current request. (Updating state while rendering
  // is React's documented way to adjust state when inputs change.)
  const inputs = [...deps, tick];
  const [request, setRequest] = React.useState<{ inputs: unknown[] }>(() => ({ inputs }));
  if (inputs.length !== request.inputs.length || inputs.some((value, i) => !Object.is(value, request.inputs[i]))) {
    setRequest({ inputs });
  }
  const [settled, setSettled] = React.useState<Settled<T>>({ request: null, data: undefined, error: null });
  const loadRef = React.useRef(load);
  React.useEffect(() => {
    loadRef.current = load;
  });

  React.useEffect(() => {
    let current = true;
    loadRef.current().then(
      (data) => current && setSettled({ request, data, error: null }),
      (error: unknown) => current && setSettled((s) => ({ request, data: s.data, error: errorMessage(error) })),
    );
    return () => {
      current = false;
    };
  }, [request]);

  const reload = React.useCallback(() => setTick((t) => t + 1), []);
  return { data: settled.data, error: settled.error, loading: settled.request !== request, reload };
}

/** Runs an API write and turns the result into an Outcome for toasts and the confirm dialog. Never throws. */
export async function attempt<T>(call: () => Promise<T>, message: string | ((result: T) => string), after?: (result: T) => void): Promise<Outcome> {
  try {
    const result = await call();
    after?.(result);
    return { ok: true, message: typeof message === "function" ? message(result) : message };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
