"use client";

import { ClipboardList, Save } from "lucide-react";
import { useState } from "react";
import { useConsultationStore } from "@/store/consultation";
import { Button } from "./ui/button";

interface NoteSection {
	key: string;
	label: string;
	placeholder: string;
}

const SECTIONS: NoteSection[] = [
	{
		key: "cc",
		label: "Chief Complaint (CC)",
		placeholder: "อาการสำคัญที่นำผู้ป่วยมาพบแพทย์...",
	},
	{
		key: "hpi",
		label: "History of Present Illness (HPI)",
		placeholder:
			"ประวัติโรคปัจจุบัน รายละเอียดอาการ ระยะเวลา ความรุนแรง ปัจจัยที่ทำให้ดีขึ้น/แย่ลง...",
	},
	{
		key: "pmh",
		label: "Past Medical History (PMH)",
		placeholder: "โรคประจำตัว การผ่าตัดในอดีต การเข้าโรงพยาบาล...",
	},
	{
		key: "meds",
		label: "Medications & Allergies",
		placeholder: "ยาที่ใช้อยู่ปัจจุบัน ขนาดยา ประวัติแพ้ยา/อาหาร...",
	},
	{
		key: "fh",
		label: "Family & Social History",
		placeholder: "ประวัติครอบครัว พฤติกรรมสูบบุหรี่ ดื่มแอลกอฮอล์ อาชีพ...",
	},
	{
		key: "pe",
		label: "Physical Examination (PE)",
		placeholder:
			"ผลการตรวจร่างกาย General appearance, HEENT, Chest, Abdomen, Extremities, Neuro...",
	},
	{
		key: "assessment",
		label: "Assessment / Impression",
		placeholder: "การวินิจฉัยเบื้องต้น การวินิจฉัยแยกโรค...",
	},
	{
		key: "plan",
		label: "Plan",
		placeholder: "แผนการรักษา การสั่งยา การส่งตรวจเพิ่มเติม การนัดติดตาม คำแนะนำผู้ป่วย...",
	},
];

export function DoctorNoteTab() {
	const patient = useConsultationStore((s) => s.patient);
	const [notes, setNotes] = useState<Record<string, string>>({});
	const [saved, setSaved] = useState(false);

	const set = (key: string) => (e: React.ChangeEvent<HTMLTextAreaElement>) => {
		setNotes((prev) => ({ ...prev, [key]: e.target.value }));
		setSaved(false);
	};

	const handleSave = () => {
		setSaved(true);
		setTimeout(() => setSaved(false), 2000);
	};

	return (
		<div className="flex h-full flex-col overflow-y-auto">
			{/* Sticky header */}
			<div className="sticky top-0 z-10 flex items-center justify-between border-border border-b bg-background px-4 py-2">
				<div className="flex items-center gap-2">
					<ClipboardList className="h-4 w-4 text-muted-foreground" />
					<span className="font-semibold text-sm">บันทึกแพทย์</span>
					{patient && (
						<span className="text-muted-foreground text-xs">
							— {patient.name}
						</span>
					)}
				</div>
				<Button
					onClick={handleSave}
					size="sm"
					variant={saved ? "default" : "outline"}
				>
					<Save className="mr-1.5 h-3.5 w-3.5" />
					{saved ? "บันทึกแล้ว" : "บันทึก"}
				</Button>
			</div>

			{/* Note sections */}
			<div className="flex flex-col divide-y divide-border">
				{SECTIONS.map((section) => (
					<div className="px-4 py-4" key={section.key}>
						<p className="mb-2 font-semibold text-muted-foreground text-xs uppercase tracking-wide">
							{section.label}
						</p>
						<textarea
							className="w-full resize-none bg-transparent text-sm leading-relaxed placeholder:text-muted-foreground/50 focus:outline-none"
							onChange={set(section.key)}
							placeholder={section.placeholder}
							rows={5}
							value={notes[section.key] ?? ""}
						/>
					</div>
				))}
			</div>
		</div>
	);
}
