"use client";

import { AuthGuard } from "./auth-guard";
import { ThemeProvider } from "./theme-provider";
import { Toaster } from "./ui/sonner";

export default function Providers({ children }: { children: React.ReactNode }) {
	return (
		<ThemeProvider
			attribute="class"
			defaultTheme="system"
			disableTransitionOnChange
			enableSystem
		>
			<AuthGuard>{children}</AuthGuard>
			<Toaster richColors />
		</ThemeProvider>
	);
}
