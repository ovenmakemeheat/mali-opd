import { Skeleton } from "@/components/ui/skeleton";

export function ConsultationSkeleton() {
	return (
		<div className="flex min-h-0 flex-1 flex-col gap-4 py-1">
			<div className="border border-border bg-card">
				<div className="border-border border-b px-4 py-2">
					<Skeleton className="h-4 w-32" />
				</div>
				<div className="grid grid-cols-6 gap-x-4 gap-y-3 px-4 py-5">
					{Array.from({ length: 11 }, (_, i) => `pi-${i}`).map((k) => (
						<div key={k}>
							<Skeleton className="mb-1 h-2.5 w-12" />
							<Skeleton className="h-4 w-16" />
						</div>
					))}
				</div>
			</div>

			<div className="flex min-h-0 w-full flex-1 flex-row gap-4">
				<div className="flex min-h-0 w-1/4 flex-col border border-border bg-card">
					<div className="border-border border-b px-4 py-2">
						<Skeleton className="h-4 w-24" />
					</div>
					<div className="space-y-3 px-4 py-3">
						{Array.from({ length: 4 }, (_, i) => `p-${i}`).map((k) => (
							<Skeleton className="h-6 w-full" key={k} />
						))}
					</div>
				</div>
				<div className="flex w-3/4 flex-col border border-border bg-card">
					<div className="border-border border-b px-4 py-2">
						<Skeleton className="h-4 w-28" />
					</div>
					<div className="flex min-h-0 flex-1 gap-4 p-4">
						<div className="flex w-2/3 flex-col gap-4">
							{Array.from({ length: 3 }, (_, i) => `s-${i}`).map((k) => (
								<Skeleton className="h-12 w-full" key={k} />
							))}
						</div>
						<div className="w-px shrink-0 bg-border" />
						<div className="flex w-1/3 flex-col gap-3">
							<Skeleton className="h-16 w-full" />
							<Skeleton className="h-20 w-full" />
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
