/** Load the logged-in user's profile and app roles, through RLS as that user. */
import { eq } from "drizzle-orm";
import type { WithUser } from "@/db/client";
import { positionRoles, positions, users } from "@/db/schema";
import { isAppRole, type AppRole } from "./access";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  positionName: string;
  roles: AppRole[];
}

export async function loadUser(withUser: WithUser, userId: string): Promise<CurrentUser | null> {
  return withUser(userId, async (tx) => {
    const rows = await tx
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        positionName: positions.name,
        role: positionRoles.role,
      })
      .from(users)
      .innerJoin(positions, eq(positions.code, users.positionCode))
      .leftJoin(positionRoles, eq(positionRoles.positionCode, users.positionCode))
      .where(eq(users.id, userId));
    const first = rows[0];
    if (!first) return null;
    return {
      id: first.id,
      name: first.name,
      email: first.email,
      positionName: first.positionName,
      roles: rows.map((r) => r.role).filter((r): r is AppRole => r !== null && isAppRole(r)),
    };
  });
}
