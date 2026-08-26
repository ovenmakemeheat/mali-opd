"use client";

import { BotMessageSquare, Loader2, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { chatWithSession } from "@/services";
import { useConsultationStore } from "@/store/consultation";
import { useSettingsStore } from "@/store/settings";
import { ChatMessageContent } from "./chat-message-content";

interface ChatMessage {
	id: string;
	role: "doctor" | "ai";
	text: string;
}

export function ChatDrawer() {
	const [open, setOpen] = useState(false);
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [input, setInput] = useState("");
	const [isLoading, setIsLoading] = useState(false);
	const bottomRef = useRef<HTMLDivElement>(null);
	const inputRef = useRef<HTMLInputElement>(null);

	const sessionId = useConsultationStore((s) => s.sessionId);
	const t = useSettingsStore((s) => s.t);

	useEffect(() => {
		bottomRef.current?.scrollIntoView({ behavior: "smooth" });
	});

	useEffect(() => {
		if (open) {
			inputRef.current?.focus();
		}
	}, [open]);

	const sendMessage = async (text: string) => {
		const trimmed = text.trim();
		if (!trimmed || isLoading || !sessionId) {
			return;
		}
		setInput("");
		setMessages((prev) => [
			...prev,
			{ id: `dr-${Date.now()}`, role: "doctor", text: trimmed },
		]);
		setIsLoading(true);
		try {
			const response = await chatWithSession({ sessionId, question: trimmed });
			setMessages((prev) => [
				...prev,
				{ id: `ai-${Date.now()}`, role: "ai", text: response.answer },
			]);
		} catch {
			setMessages((prev) => [
				...prev,
				{
					id: `ai-err-${Date.now()}`,
					role: "ai",
					text: t.chatError,
				},
			]);
		} finally {
			setIsLoading(false);
		}
	};

	return (
		<div className="flex h-full min-h-0">
			<button
				aria-label={t.chatToggleAria}
				className="flex w-8 items-center justify-center border-x bg-card text-muted-foreground transition-colors hover:text-foreground"
				onClick={() => setOpen((v) => !v)}
				type="button"
			>
				<BotMessageSquare className="size-4" />
			</button>

			<div
				className={`overflow-hidden transition-all duration-300 ease-in-out ${
					open ? "w-96 opacity-100" : "w-0 opacity-0"
				}`}
			>
				<div className="flex h-full w-96 flex-col bg-card ring-1 ring-foreground/10">
					<div className="flex items-center border-b px-3 py-2.5">
						<span className="font-medium text-sm">{t.chatTitle}</span>
					</div>

					<div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3">
						{messages.length === 0 ? (
							<div className="flex h-full flex-col justify-end gap-2">
								<p className="mb-1 text-muted-foreground text-xs">
									{t.chatIntro}
								</p>
								{t.chatStarterQuestions.map((q) => (
									<button
										className="w-full rounded border border-border px-2.5 py-2 text-left text-sm transition-colors hover:bg-muted/50 disabled:opacity-50"
										disabled={!sessionId}
										key={q}
										onClick={() => sendMessage(q)}
										type="button"
									>
										{q}
									</button>
								))}
							</div>
						) : (
							<div className="space-y-3">
								{messages.map((msg) => (
									<div
										className={`flex ${msg.role === "doctor" ? "justify-end" : "justify-start"}`}
										key={msg.id}
									>
										<div
											className={`max-w-[90%] rounded px-2.5 py-2 text-sm leading-relaxed ${
												msg.role === "doctor"
													? "bg-primary text-primary-foreground"
													: "bg-muted text-foreground"
											}`}
										>
											{msg.role === "ai" ? (
												<ChatMessageContent text={msg.text} />
											) : (
												msg.text
											)}
										</div>
									</div>
								))}
								{isLoading && (
									<div className="flex justify-start">
										<div className="flex items-center gap-1.5 rounded bg-muted px-2.5 py-2">
											<Loader2 className="size-3 animate-spin text-muted-foreground" />
											<span className="text-muted-foreground text-xs">
												{t.chatThinking}
											</span>
										</div>
									</div>
								)}
								<div ref={bottomRef} />
							</div>
						)}
					</div>

					<div className="flex items-center gap-2 border-t px-3 py-2">
						<input
							className="h-8 min-w-0 flex-1 rounded border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-1 focus:ring-ring/50 disabled:opacity-50"
							disabled={isLoading || !sessionId}
							onChange={(e) => setInput(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter" && !e.shiftKey) {
									e.preventDefault();
									sendMessage(input);
								}
							}}
							placeholder={
								sessionId ? t.chatPlaceholder : t.chatPlaceholderDisabled
							}
							ref={inputRef}
							type="text"
							value={input}
						/>
						<button
							aria-label={t.chatSendAria}
							className="flex size-8 shrink-0 items-center justify-center rounded border border-border bg-background text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
							disabled={!input.trim() || isLoading || !sessionId}
							onClick={() => sendMessage(input)}
							type="button"
						>
							<Send className="size-3.5" />
						</button>
					</div>
				</div>
			</div>
		</div>
	);
}
