import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock the auth package so the middleware can be exercised without a real
// Better Auth / Prisma / env stack.
const getSession = vi.fn();
vi.mock("@mali-opd/auth", () => ({
	auth: { api: { getSession: (...args: unknown[]) => getSession(...args) } },
}));

import { authMiddleware } from "../auth";

type FakeContext = {
	set: ReturnType<typeof vi.fn>;
	json: ReturnType<typeof vi.fn>;
	req: { raw: { headers: Headers } };
};

function makeContext(): FakeContext {
	return {
		set: vi.fn(),
		json: vi.fn((body, status) => ({ body, status })),
		req: { raw: { headers: new Headers() } },
	};
}

describe("authMiddleware", () => {
	beforeEach(() => {
		getSession.mockReset();
	});

	it("returns 401 and does not call next when there is no session", async () => {
		getSession.mockResolvedValue(null);
		const c = makeContext();
		const next = vi.fn();

		const result = (await authMiddleware(c as never, next as never)) as {
			status: number;
		};

		expect(next).not.toHaveBeenCalled();
		expect(c.set).not.toHaveBeenCalled();
		expect(result.status).toBe(401);
	});

	it("returns 401 when the session has no user", async () => {
		getSession.mockResolvedValue({ session: { id: "s1" }, user: null });
		const c = makeContext();
		const next = vi.fn();

		const result = (await authMiddleware(c as never, next as never)) as {
			status: number;
		};

		expect(next).not.toHaveBeenCalled();
		expect(result.status).toBe(401);
	});

	it("stamps userId and session into context then calls next", async () => {
		const session = { session: { id: "s1" }, user: { id: "user_123" } };
		getSession.mockResolvedValue(session);
		const c = makeContext();
		const next = vi.fn().mockResolvedValue(undefined);

		await authMiddleware(c as never, next as never);

		expect(c.set).toHaveBeenCalledWith("userId", "user_123");
		expect(c.set).toHaveBeenCalledWith("session", session);
		expect(next).toHaveBeenCalledTimes(1);
	});
});
