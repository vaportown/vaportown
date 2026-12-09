// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Account deletion, ordered so that every partial failure is safe to retry.
 *
 * 1. Cancel billing first. If this fails nothing else changes, so the account
 *    is never deleted while Stripe can still charge it.
 * 2. Revoke every device token, then close every relay socket.
 * 3. Delete per-account sync data (blob objects and the tenant database).
 *    The account row still points at the tenant database until this succeeds.
 * 4. Delete the account row; sessions, passkeys, subscriptions, devices and
 *    pairing codes go with it, and the email's sign-in links are removed.
 *
 * Each step is idempotent, so a retry after any failure converges.
 */

export type AccountDeletionStep = "billing" | "devices" | "sockets" | "sync" | "account";

export const ACCOUNT_DELETION_STEPS: readonly AccountDeletionStep[] = [
  "billing",
  "devices",
  "sockets",
  "sync",
  "account",
];

export interface AccountDeletionPorts {
  /** Cancel any live subscription immediately and stop local entitlement. Throws on failure. */
  cancelBilling(): Promise<void>;
  revokeDevices(): Promise<void>;
  closeSockets(): Promise<void>;
  deleteSyncData(): Promise<void>;
  /** Returns false when the account row was already gone. */
  deleteAccountRows(): Promise<boolean>;
}

export type AccountDeletionResult =
  | { readonly ok: true; readonly accountRowDeleted: boolean }
  | { readonly ok: false; readonly failedStep: AccountDeletionStep; readonly message: string };

export async function runAccountDeletion(ports: AccountDeletionPorts): Promise<AccountDeletionResult> {
  const steps: ReadonlyArray<readonly [AccountDeletionStep, () => Promise<unknown>]> = [
    ["billing", () => ports.cancelBilling()],
    ["devices", () => ports.revokeDevices()],
    ["sockets", () => ports.closeSockets()],
    ["sync", () => ports.deleteSyncData()],
  ];
  for (const [step, run] of steps) {
    try {
      await run();
    } catch (error) {
      return { ok: false, failedStep: step, message: error instanceof Error ? error.message : "failed" };
    }
  }
  try {
    return { ok: true, accountRowDeleted: await ports.deleteAccountRows() };
  } catch (error) {
    return { ok: false, failedStep: "account", message: error instanceof Error ? error.message : "failed" };
  }
}

/**
 * What the person sees when deletion stops at `step`: what already happened,
 * what did not, and that trying again finishes it.
 */
export function accountDeletionFailureMessage(step: AccountDeletionStep): string {
  switch (step) {
    case "billing":
      return "Canceling your subscription did not finish, so deletion stopped before anything else was removed. Try again in a moment.";
    case "devices":
      return "Your subscription is canceled. Signing out your devices did not finish. Try again to finish deleting your account.";
    case "sockets":
      return "Your subscription is canceled and your devices are signed out. Try again to finish deleting your account.";
    case "sync":
      return "Your subscription is canceled and your devices are signed out. Deleting your synced data did not finish. Try again to finish deleting your account.";
    case "account":
      return "Your subscription is canceled, your devices are signed out, and your synced data is deleted. Removing your sign-in did not finish. Try again to finish deleting your account.";
  }
}
