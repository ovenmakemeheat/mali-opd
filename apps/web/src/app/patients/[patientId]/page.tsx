"use client";

import { Activity, ChevronLeft, Clock, FileText, User } from "lucide-react";
import type { Route } from "next";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getPatientList } from "@/services";
import type { PatientInfo } from "@/types";

function PatientDetailSkeleton() {
	return (
		<div className="h-full overflow-y-auto bg-background p-4 sm:p-6">
			<div className="mx-auto flex max-w-4xl flex-col gap-6">
				<Skeleton className="h-9 w-40" />
				<div className="flex items-center gap-4">
					<Skeleton className="h-16 w-16 rounded" />
					<div className="space-y-2">
						<Skeleton className="h-7 w-48" />
						<Skeleton className="h-4 w-24" />
					</div>
				</div>
				<div className="grid grid-cols-1 md:grid-cols-3 gap-6">
					<div className="flex flex-col gap-6">
						<Card>
							<CardHeader>
								<Skeleton className="h-4 w-32" />
							</CardHeader>
							<CardContent className="space-y-2">
								<Skeleton className="h-5 w-20 rounded-full" />
								<Skeleton className="h-5 w-28 rounded-full" />
							</CardContent>
						</Card>
						<Card>
							<CardHeader>
								<Skeleton className="h-4 w-28" />
							</CardHeader>
							<CardContent>
								<div className="grid grid-cols-2 gap-4">
									{["v1", "v2", "v3", "v4"].map((k) => (
										<div className="space-y-1" key={k}>
											<Skeleton className="h-3 w-10" />
											<Skeleton className="h-4 w-16" />
										</div>
									))}
								</div>
							</CardContent>
						</Card>
					</div>
					<div className="md:col-span-2">
						<Card className="h-full">
							<CardHeader>
								<Skeleton className="h-4 w-40" />
								<Skeleton className="h-3 w-56" />
							</CardHeader>
							<CardContent>
								<div className="space-y-3 py-4">
									<Skeleton className="h-4 w-full" />
									<Skeleton className="h-4 w-3/4" />
									<Skeleton className="h-20 w-full rounded" />
								</div>
							</CardContent>
						</Card>
					</div>
				</div>
			</div>
		</div>
	);
}

export default function PatientDetailPage() {
	const params = useParams<{ patientId: string }>();
	const router = useRouter();
	const [patient, setPatient] = useState<PatientInfo | null>(null);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		setLoading(true);
		getPatientList()
			.then((list) => {
				const found = list.find((p) => p.id === params.patientId);
				if (found) setPatient(found);
			})
			.finally(() => setLoading(false));
	}, [params.patientId]);

	if (loading) return <PatientDetailSkeleton />;
	if (!patient) return null;

	return (
		<div className="h-full overflow-y-auto bg-background p-4 sm:p-6">
			<div className="mx-auto flex max-w-4xl flex-col gap-6">
				<Button
					className="w-fit pl-0 mb-2"
					onClick={() => router.push("/patients" as Route)}
					variant="ghost"
				>
					<ChevronLeft className="mr-2 h-4 w-4" />
					Back to Directory
				</Button>

				<div className="flex items-start justify-between">
					<div className="flex items-center gap-4">
						<div className="flex h-16 w-16 items-center justify-center rounded bg-primary/10">
							<User className="h-8 w-8 text-primary" />
						</div>
						<div className="flex flex-col gap-1">
							<div className="flex items-center gap-2">
								<h1 className="text-3xl font-bold text-foreground tracking-tight">
									{patient.name}
								</h1>
								<span className="text-xs font-mono text-muted-foreground mt-1">
									#{patient.id}
								</span>
							</div>
							<div className="flex items-center gap-2">
								{patient.age && (
									<span className="text-sm text-muted-foreground">
										{patient.age} years old
									</span>
								)}
								{patient.gender && (
									<Badge
										className="uppercase text-[9px] px-1 h-4"
										variant="secondary"
									>
										{patient.gender}
									</Badge>
								)}
							</div>
						</div>
					</div>
				</div>

				<div className="grid grid-cols-1 md:grid-cols-3 gap-6">
					<div className="md:col-span-1 flex flex-col gap-6">
						<Card>
							<CardHeader>
								<CardTitle className="flex items-center gap-2 text-sm">
									<Activity className="h-4 w-4" />
									Medical History
								</CardTitle>
							</CardHeader>
							<CardContent>
								{patient.history && patient.history.length > 0 ? (
									<div className="flex flex-wrap gap-2">
										{patient.history.map((h) => (
											<Badge
												className="text-[10px] uppercase font-medium"
												key={h}
												variant="outline"
											>
												{h}
											</Badge>
										))}
									</div>
								) : (
									<p className="text-sm text-muted-foreground">
										No significant history reported.
									</p>
								)}
							</CardContent>
						</Card>

						<Card>
							<CardHeader>
								<CardTitle className="flex items-center gap-2 text-sm">
									<Activity className="h-4 w-4" />
									Latest Vitals
								</CardTitle>
							</CardHeader>
							<CardContent>
								{patient.vitals ? (
									<div className="grid grid-cols-2 gap-4 text-sm">
										<div>
											<span className="text-muted-foreground text-xs block">
												BP
											</span>
											{patient.vitals.sysBP}/{patient.vitals.diasBP}
										</div>
										<div>
											<span className="text-muted-foreground text-xs block">
												HR
											</span>
											{patient.vitals.pulse} bpm
										</div>
										<div>
											<span className="text-muted-foreground text-xs block">
												Temp
											</span>
											{patient.vitals.temp} °C
										</div>
										<div>
											<span className="text-muted-foreground text-xs block">
												SpO2
											</span>
											{patient.vitals.spo2}%
										</div>
									</div>
								) : (
									<p className="text-sm text-muted-foreground">
										No vitals recorded.
									</p>
								)}
							</CardContent>
						</Card>
					</div>

					<div className="md:col-span-2">
						<Card className="h-full">
							<CardHeader>
								<CardTitle className="flex items-center gap-2 text-sm">
									<Clock className="h-4 w-4" />
									Consultation History
								</CardTitle>
								<CardDescription>
									Past visits and generated SOAP notes
								</CardDescription>
							</CardHeader>
							<CardContent>
								{patient.lastVisit ? (
									<div className="flex flex-col gap-4">
										<div className="border border-border rounded p-4 flex flex-col gap-3">
											<div className="flex items-center justify-between">
												<span className="font-semibold text-sm">
													Session from{" "}
													{new Date(patient.lastVisit).toLocaleDateString()}
												</span>
												{patient.status === "completed" && (
													<Badge
														className="text-[9px] uppercase"
														variant="outline"
													>
														Completed
													</Badge>
												)}
											</div>
											{patient.chiefComplaint && (
												<div className="text-sm">
													<span className="font-medium text-muted-foreground">
														CC:{" "}
													</span>
													<span>{patient.chiefComplaint}</span>
												</div>
											)}
											{patient.shortNote && (
												<div className="bg-muted p-3 rounded text-sm italic text-muted-foreground">
													{patient.shortNote}
												</div>
											)}
											<Button
												className="w-fit mt-2"
												size="sm"
												variant="outline"
											>
												<FileText className="mr-2 h-4 w-4" /> View Full Summary
											</Button>
										</div>
									</div>
								) : (
									<div className="text-center py-8 text-muted-foreground text-sm">
										No previous consultations found.
									</div>
								)}
							</CardContent>
						</Card>
					</div>
				</div>
			</div>
		</div>
	);
}
