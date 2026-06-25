"use client";

import { CheckCircle2, ChevronLeft, FileText } from "lucide-react";
import type { Route } from "next";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PostVisitSummary() {
	const params = useParams<{ sessionId: string }>();
	const router = useRouter();

	return (
		<div className="h-full overflow-y-auto bg-background p-4 sm:p-6">
			<div className="mx-auto flex max-w-4xl flex-col gap-6">
				<Button
					className="w-fit pl-0 mb-2"
					onClick={() => router.push("/consultation" as Route)}
					variant="ghost"
				>
					<ChevronLeft className="mr-2 h-4 w-4" /> Back to Dashboard
				</Button>

				<div className="flex flex-col items-center justify-center gap-4 py-8 text-center bg-muted/30 rounded-xl border border-border">
					<div className="h-16 w-16 bg-primary/10 rounded-full flex items-center justify-center">
						<CheckCircle2 className="h-8 w-8 text-primary" />
					</div>
					<div>
						<h1 className="text-2xl font-bold tracking-tight">
							Consultation Completed
						</h1>
						<p className="text-muted-foreground mt-1">
							Session {params.sessionId}
						</p>
					</div>
				</div>

				<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
					<Card>
						<CardHeader>
							<CardTitle className="text-lg">Generated Documentation</CardTitle>
						</CardHeader>
						<CardContent className="flex flex-col gap-4">
							<Button
								className="w-full justify-start h-12"
								onClick={() =>
									router.push(`/consultation/${params.sessionId}/soap` as Route)
								}
								variant="outline"
							>
								<FileText className="mr-3 h-5 w-5 text-muted-foreground" />
								<div className="flex flex-col items-start">
									<span className="font-semibold">SOAP Note</span>
									<span className="text-xs text-muted-foreground font-normal">
										View or print structured summary
									</span>
								</div>
							</Button>
						</CardContent>
					</Card>

					<Card>
						<CardHeader>
							<CardTitle className="text-lg">Session Statistics</CardTitle>
						</CardHeader>
						<CardContent>
							<div className="space-y-3">
								<div className="flex justify-between text-sm">
									<span className="text-muted-foreground">Duration</span>
									<span className="font-medium">14m 20s</span>
								</div>
								<div className="flex justify-between text-sm">
									<span className="text-muted-foreground">AI Tokens Used</span>
									<span className="font-medium">3,450</span>
								</div>
								<div className="flex justify-between text-sm">
									<span className="text-muted-foreground">
										Extracted Symptoms
									</span>
									<span className="font-medium">4</span>
								</div>
							</div>
						</CardContent>
					</Card>
				</div>
			</div>
		</div>
	);
}
