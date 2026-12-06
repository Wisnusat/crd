/** The app's Better Auth instance (server only). */
import { nextCookies } from "better-auth/next-js";
import { createDb } from "@/db/client";
import { createAuth, type Auth } from "./create-auth";

let instance: Auth | undefined;

export function getAuth(): Auth {
  if (!instance) {
    const url = process.env.AUTH_DATABASE_URL;
    const secret = process.env.BETTER_AUTH_SECRET;
    const baseURL = process.env.BETTER_AUTH_URL;
    if (!url || !secret || !baseURL) {
      throw new Error("AUTH_DATABASE_URL, BETTER_AUTH_SECRET and BETTER_AUTH_URL must be set");
    }
    instance = createAuth({
      db: createDb(url).db,
      secret,
      baseURL,
      plugins: [nextCookies()],
    });
  }
  return instance;
}
