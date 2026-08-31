const TREND_KEYWORD_REGEX = /เทรนด์|แนวโน้ม|trend/i;
const AREA_KEYWORD_REGEX = /พื้นที่|เขต|กรุงเทพ|cardiac[\s-]*event|หัวใจ.*เพิ่ม|area/i;

/** Detects a doctor question about local-area cardiac/ACS trends, to seed a canned demo answer. */
export function isGeoTrendQuestion(question: string): boolean {
	return (
		TREND_KEYWORD_REGEX.test(question) && AREA_KEYWORD_REGEX.test(question)
	);
}

/**
 * Canned chat answer for the geo-trend demo: frames the response as a local
 * OPD-network search, then renders a ```geo-trend fenced block (see
 * chat-markdown.ts) as a bar chart plus a nearby-district comparison. Case
 * counts and the raw-count delta mirror the heatstroke-trend demo's
 * plausibility reasoning (see heatstroke-trend.ts) — a single-clinic
 * catchment shouldn't read as an implausible spike.
 */
export function buildGeoTrendAnswer(): string {
	return `จากการค้นข้อมูล OPD ในเครือข่ายพื้นที่ พบว่ามีแนวโน้ม **ผู้ป่วยที่มีอาการเข้าได้กับภาวะหัวใจขาดเลือดเฉียบพลัน (ACS)** เพิ่มขึ้นต่อเนื่องในช่วง 4 สัปดาห์ที่ผ่านมา โดยเฉพาะในเขตที่คนไข้พักอาศัย

\`\`\`geo-trend
{
  "title": "เคสอาการคล้าย ACS ในเขตห้วยขวาง (รัศมี 5 กม.)",
  "district": "เขตห้วยขวาง, กรุงเทพฯ",
  "unit": "ราย/สัปดาห์",
  "points": [
    { "label": "4 สัปดาห์ก่อน", "value": 2 },
    { "label": "3 สัปดาห์ก่อน", "value": 3 },
    { "label": "2 สัปดาห์ก่อน", "value": 5 },
    { "label": "สัปดาห์ที่แล้ว", "value": 7 },
    { "label": "สัปดาห์นี้", "value": 9 }
  ],
  "nearbyDistricts": [
    { "name": "ห้วยขวาง", "value": 9 },
    { "name": "ดินแดง", "value": 6 },
    { "name": "วัฒนา", "value": 4 }
  ],
  "delta": "เพิ่มขึ้นจาก 2 เป็น 9 รายต่อสัปดาห์ในช่วง 4 สัปดาห์ที่ผ่านมา"
}
\`\`\`

> ⚠️ แนวโน้มนี้เป็นข้อมูลระดับ OPD ในเครือข่าย ไม่ใช่การวินิจฉัยของผู้ป่วยรายนี้ แนะนำพิจารณาร่วมกับปัจจัยเสี่ยงส่วนบุคคลของคนไข้`;
}
