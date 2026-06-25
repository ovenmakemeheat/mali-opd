"use client";

import { Plus, Search, Trash2, Users } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { createNewPatient, getPatientList, removePatient } from "@/services";
import { useSettingsStore } from "@/store/settings";
import type { PatientInfo } from "@/types";

export default function PatientsPage() {
	const t = useSettingsStore((s) => s.t);
	const [patients, setPatients] = useState<PatientInfo[]>([]);
	const [search, setSearch] = useState("");
	const [showForm, setShowForm] = useState(false);
	const [name, setName] = useState("");
	const [age, setAge] = useState("");
	const [gender, setGender] = useState("");
	const [loading, setLoading] = useState(false);
	const [listLoading, setListLoading] = useState(true);
	const router = useRouter();

	const fetchPatients = useCallback(() => {
		setListLoading(true);
		getPatientList()
			.then(setPatients)
			.catch(() => {
				// backend unreachable
			})
			.finally(() => setListLoading(false));
	}, []);

	useEffect(() => {
		fetchPatients();
	}, [fetchPatients]);

	const handleCreate = async () => {
		if (!name.trim()) {
			return;
		}
		setLoading(true);
		try {
			await createNewPatient({
				name: name.trim(),
				age: age ? Number(age) : null,
				gender: (gender as "male" | "female" | "other") || null,
			});
			setName("");
			setAge("");
			setGender("");
			setShowForm(false);
			fetchPatients();
		} finally {
			setLoading(false);
		}
	};

	const handleDelete = async (id: string) => {
		await removePatient(id);
		fetchPatients();
	};

	const filtered = patients.filter(
		(p) =>
			p.name.toLowerCase().includes(search.toLowerCase()) ||
			p.id.toLowerCase().includes(search.toLowerCase())
	);

	return (
		<div className="h-full overflow-y-auto bg-background p-4 sm:p-6">
			<div className="mx-auto flex max-w-4xl flex-col gap-5">
				{/* Header */}
				<div className="flex items-center justify-between">
					<div className="flex items-center gap-3">
						<Users className="h-5 w-5 text-primary" />
						<h1 className="font-bold text-xl tracking-tight">
							{t.recentPatients}
						</h1>
						<Badge variant="secondary">{patients.length}</Badge>
					</div>
					<Button
						onClick={() => setShowForm(!showForm)}
						size="sm"
						variant={showForm ? "outline" : "default"}
					>
						<Plus className="mr-1.5 h-3.5 w-3.5" />
						{t.newPatient}
					</Button>
				</div>

				{/* Create form */}
				{showForm && (
					<div className="rounded-lg border border-border p-4">
						<div className="grid grid-cols-3 gap-3">
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="new-name">{t.patientName}</Label>
								<Input
									id="new-name"
									onChange={(e) => setName(e.target.value)}
									placeholder={t.patientNamePlaceholder}
									value={name}
								/>
							</div>
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="new-age">{t.age}</Label>
								<Input
									id="new-age"
									min="0"
									onChange={(e) => setAge(e.target.value)}
									placeholder={t.agePlaceholder}
									type="number"
									value={age}
								/>
							</div>
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="new-gender">{t.fieldGender}</Label>
								<select
									className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-foreground text-sm shadow-xs"
									id="new-gender"
									onChange={(e) => setGender(e.target.value)}
									value={gender}
								>
									<option value="">—</option>
									<option value="male">{t.genderMale}</option>
									<option value="female">{t.genderFemale}</option>
									<option value="other">{t.genderOther}</option>
								</select>
							</div>
						</div>
						<Button
							className="mt-3"
							disabled={!name.trim() || loading}
							onClick={handleCreate}
							size="sm"
						>
							{loading ? t.startingBtn : t.startBtn}
						</Button>
					</div>
				)}

				{/* Search */}
				<div className="relative">
					<Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
					<Input
						className="pl-9"
						onChange={(e) => setSearch(e.target.value)}
						placeholder="Search patients..."
						value={search}
					/>
				</div>

				{/* Patient list */}
				<div className="flex flex-col gap-2">
					{listLoading
						? ["pl1", "pl2", "pl3", "pl4"].map((k) => (
								<div
									className="flex items-center justify-between rounded-lg border border-border px-4 py-3"
									key={k}
								>
									<div className="flex items-center gap-3">
										<Skeleton className="h-9 w-9 rounded-full" />
										<div className="space-y-1.5">
											<Skeleton className="h-3.5 w-32" />
											<Skeleton className="h-3 w-20" />
										</div>
									</div>
									<div className="flex items-center gap-2">
										<Skeleton className="h-8 w-16 rounded-md" />
										<Skeleton className="h-8 w-8 rounded-md" />
									</div>
								</div>
							))
						: null}
					{!listLoading &&
						filtered.map((p) => (
							<div
								className="flex items-center justify-between rounded-lg border border-border px-4 py-3 transition-colors hover:bg-muted/50"
								key={p.id}
							>
								<div className="flex items-center gap-3">
									<div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted">
										<Users className="h-4 w-4 text-muted-foreground" />
									</div>
									<div>
										<p className="font-medium text-sm">{p.name}</p>
										<div className="flex items-center gap-1.5">
											{p.age && (
												<span className="text-muted-foreground text-xs">
													{p.age} {t.yearsUnit}
												</span>
											)}
											{p.gender && (
												<Badge
													className="text-[10px] leading-none"
													variant="outline"
												>
													{p.gender}
												</Badge>
											)}
										</div>
									</div>
								</div>
								<div className="flex items-center gap-2">
									<Button
										onClick={() => router.push(`/patients/${p.id}` as Route)}
										size="sm"
										variant="outline"
									>
										Details
									</Button>
									<Button
										onClick={() => handleDelete(p.id)}
										size="icon"
										variant="ghost"
									>
										<Trash2 className="h-4 w-4 text-muted-foreground" />
									</Button>
								</div>
							</div>
						))}
					{!listLoading && filtered.length === 0 && (
						<p className="py-8 text-center text-muted-foreground text-sm">
							{t.noPatientsYet}
						</p>
					)}
				</div>
			</div>
		</div>
	);
}
