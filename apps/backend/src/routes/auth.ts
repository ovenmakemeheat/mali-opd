import { auth } from "@mali-opd/auth";
import { Hono } from "hono";

export const authRouter = new Hono();

authRouter.on(["GET", "POST"], "/*", (c) => {
	return auth.handler(c.req.raw);
});
