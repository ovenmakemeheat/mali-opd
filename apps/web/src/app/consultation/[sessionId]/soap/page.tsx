"use client";

import { ChevronLeft, Printer } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export default function StandaloneSoapView() {
	const params = useParams<{ sessionId: string }>();
	const router = useRouter();
	// In a real implementation, we would fetch the SOAP note from the backend
	// For phase 3 routing fulfillment, we provide the layout

	return (
		<div className="h-full overflow-y-auto bg-background p-4 sm:p-8 print:p-0 print:bg-white">
			<div className="mx-auto flex max-w-3xl flex-col gap-6">
				<div className="flex items-center justify-between print:hidden">
					<Button
						className="pl-0"
						onClick={() => router.back()}
						variant="ghost"
					>
						<ChevronLeft className="mr-2 h-4 w-4" /> Back
					</Button>
					<Button onClick={() => window.print()}>
						<Printer className="mr-2 h-4 w-4" /> Print SOAP Note
					</Button>
				</div>

				<div className="flex flex-col gap-2 border-b border-border pb-6 print:border-black">
					<h1 className="text-2xl font-bold font-serif tracking-tight">
						Clinical SOAP Note
					</h1>
					<div className="flex justify-between text-sm text-muted-foreground print:text-black">
						<span>Session ID: {params.sessionId}</span>
						<span>Date: {new Date().toLocaleDateString()}</span>
					</div>
				</div>

				<div className="flex flex-col gap-6">
					<section>
						<h2 className="text-lg font-bold border-b border-border/50 pb-2 mb-3">
							S - Subjective
						</h2>
						<p className="text-sm whitespace-pre-wrap leading-relaxed">
							Patient presents for clinical evaluation. Symptoms and history
							documented during consultation. (SOAP content will be loaded from
							session DB)
						</p>
					</section>
					<section>
						<h2 className="text-lg font-bold border-b border-border/50 pb-2 mb-3">
							O - Objective
						</h2>
						<p className="text-sm whitespace-pre-wrap leading-relaxed">
							Vitals and physical examination findings.
						</p>
					</section>
					<section>
						<h2 className="text-lg font-bold border-b border-border/50 pb-2 mb-3">
							A - Assessment
						</h2>
						<p className="text-sm whitespace-pre-wrap leading-relaxed">
							Differential diagnoses and clinical impression.
						</p>
					</section>
					<section>
						<h2 className="text-lg font-bold border-b border-border/50 pb-2 mb-3">
							P - Plan
						</h2>
						<p className="text-sm whitespace-pre-wrap leading-relaxed">
							Treatment plan, medications, and follow-up instructions.
						</p>
					</section>
				</div>
			</div>
		</div>
	);
}
