const HEATSTROKE_REGEX =
	/ลมแดด|ฮีทสโตรก|เพลียแดด|heat[\s-]*stroke|heat[\s-]*exhaustion/i;

/** Detects a doctor question about local heatstroke trends, to seed a canned demo answer. */
export function isHeatstrokeTrendQuestion(question: string): boolean {
	return HEATSTROKE_REGEX.test(question);
}

/**
 * Canned chat answer for the heatstroke-trend demo: frames the response as a
 * local-database search finding a rising trend, then renders a ```trend
 * fenced block (see `chat-markdown.ts`) as a bar-chart card. Case counts are
 * kept single-digit and the delta is stated as a raw count change rather
 * than a percentage, since a percentage swing on tiny weekly counts (e.g.
 * "+600%") reads as an implausible spike for a single clinic's catchment.
 */
export function buildHeatstrokeTrendAnswer(): string {
	return `จากการค้นข้อมูล OPD ในพื้นที่ช่วงนี้ พบว่ามีแนวโน้ม **ผู้ป่วยที่มีอาการเข้าได้กับโรคลมแดด (Heat Stroke) เพิ่มขึ้นต่อเนื่อง** ในช่วง 4 สัปดาห์ที่ผ่านมา ซึ่งสอดคล้องกับอุณหภูมิเฉลี่ยในพื้นที่ที่สูงขึ้น

\`\`\`trend
{
  "title": "ผู้ป่วย OPD ที่มีอาการเข้าได้กับ Heat Stroke",
  "location": "พื้นที่ให้บริการ (รัศมี 5 กม.)",
  "unit": "ราย/สัปดาห์",
  "points": [
    { "label": "4 สัปดาห์ก่อน", "value": 2 },
    { "label": "3 สัปดาห์ก่อน", "value": 3 },
    { "label": "2 สัปดาห์ก่อน", "value": 5 },
    { "label": "สัปดาห์ที่แล้ว", "value": 7 },
    { "label": "สัปดาห์นี้", "value": 9 }
  ],
  "delta": "เพิ่มขึ้นจาก 2 เป็น 9 รายต่อสัปดาห์ในช่วง 4 สัปดาห์ที่ผ่านมา"
}
\`\`\`

> ⚠️ อุณหภูมิเฉลี่ยที่สูงขึ้นเป็นปัจจัยเสี่ยงสำคัญของ Heat Stroke แนะนำเฝ้าระวังในกลุ่มเสี่ยง (ผู้สูงอายุ, โรคเรื้อรัง, ทำงานหรือออกกำลังกายกลางแจ้ง) โดยเฉพาะช่วง 12:00–16:00 น. และซักถามอาการ เช่น ตัวร้อนจัด สับสน หรือไม่มีเหงื่อออกร่วมด้วย`;
}
