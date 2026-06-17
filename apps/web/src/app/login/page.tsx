"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth";
import { useAuthStore } from "@/store/auth";
import { useSettingsStore } from "@/store/settings";

export default function LoginPage() {
	const t = useSettingsStore((s) => s.t);
	const checkSession = useAuthStore((s) => s.checkSession);

	const [isRegister, setIsRegister] = useState(false);
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [name, setName] = useState("");
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(false);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError("");

		if (isRegister && password !== confirmPassword) {
			setError(t.passwordMismatch);
			return;
		}

		setLoading(true);
		try {
			if (isRegister) {
				const { error: err } = await authClient.signUp.email({
					email,
					password,
					name,
				});
				if (err) {
					setError(err.message ?? t.authError);
					return;
				}
			} else {
				const { error: err } = await authClient.signIn.email({
					email,
					password,
				});
				if (err) {
					setError(err.message ?? t.authError);
					return;
				}
			}
			await checkSession();
		} catch {
			setError(t.authError);
		} finally {
			setLoading(false);
		}
	};

	return (
		<div className="absolute inset-0 flex items-center justify-center bg-background">
			<div className="flex flex-col items-center gap-8">
				{/* Branding */}
				<div className="flex flex-col items-center gap-1">
					<h1
						className="font-extrabold text-4xl text-primary tracking-tight"
						style={{ fontFamily: "var(--font-syne)" }}
					>
						MALI
					</h1>
					<p className="text-muted-foreground text-sm">
						Ambient Clinical Intelligence
					</p>
				</div>

				{/* Auth Card */}
				<div className="w-80 rounded-xl border border-border bg-card p-6 shadow-sm">
					<div className="mb-5 flex flex-col gap-1">
						<h2 className="font-semibold text-lg">
							{isRegister ? t.register : t.login}
						</h2>
						<p className="text-muted-foreground text-xs">
							{isRegister
								? "Create an account to get started"
								: "Sign in to continue to MALI OPD"}
						</p>
					</div>

					<form className="flex flex-col gap-3" onSubmit={handleSubmit}>
						{isRegister && (
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="auth-name">{t.fullName}</Label>
								<Input
									autoComplete="name"
									id="auth-name"
									onChange={(e) => setName(e.target.value)}
									placeholder={t.fullName}
									required
									value={name}
								/>
							</div>
						)}
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="auth-email">{t.email}</Label>
							<Input
								autoComplete="email"
								id="auth-email"
								onChange={(e) => setEmail(e.target.value)}
								placeholder="doctor@hospital.com"
								required
								type="email"
								value={email}
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="auth-password">{t.password}</Label>
							<Input
								autoComplete={isRegister ? "new-password" : "current-password"}
								id="auth-password"
								minLength={8}
								onChange={(e) => setPassword(e.target.value)}
								placeholder="••••••••"
								required
								type="password"
								value={password}
							/>
						</div>
						{isRegister && (
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="auth-confirm">{t.confirmPassword}</Label>
								<Input
									autoComplete="new-password"
									id="auth-confirm"
									minLength={8}
									onChange={(e) => setConfirmPassword(e.target.value)}
									placeholder="••••••••"
									required
									type="password"
									value={confirmPassword}
								/>
							</div>
						)}

						{error && (
							<div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive text-sm">
								{error}
							</div>
						)}

						<Button className="mt-1" disabled={loading} type="submit">
							{loading
								? isRegister
									? t.registering
									: t.loggingIn
								: isRegister
									? t.registerBtn
									: t.loginBtn}
						</Button>
					</form>

					<div className="mt-4 flex items-center gap-2">
						<div className="h-px flex-1 bg-border" />
						<span className="text-muted-foreground text-xs">or</span>
						<div className="h-px flex-1 bg-border" />
					</div>

					<button
						className="mt-4 w-full text-center text-muted-foreground text-sm transition-colors hover:text-foreground"
						onClick={() => {
							setIsRegister(!isRegister);
							setError("");
						}}
						type="button"
					>
						{isRegister ? t.hasAccount : t.noAccount}
					</button>
				</div>
			</div>
		</div>
	);
}
