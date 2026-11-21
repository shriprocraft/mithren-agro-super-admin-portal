"use client";

import { attempt, type Outcome } from "@/lib/api/hooks";
import { useConfirm } from "./confirm-dialog";
import { useToast } from "./toast";

/**
 * Everything a marketplace management page needs: API writes with toast feedback and a confirm dialog.
 * (The investment module keeps its own demo store; see src/components/investments.)
 */
export function useAdmin() {
  const toast = useToast();
  const { confirm, dialog } = useConfirm(toast.success);

  /** Runs an API write immediately (no confirmation), shows the outcome, and calls `after` on success. */
  async function act<T>(call: () => Promise<T>, message: string | ((result: T) => string), after?: (result: T) => void): Promise<Outcome> {
    const outcome = await attempt(call, message, after);
    if (outcome.ok) toast.success(outcome.message);
    else toast.error(outcome.error);
    return outcome;
  }

  return { act, attempt, toast, confirm, confirmDialog: dialog };
}
