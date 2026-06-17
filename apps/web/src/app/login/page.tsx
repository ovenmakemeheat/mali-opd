"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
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
		<div className="flex h-full items-center justify-center bg-background">
			<Card className="w-80">
				<CardHeader>
					<CardTitle>{isRegister ? t.register : t.login}</CardTitle>
					<CardDescription>
						{isRegister ? t.register : t.login} — MALI OPD
					</CardDescription>
				</CardHeader>
				<CardContent>
					<form className="flex flex-col gap-3" onSubmit={handleSubmit}>
						{isRegister && (
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="auth-name">{t.fullName}</Label>
								<Input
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
								id="auth-email"
								onChange={(e) => setEmail(e.target.value)}
								placeholder={t.email}
								required
								type="email"
								value={email}
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="auth-password">{t.password}</Label>
							<Input
								id="auth-password"
								minLength={8}
								onChange={(e) => setPassword(e.target.value)}
								placeholder={t.password}
								required
								type="password"
								value={password}
							/>
						</div>
						{isRegister && (
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="auth-confirm">{t.confirmPassword}</Label>
								<Input
									id="auth-confirm"
									minLength={8}
									onChange={(e) => setConfirmPassword(e.target.value)}
									placeholder={t.confirmPassword}
									required
									type="password"
									value={confirmPassword}
								/>
							</div>
						)}
						{error && <p className="text-destructive text-sm">{error}</p>}
						<Button disabled={loading} type="submit">
							{loading
								? isRegister
									? t.registering
									: t.loggingIn
								: isRegister
									? t.registerBtn
									: t.loginBtn}
						</Button>
						<button
							className="text-muted-foreground text-sm hover:underline"
							onClick={() => {
								setIsRegister(!isRegister);
								setError("");
							}}
							type="button"
						>
							{isRegister ? t.hasAccount : t.noAccount}
						</button>
					</form>
				</CardContent>
			</Card>
		</div>
	);
}
