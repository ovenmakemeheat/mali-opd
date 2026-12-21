import { auth } from "@mali-opd/auth";
import type { Context, Next } from "hono";

/**
 * Hono context variables set by the auth middleware.
 * Pass to `new OpenAPIHono<{ Variables: AuthVariables }>()` so
 * `c.get("userId")` is typed on protected routers.
 */
export type AuthVariables = {
	userId: string;
	session: NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;
	traceContext: { parentSpanId?: string; traceId: string };
};

/**
 * Resolves the Better Auth session from request cookies and stamps `userId`
 * into the Hono context. Returns 401 when no valid session exists.
 *
 * Applied on the `/v1` OpenAPIHono app. `/health` and the separately-mounted
 * `/v1/auth/*` handler are excluded so they stay public.
 */
export async function authMiddleware(c: Context, next: Next) {
	const session = await auth.api.getSession({ headers: c.req.raw.headers });
	if (!session?.user) {
		return c.json({ error: "Unauthorized" }, 401);
	}
	c.set("userId", session.user.id);
	c.set("session", session);
	return next();
}
