const HOSPITAL_DB_REGEX =
	/ประวัติ.*(รพ\.?\s*อื่น|โรงพยาบาลอื่น)|ฐานข้อมูล(กลาง|โรงพยาบาล)|central[\s-]*(hospital[\s-]*)?db|cross[\s-]*hospital/i;

/** Detects a doctor question about cross-hospital patient history, to seed a canned demo answer. */
export function isHospitalDbQuestion(question: string): boolean {
	return HOSPITAL_DB_REGEX.test(question);
}

/**
 * Canned chat answer for the central-hospital-DB demo: frames the response
 * as a cross-hospital record lookup, then renders a ```hospital-db fenced
 * block (see chat-markdown.ts) as a record list. Kept to two records, each
 * carrying a hospital name and a match-confidence, since an unlabeled record
 * list would read as unverified — same honesty stance as heatstroke-trend.ts.
 */
export function buildHospitalDbAnswer(): string {
	return `ค้นข้อมูลข้ามเครือข่ายโรงพยาบาลให้แล้ว พบประวัติที่เกี่ยวข้อง 2 รายการ:

\`\`\`hospital-db
{
  "title": "ผลค้นข้อมูลโรงพยาบาลกลาง",
  "records": [
    {
      "hospital": "รพ.ราชวิถี",
      "date": "14 ก.พ. 2568",
      "finding": "Exercise stress test — ผลลบ (negative for ischemia)",
      "matchConfidence": 0.98
    },
    {
      "hospital": "รพ.รามาธิบดี",
      "date": "3 ส.ค. 2566",
      "finding": "Lipid profile — LDL 168 mg/dL (สูง)",
      "matchConfidence": 0.95
    }
  ],
  "lastSyncedAt": "2 ชม.ที่แล้ว",
  "networkSize": 3
}
\`\`\`

> ผลตรวจ stress test ก่อนหน้าเป็นลบ แต่มีระยะห่างเกือบ 2 ปี ควรพิจารณาความเสี่ยงปัจจุบันแยกต่างหาก ไม่ใช้แทนการประเมินฉุกเฉินวันนี้`;
}
