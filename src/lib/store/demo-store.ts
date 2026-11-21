"use client";

import { useCallback, useSyncExternalStore } from "react";
import { createInitialDb, migrateDb } from "@/lib/mock/initial-db";
import type { ActionContext, ActionResult, MockAction } from "@/lib/mock/actions";
import type { DemoDb, StaffRole } from "@/lib/types";
import { useSession } from "@/lib/auth/session";
import { createPersistentStore } from "./persistent-store";

export const DB_STORAGE_KEY = "mithren-admin-demo-db";

// Older stored copies are upgraded (marketplace changes kept); unrecognised data reloads the fixtures.
export const demoDbStore = createPersistentStore<DemoDb>(DB_STORAGE_KEY, createInitialDb, migrateDb);

/**
 * Downgrade-only role preview for the investment module ("view as Admin"). It lowers the permissions
 * that both the UI and the mock actions apply; it can never raise them.
 */
export const ROLE_PREVIEW_KEY = "mithren-admin-role-preview";
export const rolePreviewStore = createPersistentStore<StaffRole | null>(ROLE_PREVIEW_KEY, () => null, (raw) => (raw === "admin" ? "admin" : null));
export function useRolePreview(): StaffRole | null {
  return useSyncExternalStore(rolePreviewStore.subscribe, rolePreviewStore.get, () => null);
}

const serverSnapshot = () => null;

/** The demo database, or null during server rendering / before hydration. */
export function useDemoDb(): DemoDb | null {
  return useSyncExternalStore(demoDbStore.subscribe, demoDbStore.get, serverSnapshot);
}

/** Like useDemoDb, for components that only render inside the signed-in shell (which waits for the db). */
export function useDb(): DemoDb {
  const db = useDemoDb();
  if (!db) throw new Error("useDb() used before the demo database was ready");
  return db;
}

function newId(prefix: string) {
  const random = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return prefix ? `${prefix}-${random}` : random;
}

/** Runs a mock action as the given actor against the stored demo db and persists a successful result. */
export function runAs<P>(actor: ActionContext["actor"], action: MockAction<P>, payload: P, roleCap?: StaffRole | null): ActionResult {
  const ctx: ActionContext = { actor, now: new Date().toISOString(), newId, roleCap: roleCap ?? undefined };
  let result: ActionResult;
  try {
    result = action(demoDbStore.get(), payload, ctx);
  } catch (error) {
    console.error("Mock action failed", error);
    return { ok: false, error: "The action could not be completed. Nothing was changed." };
  }
  if (result.ok) demoDbStore.set(result.db);
  return result;
}

/**
 * The demo staff record that acts for the signed-in administrator inside the investment demo (Phase 4 has no
 * API yet). A server-verified Super Admin acts as the demo's active Super Admin, so the demo's permission
 * checks work; the real name is still shown in the demo's audit entries. Anyone else gets no demo permissions.
 */
export function demoStaffIdFor(db: DemoDb | null, session: ReturnType<typeof useSession>): string {
  if (session.status !== "signed_in" || !db) return "";
  if (session.session.role !== "super_admin") return session.session.staffId;
  return db.staff.find((s) => s.role === "super_admin" && s.status === "active")?.id ?? session.session.staffId;
}

/** Runs a mock (investment demo) action as the signed-in admin and persists the result. */
export function useRunAction() {
  const session = useSession();
  const preview = useRolePreview();
  const db = useDemoDb();
  return useCallback(
    <P,>(action: MockAction<P>, payload: P): ActionResult => {
      if (session.status !== "signed_in") return { ok: false, error: "Your session has ended. Sign in again." };
      return runAs({ id: demoStaffIdFor(db, session), name: session.session.name }, action, payload, preview);
    },
    [session, preview, db],
  );
}

export function resetDemoData() {
  demoDbStore.reset();
}
