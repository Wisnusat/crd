"use server";

/**
 * Server actions for the admin screens (T12). The actor is always the
 * session user; input is untrusted and validated in the service.
 */
import { revalidatePath } from "next/cache";
import { withUser } from "@/db/client";
import { getAuth } from "@/lib/auth/auth";
import { credentialStore } from "@/lib/auth/credentials";
import { requireUser } from "@/lib/auth/session";
import {
  createProduct,
  createUser,
  resetPassword,
  updateConfig,
  updateProduct,
  updateUser,
  type AdminDeps,
} from "@/server/admin/service";
import type { ActionResult } from "@/server/referrals/service";

function deps(): AdminDeps {
  return { withUser, credentials: credentialStore(getAuth()) };
}

async function run<T>(
  fn: (deps: AdminDeps, actorId: string, input: unknown) => Promise<ActionResult<T>>,
  input: unknown,
  path: string,
): Promise<ActionResult<T>> {
  const user = await requireUser();
  const res = await fn(deps(), user.id, input);
  if (res.ok) revalidatePath(path);
  return res;
}

export async function createUserAction(input: unknown) {
  return run(createUser, input, "/admin/user");
}

export async function updateUserAction(input: unknown) {
  return run(updateUser, input, "/admin/user");
}

export async function resetPasswordAction(input: unknown) {
  return run(resetPassword, input, "/admin/user");
}

export async function createProductAction(input: unknown) {
  return run(createProduct, input, "/admin/produk");
}

export async function updateProductAction(input: unknown) {
  return run(updateProduct, input, "/admin/produk");
}

export async function updateConfigAction(input: unknown) {
  return run(updateConfig, input, "/admin/konfigurasi");
}
