"use client";

import { createAuthClient } from "better-auth/react";

/** Same-origin client; no baseURL so nothing is sent off-host. */
export const authClient = createAuthClient();
