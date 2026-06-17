"use client";

import { useEffect } from "react";
import LoginPage from "@/app/login/page";
import { MOCKUP_MODE } from "@/lib/config";
import { useAuthStore } from "@/store/auth";

export function AuthGuard({ children }: { children: React.ReactNode }) {
	const session = useAuthStore((s) => s.session);
	const isLoading = useAuthStore((s) => s.isLoading);
	const checkSession = useAuthStore((s) => s.checkSession);

	useEffect(() => {
		if (!MOCKUP_MODE) {
			checkSession();
		}
	}, [checkSession]);

	if (MOCKUP_MODE) {
		return children;
	}

	if (isLoading) {
		return (
			<div className="flex h-full items-center justify-center bg-background">
				<div className="animate-pulse text-muted-foreground text-sm">
					Loading…
				</div>
			</div>
		);
	}

	if (!session) {
		return <LoginPage />;
	}

	return children;
}
