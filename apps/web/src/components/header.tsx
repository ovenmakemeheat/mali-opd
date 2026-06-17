"use client";
import { LogOut, Maximize, Minimize } from "lucide-react";
import { useEffect, useState } from "react";
import { MOCKUP_MODE } from "@/lib/config";
import { useAuthStore } from "@/store/auth";
import { useSettingsStore } from "@/store/settings";
import { ModeToggle } from "./mode-toggle";

import { SettingsPanel } from "./settings-panel";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

function LogoutButton() {
	const session = useAuthStore((s) => s.session);
	const logout = useAuthStore((s) => s.logout);
	const t = useSettingsStore((s) => s.t);

	if (!session || MOCKUP_MODE) {
		return null;
	}

	return (
		<Button onClick={logout} size="icon" title={t.logout} variant="outline">
			<LogOut className="h-[1.2rem] w-[1.2rem]" />
			<span className="sr-only">{t.logout}</span>
		</Button>
	);
}

function FullscreenToggle() {
	const [isFullscreen, setIsFullscreen] = useState(false);

	useEffect(() => {
		const handler = () => setIsFullscreen(!!document.fullscreenElement);
		document.addEventListener("fullscreenchange", handler);
		return () => document.removeEventListener("fullscreenchange", handler);
	}, []);

	const toggle = () => {
		if (document.fullscreenElement) {
			document.exitFullscreen();
		} else {
			document.documentElement.requestFullscreen();
		}
	};

	return (
		<Button onClick={toggle} size="icon" variant="outline">
			{isFullscreen ? (
				<Minimize className="h-[1.2rem] w-[1.2rem]" />
			) : (
				<Maximize className="h-[1.2rem] w-[1.2rem]" />
			)}
			<span className="sr-only">Toggle fullscreen</span>
		</Button>
	);
}

export default function Header() {
	const [isFullscreen, setIsFullscreen] = useState(false);

	useEffect(() => {
		const handler = () => setIsFullscreen(!!document.fullscreenElement);
		document.addEventListener("fullscreenchange", handler);
		return () => document.removeEventListener("fullscreenchange", handler);
	}, []);

	if (isFullscreen) {
		return null;
	}

	return (
		<header className="flex h-10 items-center justify-between gap-4 border-border border-b bg-background px-5">
			<div className="flex items-center gap-2">
				<span
					className="font-extrabold text-lg text-primary tracking-tight"
					style={{ fontFamily: "var(--font-syne)" }}
				>
					MALI
				</span>
				<span className="mt-1 font-light text-muted-foreground text-xs">
					Ambient Clinical Intelligence
				</span>
				{MOCKUP_MODE && (
					<Badge className="text-xs" variant="outline">
						Demo Mode
					</Badge>
				)}
			</div>
			<div className="flex items-center gap-2">
				<SettingsPanel />
				<ModeToggle />
				<FullscreenToggle />
				<LogoutButton />
			</div>
		</header>
	);
}
