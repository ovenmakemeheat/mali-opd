"use client";

import { useEffect } from "react";
import LoginPage from "@/app/login/page";
import { MOCKUP_MODE } from "@/lib/config";
import { useAuthStore } from "@/store/auth";
import { Skeleton } from "./ui/skeleton";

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
			<div className="flex h-full flex-col bg-background">
				{/* Header skeleton */}
				<div className="flex items-center justify-between border-b px-4 py-2">
					<Skeleton className="h-6 w-20" />
					<div className="flex gap-2">
						<Skeleton className="h-8 w-8 rounded-md" />
						<Skeleton className="h-8 w-8 rounded-md" />
					</div>
				</div>
				{/* Body skeleton */}
				<div className="flex flex-1 items-center justify-center">
					<div className="flex flex-col items-center gap-3">
						<Skeleton className="h-8 w-24" />
						<Skeleton className="h-4 w-48" />
					</div>
				</div>
			</div>
		);
	}

	if (!session) {
		return <LoginPage />;
	}

	return children;
}
