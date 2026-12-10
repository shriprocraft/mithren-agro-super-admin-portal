/**
 * The Super Admin API client.
 *
 * - Every request goes to NEXT_PUBLIC_ADMIN_API_URL (inlined at build time) with `credentials: "include"`,
 *   so the browser sends the HttpOnly admin session cookie (`mg_session_admin`). The cookie is never
 *   readable from JavaScript.
 * - The CSRF token comes from POST /admin/auth/login or GET /admin/auth/me and is held in memory only
 *   (never in storage). It is sent as X-CSRF-Token on every POST, PATCH, PUT and DELETE.
 * - A 401 with code `session_expired` from any call except sign-in notifies the session listeners, which
 *   send the user back to the sign-in page. A wrong password (`invalid_credentials`) is just an error.
 */

const RAW_BASE = process.env.NEXT_PUBLIC_ADMIN_API_URL ?? "";
/**
 * The backend origin, without a trailing slash, e.g. https://api.example.com. Empty when not configured.
 * A value that already ends in the API path (https://api.example.com/api/v1 or …/api/v1/admin) is cut back to
 * the origin, so the path is never doubled (…/api/v1/api/v1/admin, which answers 404).
 */
export const API_BASE_URL = RAW_BASE.trim().replace(/\/+$/, "").replace(/\/api\/v1(\/admin)?$/, "");
const PREFIX = "/api/v1/admin";

export const apiConfigured = API_BASE_URL.length > 0;

// A development tunnel (ngrok) shows browsers an HTML warning page unless this header is sent. It goes to ngrok
// hosts only: the production API's CORS policy doesn't allow it, so sending it there fails every preflight.
const NGROK_HOSTS = [".ngrok-free.dev", ".ngrok-free.app", ".ngrok.dev", ".ngrok.app", ".ngrok.io"];
const TUNNEL_HEADERS: Record<string, string> = (() => {
  try {
    const host = new URL(API_BASE_URL).hostname;
    const tunnel: Record<string, string> = { "ngrok-skip-browser-warning": "1" };
    return NGROK_HOSTS.some((suffix) => host.endsWith(suffix)) ? tunnel : {};
  } catch {
    return {};
  }
})();

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Record<string, string>;
  readonly details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}, details: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.details = details;
  }

  /** The message with the first field problem, e.g. "Some details need correcting. (ends_at: …)". */
  get description(): string {
    const entries = Object.entries(this.fields);
    if (!entries.length) return this.message;
    return `${this.message} ${entries.map(([field, problem]) => `${field.replace(/_/g, " ")}: ${problem}`).join("; ")}.`;
  }
}

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null) {
  csrfToken = token;
}

type ExpiredListener = () => void;
const expiredListeners = new Set<ExpiredListener>();

/** Called whenever the server says the admin session has ended. */
export function onSessionExpired(listener: ExpiredListener): () => void {
  expiredListeners.add(listener);
  return () => expiredListeners.delete(listener);
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type Query = Record<string, string | number | boolean | null | undefined>;

function url(path: string, query?: Query): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return `${API_BASE_URL}${PREFIX}${path}${qs ? `?${qs}` : ""}`;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Query;
  body?: unknown;
  /** Don't treat a 401 as an expired session (sign-in and the initial session check). */
  quiet401?: boolean;
  signal?: AbortSignal;
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  if (!apiConfigured) throw new ApiError(0, "not_configured", "The admin API address isn't configured (NEXT_PUBLIC_ADMIN_API_URL).");
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json", ...TUNNEL_HEADERS };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (WRITE_METHODS.has(method) && csrfToken) headers["X-CSRF-Token"] = csrfToken;
  let response: Response;
  try {
    response = await fetch(url(path, options.query), {
      method,
      headers,
      credentials: "include",
      cache: "no-store",
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "network_error", "The admin API couldn't be reached. Check your connection and try again.");
  }
  if (!response.ok) throw await toError(response, options);
  return response;
}

async function toError(response: Response, options: RequestOptions): Promise<ApiError> {
  let code = "http_error";
  let message = `The request failed (${response.status}).`;
  let fields: Record<string, string> = {};
  let details: Record<string, unknown> = {};
  try {
    const payload = (await response.json()) as { error?: { code?: string; message?: string; fields?: Record<string, string> } & Record<string, unknown> };
    if (payload.error) {
      code = payload.error.code ?? code;
      message = payload.error.message ?? message;
      fields = payload.error.fields ?? {};
      details = payload.error;
    }
  } catch {
    // Not JSON (a proxy error page, for example): keep the generic message.
  }
  if (response.status === 401 && code === "session_expired" && !options.quiet401) {
    setCsrfToken(null);
    expiredListeners.forEach((listener) => listener());
  }
  if (response.status === 429) message = message || "Too many requests. Wait a moment and try again.";
  return new ApiError(response.status, code, message, fields, details);
}

/** A JSON request. Returns undefined for 204 No Content. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

/** Every page of a list endpoint (the API caps `limit` at 100), up to `max` records. */
export async function getAll<T>(path: string, query: Query = {}, max = 2000, signal?: AbortSignal): Promise<{ items: T[]; total: number }> {
  const items: T[] = [];
  let total = 0;
  for (let offset = 0; offset < max; offset += 100) {
    const page = await request<{ items: T[]; total: number }>(path, { query: { ...query, limit: 100, offset }, signal });
    items.push(...page.items);
    total = page.total;
    if (items.length >= total || page.items.length === 0) break;
  }
  return { items, total };
}

/** Downloads a CSV export from the API (the server records the export in the audit log). */
export async function downloadFromApi(path: string, query: Query, filename: string): Promise<void> {
  const response = await send(path, { query });
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.description;
  return "Something went wrong. Nothing was changed.";
}

/** An image path from the API: absolute URLs are kept, "/uploads/…" paths are served by the API host. */
export function mediaUrl(src: string | null | undefined): string | null {
  if (!src) return null;
  if (/^https?:\/\//.test(src)) return src;
  return src.startsWith("/") ? `${API_BASE_URL}${src}` : src;
}
