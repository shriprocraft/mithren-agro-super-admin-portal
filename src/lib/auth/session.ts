"use client";

// Server-verified admin sign-in (Super Admin API, /api/v1/admin/auth). The session itself is an HttpOnly
// cookie the browser keeps and JavaScript can't read; this module only remembers who is signed in and the
// CSRF token for the current page, both in memory. A reload asks the server again (GET /auth/me).
import { useSyncExternalStore } from "react";
import { authApi } from "@/lib/api/admin";
import { ApiError, onSessionExpired, setCsrfToken } from "@/lib/api/client";
import type { AdminUser } from "@/lib/api/types";

export interface AdminSessionInfo {
  staffId: string;
  name: string;
  email: string;
  role: string;
}

export type SessionState =
  | { status: "loading" }
  | { status: "signed_out"; reason?: "expired" | "signed_out" | "unreachable"; message?: string }
  | { status: "signed_in"; session: AdminSessionInfo };

const LOADING: SessionState = { status: "loading" };
let state: SessionState = LOADING;
let checking: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: SessionState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function fromUser(user: AdminUser): AdminSessionInfo {
  return { staffId: user.id, name: user.name, email: user.email, role: user.role };
}

/** Asks the server once per page load whether the admin cookie is still a valid session. */
function ensureChecked() {
  if (checking || typeof window === "undefined") return;
  checking = authApi.me().then(
    (session) => {
      setCsrfToken(session.csrf_token);
      set({ status: "signed_in", session: fromUser(session.admin) });
    },
    (error: unknown) => {
      // A sign-in that finished first wins over this (older) check.
      if (state.status !== "loading") return;
      setCsrfToken(null);
      if (error instanceof ApiError && error.status === 401) set({ status: "signed_out" });
      else set({ status: "signed_out", reason: "unreachable", message: error instanceof ApiError ? error.message : undefined });
    },
  );
}

if (typeof window !== "undefined") {
  onSessionExpired(() => {
    if (state.status === "signed_in") set({ status: "signed_out", reason: "expired" });
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  ensureChecked();
  return () => listeners.delete(listener);
}

export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, () => state, () => LOADING);
}

export function currentSession(): SessionState {
  return state;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface LoginErrors {
  email?: string;
  password?: string;
}

export function validateLogin(email: string, password: string): LoginErrors {
  const errors: LoginErrors = {};
  if (!email.trim()) errors.email = "Enter your email address.";
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = "Enter a valid email address, like name@example.com.";
  if (!password) errors.password = "Enter your password.";
  return errors;
}

/** Signs in with the server. Throws ApiError (invalid_credentials, account_locked, rate limits…) on failure. */
export async function signIn(email: string, password: string): Promise<AdminSessionInfo> {
  const session = await authApi.login(email.trim(), password);
  setCsrfToken(session.csrf_token);
  checking = checking ?? Promise.resolve();
  const info = fromUser(session.admin);
  set({ status: "signed_in", session: info });
  return info;
}

let signedOutByUser = false;

/** Ends the server session (the cookie is cleared by the response) and forgets it here. */
export async function signOut(): Promise<void> {
  signedOutByUser = true;
  try {
    await authApi.logout();
  } catch {
    // The local state is cleared anyway; an unreachable server keeps no usable session for this page.
  }
  setCsrfToken(null);
  set({ status: "signed_out", reason: "signed_out" });
}

/**
 * True once after an explicit logout, so the route guard sends the user to a clean login page
 * instead of treating the current page as a destination to return to.
 */
export function consumeExplicitSignOut(): boolean {
  const value = signedOutByUser;
  signedOutByUser = false;
  return value;
}

/** Only same-app admin paths are accepted as a post-login destination (prevents open redirects). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/admin") || next.startsWith("//") || next.startsWith("/admin/login")) return "/admin";
  return next;
}
