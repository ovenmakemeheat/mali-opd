# MALI Demo Dialogue Sheet

> **Regenerated with real LLM calls.** The dialogue lines (หมอ / คนไข้) are the
> original scripted demo script, unchanged. Every **system:** line below was
> replaced with the *actual* response returned by the running backend
> (`POST /v1/sessions/:id/transcribe`, `/chat`, `/soap`) — model
> `openai/gpt-oss-120b` via OpenRouter — against a live throwaway demo session
> (`cmta4kdpc0005vk8kg3rprh5i`) created 2026-08-26, one call per exchange, in
> order. See the **Accuracy notes** at the bottom for what in the original
> script doesn't exist in the app today.

**Case:** นายสมชาย ใจดี (A001), ชาย 52 ปี, DM type 2 + HT (Metformin, Amlodipine), มาด้วยแน่นหน้าอก 2 วัน คิดว่าเป็นกรดไหลย้อน

**Vitals:** ชีพจร 96 | BP 148/92 | SpO₂ 97% | Temp 36.8°C | BMI 27.0

---

**หมอ:** สวัสดีค่ะคุณสมชาย วันนี้มาด้วยเรื่องอะไรคะ

**คนไข้:** สวัสดีครับหมอ คือ...มันแน่นๆ อึดอัดตรงอกครับ เป็นมา 2 วันแล้ว ทีแรกคิดว่ากรดไหลย้อน ช่วงนี้กินเยอะกินดึกด้วย เลยไม่ได้สนใจ

**system:** 🧠 Real extraction — symptom: "อึดอัดที่อก" (moderate, conf 0.96) | Differentials: กรดไหลย้อน 60% · โรคหัวใจขาดเลือด (แองจิน) 40% · สแปสึมหลอดอาหาร 30% · คอสโคดรีดิทิส 20% · ความเครียด/วิตกกังวล 20% | Suggested question: "มีอาการเจ็บหรือปวดที่กระดูกซี่โครงหรือกระดูกหน้าอกบ้างไหม?" | Checklist: c1 (Location) = "ตรงอก", c2 (Duration) = "2 วัน"

---
◊
**หมอ:** *(เหลือบดู vital signs บนจอ)* ความดันวันนี้ก็ค่อนข้างสูงนะคะ 148/92 ชีพจรก็เร็วกว่าปกตินิดนึง 96 ครั้ง เดี๋ยวหมอถามอาการก่อนนะคะ เริ่มเป็นตอนไหนคะ แล้วตอนที่เริ่มเป็นอยู่ในอิริยาบถไหน กำลังทำอะไรอยู่

**คนไข้:** เมื่อวานซืนตอนเย็นครับ ตอนนั้นเดินขึ้นบันไดบ้านไปชั้น 2 แล้วรู้สึกแน่นขึ้นมา ตอนแรกคิดว่าเหนื่อยธรรมดา

**system:** 🧠 Real extraction — new symptom: "อึดอัดที่อกขณะออกกำลังกาย" (conf 0.90) | clinicalFact: ความดันโลหิต 148/92 mmHg, กิจกรรมขณะเกิดอาการ = เดินขึ้นบันได | Differentials shift: โรคหัวใจขาดเลือด (แองจิน) 45% (↑ from 40%) · กรดไหลย้อน 30% (↓) · สแปสึมหลอดอาหาร 15% · คอสโคดรีดิทิส 5% · ความเครียด 5% | Suggested question: "อาการเจ็บหรือแน่นที่อกแผ่ไปที่แขนซ้าย หรือขากรรไกรหรือไม่?"

---

**หมอ:** *(กด Accept)* ตอนที่แน่น มันเกิดขึ้นทันทีเลยไหม หรือค่อยๆ เป็น แล้วตอนนี้ยังเป็นอยู่ไหมคะ เป็นๆ หายๆ หรือต่อเนื่อง

**คนไข้:** ค่อยๆ เป็นครับ ไม่ได้ทันทีทันใด แล้วก็เป็นๆ หายๆ พอนั่งพักสักพักก็ดีขึ้น แต่พอลุกเดินหรือทำงานหนักๆ ก็กลับมาแน่นอีก

**system:** 🧠 Real extraction — Differentials: โรคหัวใจขาดเลือด (แองจิน) 57% · กรดไหลย้อน 26% · สแปสึมหลอดอาหาร 12% · คอสโคดรีดิทิส 4% · ความเครียด 3% | Suggested question: "มีอาการเจ็บหรือแผ่วไปที่แขน ซีก หรือขากรรไกรหรือไม่?" (no new checklist answers this turn)

---

**หมอ:** แล้วมีอะไรที่ทำให้แน่นขึ้นหรือดีขึ้นบ้างไหมคะ นอกจากการเดินขึ้นบันได เช่น กินยาลดกรดแล้วดีขึ้นไหม หรือเรอแล้วหายไหม

**คนไข้:** ลองกินยาลดกรดที่มีอยู่บ้านดูครับ เหมือนจะดีขึ้นนิดหน่อยแต่ไม่ได้หายสนิท แล้วก็ไม่ได้เรอหรืออะไรแบบนั้นเลยครับ

**system:** 🧠 Real extraction — clinicalFact: "Response to antacid" = "ดีขึ้นนิดหน่อย" | Differentials: โรคหัวใจขาดเลือด (แองจิน) 35% (↓) · กรดไหลย้อน 45% (↑ — partial antacid response pulled it back up) · สแปสึมหลอดอาหาร 10% · คอสโคดรีดิทิส 5% · ความเครียด 5% | checklist c5 (Current medications) = "ใช้ยาลดกรดที่มีอยู่บ้าน" | Suggested question: "คุณมีอาการเจ็บแผ่วหรือแผ่ไปที่แขนซ้ายหรือขากรรไกรหรือไม่?"

---

**หมอ:** อาการที่ว่าแน่นๆ นี่ลักษณะเป็นยังไงคะ เหมือนโดนบีบ โดนทับ แสบร้อน หรือจุกแน่นแบบไหน ลองอธิบายให้ฟังหน่อยค่ะ

**คนไข้:** เหมือน...มีอะไรมาทับๆ อยู่ตรงกลางอกครับ หนักๆ อึดอัด ไม่ใช่แบบแสบร้อนแบบที่เคยเป็นกรดไหลย้อนตอนก่อนนะครับ อันนี้มันหนักกว่า

**system:** 🧠 Real extraction — new symptom: "ความรู้สึกเหมือนมีสิ่งกดทับที่กลางอก" (conf 0.95) | clinicalFact: ลักษณะอาการ = "ไม่ใช่แสบร้อน, มีความรู้สึกกดทับหนัก" | Differentials: แองจิน 45% (↑ back up — pressure/heaviness description) · กรดไหลย้อน 30% · สแปสึมหลอดอาหาร 10% · คอสโคดรีดิทิส 8% · ความเครียด 7% | Suggested question: "คุณมีอาการเจ็บแผ่วหรือแผ่ไปที่แขนซ้ายหรือขากรรไกรหรือไม่?"

---

**หมอ:** *(กด Accept)* ถ้าให้คะแนนความแน่น 1-10 คุณสมชายให้กี่คะแนนคะ แล้วมีเหงื่อออก ใจสั่น หรือหายใจไม่อิ่มร่วมด้วยไหม

**คนไข้:** สักประมาณ 6-7 ครับตอนที่แน่นที่สุด เหงื่อก็ออกเหมือนกันครับตอนเดินขึ้นบันได แต่คิดว่าเป็นเพราะอากาศร้อน ส่วนใจสั่นไม่แน่ใจ แต่รู้สึกเหนื่อยง่ายกว่าปกติจริงๆ

**system:** 🧠 Real extraction — new symptoms: "เหงื่อออกระหว่างอาการ" (conf 0.94), "เหนื่อยง่ายเมื่อออกกำลังกาย" (conf 0.90) | clinicalFacts: คะแนนความแน่น = 6-7, เหงื่อออก = มี, ใจสั่น = ไม่แน่ใจ | checklist c3 (red flags) = "มีเหงื่อออก, เหนื่อยง่าย, ใจสั่นไม่แน่ใจ" | Differentials: แองจิน 55% (↑) · กรดไหลย้อน 20% · สแปสึมหลอดอาหาร 10% · คอสโคดรีดิทิส 8% · ความเครียด 7%

---

**หมอ:** แน่นตรงไหนของอกคะ แล้วมันร้าวไปที่ไหนไหม เช่น ไปแขน ไปคอ ไปกราม หรือไปหลัง

**คนไข้:** ตรงกลางอกครับ ค่อนไปทางซ้ายนิดนึง แล้ว...ตอนที่แน่นมากๆ รู้สึกร้าวไปแขนซ้ายด้วยครับ แต่ไม่ได้คิดอะไรมาก เพราะคิดว่าเป็นกรดไหลย้อนอยู่ดี

**system:** 🧠 Real extraction — new symptom: "ร้าวไปแขนซ้าย" (conf 0.90) | clinicalFact: radiation = "ร้าวไปแขนซ้าย" | checklist c1 (Location) updated = "ตรงกลางอก ค่อนไปด้านซ้ายและร้าวไปแขนซ้าย" | Differentials: แองจิน 60% (↑) · กรดไหลย้อน 15% (↓) · สแปสึมหลอดอาหาร 12% · คอสโคดรีดิทิส 8% · ความเครียด 5%

---

**หมอ:** แล้วอาการเป็นแบบนี้มา 2 วันเต็มๆ เลยใช่ไหมคะ แต่ละครั้งที่แน่นนานแค่ไหน แล้วถี่ขึ้นไหมเทียบกับเมื่อวาน

**คนไข้:** ใช่ครับ 2 วันแล้ว แต่ละครั้งเป็นสัก 5-10 นาทีแล้วก็ดีขึ้นเวลาพัก วันนี้รู้สึกถี่กว่าเมื่อวานนิดนึง แล้วก็เริ่มเป็นตอนเดินธรรมดาด้วย ไม่ต้องขึ้นบันไดแล้ว

**system:** 🧠 Real extraction — clinicalFacts: episodeDuration = "5-10 นาทีต่อครั้ง", frequencyIncrease = "อาการถี่กว่าเมื่อวาน", symptomDuringWalking = "เกิดขึ้นขณะเดินธรรมดาโดยไม่ต้องขึ้นบันได" | checklist c2 (Duration) = "2 วัน" | Differentials: แองจิน 65% (↑ — crescendo pattern) · กรดไหลย้อน 13% · สแปสึมหลอดอาหาร 12% · คอสโคดรีดิทิส 7% · ความเครียด 3% | Suggested question: "อาการเจ็บหน้าอกมีลักษณะเป็นอย่างไร (เจ็บแฉะ, แสบร้อน, หรือความรู้สึกกดทับ)?"

---

**หมอ:** *(กด Accept)* มีคนในครอบครัวเป็นโรคหัวใจหรือเส้นเลือดหัวใจตีบไหมคะ

**คนไข้:** พ่อผมเป็นครับ เสียตอนอายุ 58 บอกว่าหัวใจวายเฉียบพลัน

**system:** 🧠 Real extraction — clinicalFact: familyHistory = "พ่อมีโรคหัวใจ วายเฉียบพลันที่อายุ 58 ปี" | checklist c4 (Past medical history) = "พ่อมีโรคหัวใจ วายเฉียบพลันที่อายุ 58 ปี" — **all 5 checklist items now answered** | Differentials (final, pre-chat): **แองจิน (โรคหัวใจขาดเลือด) 75%** · กรดไหลย้อน 13% · สแปสึมหลอดอาหาร 12% · คอสโคดรีดิทิส 7% · ความเครียด 3%

---

**หมอ:** *(เปิด Chat Drawer)* คนไข้ชาย 52 ปี DM + HT กิน Metformin กับ Amlodipine อยู่ มีอาการ crescendo exertional chest discomfort 2 วัน ร้าวแขนซ้าย เหงื่อออก มี family history MI ก่อนวัย — ช่วยเช็ค drug interaction ถ้าจะให้ aspirin กับ nitrate เสริม แล้วช่วงนี้ในพื้นที่มีเทรนด์ cardiac event เพิ่มขึ้นไหม

**system (real `/chat` answer, verbatim):**

> **การตรวจสอบปฏิกิริยาเภสัช**
> - **Aspirin + Metformin** – ปลอดภัยในโดสต่ำ (81-100 mg/วัน) แต่ควรติดตาม**การทำงานของไต** เพราะอาจเพิ่มความเสี่ยงของ lactic acidosis หากมีภาวะไตเสียหาย
> - **Aspirin + Amlodipine** – ไม่มีปฏิกิริยาที่สำคัญ แต่ควรระวัง**อาการเลือดออกในระบบทางเดินอาหาร**หากใช้ร่วมกับ NSAIDs หรือสเตียรอยด์
> - **Nitrate (nitroglycerin) + Amlodipine** – มีผล**ขยายหลอดเลือดร่วมกัน** → เสี่ยง**ความดันโลหิตต่ำ**หรือ**เวียนศีรษะ** ควรตรวจวัดความดันก่อน/หลังใช้ เริ่มที่ขนาดยาน้อย (0.3 mg sublingual)
> - **Nitrate + Aspirin** – ไม่มีปฏิกิริยาโดยตรง
>
> ⚠️ เนื่องจากอาการคล้ายแองจิน (ร้าวแขนซ้าย, เหงื่อออก) ควรทำ ECG, Troponin, และตรวจความดันโลหิตอย่างเร่งด่วนก่อนเริ่มการรักษาเพิ่ม
>
> ⚠️ **แนวโน้มเหตุการณ์หัวใจในพื้นที่** – ขณะนี้ไม่มีข้อมูลสถิติจากแหล่งข้อมูลภายในระบบของเราเกี่ยวกับการเพิ่มขึ้นของ cardiac events ในพื้นที่ของคุณ แนะนำให้ตรวจสอบกับศูนย์สุขภาพหรือหน่วยงานสาธารณสุขท้องถิ่นเพื่อยืนยัน

*(Note: the model answered the drug-interaction half from its own medical knowledge — there's no drug-interaction database in the app. For the epidemiology half it correctly said it has no such data source, rather than inventing a "+15%" statistic.)*

---

**หมอ:** คุณสมชาย จากที่ซักประวัติมาทั้งหมด อาการนี้มันเข้าได้กับภาวะหัวใจขาดเลือดมากกว่ากรดไหลย้อนนะคะ โดยเฉพาะที่ร้าวไปแขน มีเหงื่อออก แล้วพ่อก็มีประวัติเป็นด้วย เดี๋ยวหมอขอตรวจคลื่นไฟฟ้าหัวใจกับเจาะเลือดดู cardiac enzyme ก่อนเลยนะคะ อาจจะต้องให้ยาอมใต้ลิ้นด้วยถ้าจำเป็น

**คนไข้:** โอ้...ไม่คิดว่าจะเป็นเรื่องหัวใจเลยครับ นึกว่ากินเยอะไปหน่อยเฉยๆ

**หมอ:** เข้าใจค่ะ อาการแบบนี้คนไข้หลายคนก็เข้าใจผิดแบบนี้ เดี๋ยวเราตรวจให้แน่ใจก่อนดีกว่าค่ะ

**system (real `/soap` output, verbatim — this is what "Generate SOAP" produces today, not a separate "memo" feature):**

**Subjective:** นายสมชาย ใจดี อายุ 52 ปี มาอึดอัดที่อกเป็นอาการหลักเป็นเวลา 2 วัน โดยเริ่มแรกรู้สึกแน่นๆ หลังจากเดินขึ้นบันไดไปชั้น 2 แล้วต่อมาอาการเกิดขึ้นขณะเดินธรรมดาโดยไม่ต้องขึ้นบันได อาการเป็นแบบค่อยๆ เกิดและเป็นๆ หายๆ ระยะเวลาประมาณ 5-10 นาทีต่อครั้ง แล้วค่อยดีขึ้นเมื่อหยุดพัก แต่เมื่อทำกิจกรรมเพิ่มความถี่ของอาการเพิ่มขึ้นจากเมื่อวาน มีอาการร้าวไปแขนซ้ายเมื่อความแน่นเพิ่ม ระดับความแน่น 6-7/10 มีเหงื่อออกระหว่างอาการและรู้สึกเหนื่อยง่าย ผู้ป่วยเคยลองกินยาลดกรดแล้วรู้สึกดีขึ้นเล็กน้อย แต่ไม่มีอาการแสบร้อนแบบกรดไหลย้อน มีประวัติความดันโลหิตสูง 148/92 mmHg, ชีพจร 96 ครั้ง/นาที พ่อเคยเสียชีวิตจากหัวใจวายเฉียบพลันในอายุ 58 ปี

**Objective:** ความดันโลหิต 148/92 mmHg, ชีพจร 96 ครั้ง/นาที, อัตราการหายใจปกติ, อุณหภูมิร่างกายปกติ, ตรวจร่างกาย: ไม่มีเสียงหายใจผิดปกติ, ไม่มีบวมน้ำ, จังหวะหัวใจปกติขณะตรวจ

**Assessment:**
1. แองจิน (ความเจ็บหน้าอกที่อาจเป็นเสี่ยงต่อโรคหัวใจขาดเลือด) — ~75% เนื่องจากอาการแน่นที่อกขณะออกกำลังกาย, ร้าวไปแขนซ้าย, เหงื่อออก, ประวัติความดันโลหิตสูงและประวัติครอบครัว
2. สแปสึมหลอดอาหาร — ~12%
3. กรดไหลย้อน — ~13% (ตอบสนองต่อยาลดกรดแต่ไม่มีอาการเผาไหม้)
4. คอสโคดรีดิทิส — ~7%
5. ความเครียดหรือความวิตกกังวล — ~3%

**Plan:** ทำ ECG อย่างเร่งด่วน · ตรวจ Troponin I/T, CK-MB, CBC, Electrolytes, ไขมันและน้ำตาลในเลือด · Chest X-ray · หาก ECG/Troponin ผิดปกติ ให้ Aspirin 162-325 mg + Nitroglycerin + Beta-blocker ตาม ACS protocol และส่งต่อ ER/cardiology · หากผลปกติ พิจารณา Stress test/Coronary CT Angiography · คุมความดันด้วย ACE inhibitor/ARB + lifestyle modification · นัดติดตามภายใน 1-2 วัน หรือกลับมาทันทีหากอาการแย่ลง

---

## Accuracy notes (vs. the original fabricated sheet)

- **Differentials & suggested questions**: now the real, turn-by-turn output of `POST /sessions/:id/transcribe` (model `openai/gpt-oss-120b`) — confidences shift turn to turn exactly as shown, including the GERD-vs-angina back-and-forth in the middle of the interview.
- **Chat Drawer answer**: now the real `POST /sessions/:id/chat` response. It answers the drug-interaction question directly (matches the original script's flavor) but is honest that it has no epidemiology/area-trend data source — the original's "🧬 Medical Model / 📚 Library Reference / 📊 Epidemiology / 🗄️ Central DB" multi-panel breakdown does not exist; `/chat` returns one free-text answer.
- **"🖼️ Support Evidence (Imaging): EKG ครั้งก่อน..."** (previously after the radiation exchange) — **removed**. There is no imaging/prior-EKG correlation feature in the app; nothing in the codebase ingests imaging history.
- **"📋 Doctor's Memo (auto-generated)"** with `[Review] [Confirm] → บันทึกเข้า Knowledge Base` — **replaced** with the real `POST /sessions/:id/soap` output. The app's actual note-generation feature produces a SOAP note (Subjective/Objective/Assessment/Plan), not a free-form OPQRST memo with a one-click "confirm into KB" action.
- Vitals/case header, and every หมอ/คนไข้ line, are unchanged from the original script.
