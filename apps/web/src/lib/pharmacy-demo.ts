const PHARMACY_REGEX = /ร้านยา|เภสัชกรรม|มีในคลัง|คลังยา|pharmacy|stock.*(ยา|drug)/i;

/** Detects a doctor question about drug availability/stock, to seed a canned demo answer. */
export function isPharmacyQuestion(question: string): boolean {
	return PHARMACY_REGEX.test(question);
}

/**
 * Canned chat answer for the pharmacy-availability demo: frames the response
 * as a nearby-pharmacy stock check, then renders a ```pharmacy fenced block
 * (see chat-markdown.ts) as a per-drug status list. Mixes stock states
 * (good/low/out) across two locations rather than a uniform "all in stock"
 * answer, since a real availability check would surface exactly this kind of
 * mixed picture for an urgent med like NTG.
 */
export function buildPharmacyAnswer(): string {
	return `เช็คความพร้อมของยาที่เกี่ยวข้องให้แล้ว:

\`\`\`pharmacy
{
  "title": "ความพร้อมของยา",
  "items": [
    {
      "drug": "Nitroglycerin SL 0.3 mg",
      "status": "low",
      "pharmacy": "ร้านยาเครือ รพ. ชั้น 1",
      "distance": "40 ม.",
      "updatedAt": "12 นาทีที่แล้ว"
    },
    {
      "drug": "Aspirin 81 mg",
      "status": "good",
      "pharmacy": "ร้านยาเครือ รพ. ชั้น 1",
      "distance": "40 ม.",
      "updatedAt": "12 นาทีที่แล้ว"
    },
    {
      "drug": "Nitroglycerin SL 0.3 mg",
      "status": "out",
      "pharmacy": "ร้านยาบุญเติม สาขาห้วยขวาง",
      "distance": "650 ม.",
      "updatedAt": "1 ชม.ที่แล้ว"
    }
  ]
}
\`\`\`

> NTG ที่คลังใน รพ. เหลือน้อย แนะนำสำรองจากร้านใกล้เคียงหรือเตรียมทางเลือกอื่นหากจำเป็นต้องให้ต่อเนื่อง`;
}
