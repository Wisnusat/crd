/**
 * Password management for accounts created by BBC (T12). Runs through Better
 * Auth's own adapter on the branchx_auth role: the app role never touches
 * auth_accounts or password hashes. Authorization happens in the caller
 * (src/server/admin/service.ts); this module only writes credentials.
 */
import type { Auth } from "./create-auth";

export interface CredentialStore {
  /** Create or replace the email+password credential and end all sessions of the user. */
  setPassword(userId: string, password: string): Promise<void>;
}

export function credentialStore(auth: Auth): CredentialStore {
  return {
    async setPassword(userId, password) {
      const ctx = await auth.$context;
      const hash = await ctx.password.hash(password);
      if (await ctx.internalAdapter.findCredentialAccount(userId)) {
        await ctx.internalAdapter.updatePassword(userId, hash);
      } else {
        await ctx.internalAdapter.createAccount({
          userId,
          providerId: "credential",
          accountId: userId,
          password: hash,
        });
      }
      await ctx.internalAdapter.deleteUserSessions(userId);
    },
  };
}
