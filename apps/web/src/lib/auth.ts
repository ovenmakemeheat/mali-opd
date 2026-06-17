import { createAuthClient } from "better-auth/client";
import { config } from "./config";

export const authClient = createAuthClient({
	baseURL: config.NEXT_PUBLIC_API_URL.replace(/\/api$/, ""),
});

export type Session = typeof authClient.$Infer.Session;
