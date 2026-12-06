/**
 * Server-side session helpers. Identity always comes from the Better Auth
 * session cookie, verified on the server; never from form input or params.
 */
import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { withUser } from "@/db/client";
import { getAuth } from "./auth";
import { canAccess } from "./access";
import { loadUser, type CurrentUser } from "./user";

export type { CurrentUser };

/** Current user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  return loadUser(withUser, session.user.id);
});

/** AC-01: anyone without a valid session goes to /login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** AC-02: logged-in users without a required role get 403. */
export async function requireAccess(pathname: string): Promise<CurrentUser> {
  const user = await requireUser();
  if (!canAccess(pathname, user.roles)) forbidden();
  return user;
}
