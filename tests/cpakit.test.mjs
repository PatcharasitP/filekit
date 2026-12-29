// เทสสมองของหน้า CPA Draft Contract (draftcontract-cpa/cpakit.js) รันด้วย node tests/cpakit.test.mjs
// ข้อมูลสมมติชุดเดียวกับ tools/build_cpa_samples.py แต่สร้างในหน่วยความจำ คำตอบนับด้วยมือจากเคสที่ใส่ตั้งใจ
import * as K from "../draftcontract-cpa/cpakit.js";
import * as PV from "../draftcontract-cpa/pivot.js";

let pass = 0; const F = [];
const ck = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : F.push(`${name}\n      ได้    : ${JSON.stringify(got)}\n      ควรได้ : ${JSON.stringify(want)}`);
  console.log(`  ${ok ? "✅" : "❌"} ${name}`);
};
const need = (fn) => typeof K[fn] === "function" ? K[fn] : () => { throw new Error(`ยังไม่มี ${fn}`); };
const run = (name, f) => { try { f(); } catch (e) { F.push(`${name}: ${e.message}`); console.log(`  ❌ ${name}: ${e.message}`); } };

const code = (p, n) => `ZZX${p}${String(n).padStart(3, "0")}-2026-C001-0001`;
const TASK_HEAD = ["Contract Code", "Location Id", "Start Date"];
// ไฟล์รุ่นเก่ายังมี Remark CPA (พี่ปอนด์สั่งเอาออก 04/12/2026) ระบบต้องอ่านได้แต่ไม่ส่งต่อ ; งานที่ทำแล้วดูจาก Status CPA
const DRAFT_HEAD = ["Contract Code", "Location Id", "Start Date", "Task status", "Date Assign", "Assign", "Remark CPA", "Status CPA"];
const st = (r) => (r == null ? null : /back/i.test(r) ? "Back to Draft" : "Done");
const d = (y, m, dd) => new Date(y, m - 1, dd);

const tasks = [1, 2, 3, 4, 5, 6].map((n) => code("A", n)).concat([code("B", 1), code("B", 2), code("L", 1), code("N", 1), code("N", 2), code("N", 3)]);
const task = { header: TASK_HEAD, rows: tasks.map((c, i) => [c === code("A", 3) ? c.toLowerCase() + "  " : c, c.slice(0, 7), d(2026, 3, 1 + i)]) };
const ASSIGN = { 1: "ปีม", 2: "กิ๊ก", 3: "ปีม", 4: "กิ๊ก", 5: "น้อง", 6: "ปีม" };
const dr = (c, a, r, da) => [c, c ? c.slice(0, 7) : "ZZXBLANK", d(2026, 3, 1), "Approved", da, a, r, st(r)];
const draftRows = [];
for (let n = 1; n <= 6; n++) {
  if (n === 4) draftRows.push(dr(code("A", 4), null, null, null));
  draftRows.push(dr(code("A", n), ASSIGN[n], n === 2 ? "Done 02/12/26" : null, d(2026, 12, 1)));
}
draftRows.push(dr(code("B", 1), null, null, null), dr(code("B", 2), "  ", null, null));
for (let n = 1; n <= 3; n++) draftRows.push(dr(code("D", n), "กิ๊ก", "done 01/12/26", d(2026, 11, 28)));
draftRows.push(dr(null, null, null, null));
const draft = { name: "Draft", header: DRAFT_HEAD, rows: draftRows };
const history = { name: "History", header: [...DRAFT_HEAD, "Moved Out Date"], rows: [
  [...dr(code("L", 1), "น้อง", "Back to draft 2nd", d(2026, 11, 1)), d(2026, 11, 20)],
  [...dr(code("Q", 1), "ปีม", "done 10/11/26", d(2026, 11, 1)), d(2026, 11, 20)],
] };
const TODAY = d(2026, 12, 3);

console.log("\n━━ ① เลือกชีตต้นทาง ━━");
run("pickSources", () => {
  const ps = need("pickSources");
  ck("ชีต Draft กับ History", ps([draft, history]).draft.name + "|" + ps([draft, history]).history.name, "Draft|History");
  ck("ชีตชื่อ LOG ก็นับเป็นประวัติ", ps([draft, { ...history, name: "LOG" }]).history.name, "LOG");
  ck("ไม่มีชีตชื่อ Draft ใช้ชีตแรกที่ไม่ใช่ประวัติ", ps([{ ...draft, name: "Sheet1" }]).draft.name, "Sheet1");
  ck("ไม่มีประวัติ = null", ps([draft]).history, null);
});

console.log("\n━━ ② ชนคีย์ไฟล์แรกของงาน (ไม่มีชีต History) ━━");
run("plan แรก", () => {
  const p = need("plan")({ task, draft, history: null, today: TODAY });
  ck("หัวชีต Draft = taskList + 4 คอลัมน์ ไม่มี Remark CPA แล้ว (พี่ปอนด์สั่งเอาออก 04/12/2026)", p.draftHeader, [...TASK_HEAD, "Assign", "Date Assign", "Status CPA", "Submit Date CPA"]);
  ck("จำนวนแถว Draft เท่า taskList", p.draftRows.length, 12);
  ck("สถานะ 12 แถว", p.status, ["found", "found", "found", "found", "found", "found", "noassign", "noassign", "new", "new", "new", "new"]);
  ck("A002 ได้ Assign Date Assign และ Status CPA เดิม", p.draftRows[1].slice(3), ["กิ๊ก", d(2026, 12, 1), "Done", null]);
  ck("A003 คีย์ตัวเล็กมีเว้นวรรคท้ายยังเจอ", p.draftRows[2][3], "ปีม");
  ck("A004 ซ้ำสองแถว เลือกแถวที่มี Assign", p.draftRows[3][3], "กิ๊ก");
  ck("คีย์ใน taskList คงค่าเดิมตามไฟล์ ไม่ถูกแปลง", p.draftRows[2][0], code("A", 3).toLowerCase() + "  ");
  ck("แถวใหม่ Assign ว่างก่อนแบ่ง", p.draftRows[11].slice(3), [null, null, null, null]);
  ck("ค่าเริ่มต้นแบ่งเฉพาะแถวใหม่ (งานเดิมที่ Assign ว่างคงว่างตามประวัติ พี่เคาะ 03/12/2026)", p.toAssign, [8, 9, 10, 11]);
  ck("สถิติ", p.stats, { task: 12, found: 6, noassign: 2, new: 4, moved: 3, keptHistory: 0, returned: 0, dupKeys: 1, blankTaskKeys: 0, skippedBlankDraft: 1, dupHistory: 0 });
  // ‼️ 05/12/2026 พี่ปอนด์: History ตาม taskList ห้ามตั้งชื่อคอลัมน์เอง (เดิมรวมหัวทุกชีต คอลัมน์เก่าโผล่ในไฟล์ผล)
  // เรียงแบบ Template เหมือนไฟล์ที่เขียนออก วันถัดไปหัวตรงกันพอดี ไม่ต้องคัดลอก History ล้านแถว
  ck("หัวชีต History = คอลัมน์ชีต Draft ของไฟล์ผล (taskList + คอลัมน์ทีม) เรียงแบบ Template + Moved Out Date + Moved Out Round", p.historyHeader, ["Contract Code", "Assign", "Status CPA", "Submit Date CPA", "Location Id", "Start Date", "Date Assign", "Moved Out Date", "Moved Out Round"]);
  ck("ออกจาก Draft ครั้งแรก รอบ = 1", p.historyRows.map((r) => r[8]), [1, 1, 1]);
  const HX = (n) => p.historyHeader.indexOf(n);
  ck("History = D001..D003 พร้อมค่าเดิมและวันที่วันนี้", p.historyRows.map((r) => [r[0], r[HX("Assign")], r[HX("Status CPA")], r[HX("Moved Out Date")]]),
    [1, 2, 3].map((n) => [code("D", n), "กิ๊ก", "Done", TODAY]));
  ck("รายชื่อจาก Assign เรียงตามจำนวนงาน", p.names, [{ name: "กิ๊ก", count: 5 }, { name: "ปีม", count: 3 }, { name: "น้อง", count: 1 }]);
});

run("plan เปิดตัวเลือกแบ่งงานเดิมที่ยังไม่มีคนรับด้วย", () => {
  const p = need("plan")({ task, draft, history: null, today: TODAY, assignBlank: true });
  ck("ต้องแบ่ง = noassign 2 + new 4", p.toAssign, [6, 7, 8, 9, 10, 11]);
});

run("Status CPA กับ Submit Date CPA ในไฟล์เดิมติดมาด้วย ไม่หายรอบถัดไป", () => {
  const H2 = [...DRAFT_HEAD, "Submit Date CPA"];
  const dS = { name: "Draft", header: H2, rows: [[...dr(code("A", 1), "ปีม", "Done", d(2026, 12, 1)), d(2026, 12, 2)]] };
  const tA = { header: TASK_HEAD, rows: [[code("A", 1), "ZZXA001", d(2026, 3, 1)]] };
  const pS = need("plan")({ task: tA, draft: dS, history: null, today: TODAY });
  ck("ค่าสองคอลัมน์ติดมา", pS.draftRows[0].slice(5), ["Done", d(2026, 12, 2)]);
});

run("ข้อมูลรูปสรุปของวัน (พี่ปอนด์ขอ 04/12/2026 เก็บรูปวันที่ชนไฟล์)", () => {
  const dR = { name: "Draft", header: DRAFT_HEAD, rows: [dr(code("A", 1), "ปีม", "Done", d(2026, 12, 1)), dr(code("A", 2), "ปีม", null, d(2026, 12, 1)), dr(code("D", 1), "กิ๊ก", "Done", d(2026, 11, 1))] };
  const tR = { header: TASK_HEAD, rows: [[code("A", 1), "ZZXA001", d(2026, 3, 1)], [code("A", 2), "ZZXA002", d(2026, 3, 1)], [code("N", 1), "ZZXN001", d(2026, 3, 1)]] };
  const pR = need("plan")({ task: tR, draft: dR, history: null, today: TODAY });
  const rR = need("assign")(pR, ["กิ๊ก"], 1);
  const rep = need("dayReport")(pR, rR.rows);
  ck("วันที่ของรูป", rep.date, TODAY);
  ck("ตัวเลขการ์ดเท่าหน้าเว็บ", rep.cards, { task: 3, new: 1, old: 2, done: 1, pending: 2 });
  ck("แถวใน History", rep.history, 1);
  ck("รายคน งานใหม่วันนี้ งานทั้งหมด ยังไม่ทำ", rep.people.map(({ name, new: n, total, pending }) => ({ name, new: n, total, pending })), [{ name: "ปีม", new: 0, total: 2, pending: 1 }, { name: "กิ๊ก", new: 1, total: 1, pending: 1 }]);
});

run("งานค้างรายคนแยกวันส่ง Draft (ฟ้าเสนอ 04/12/2026 รายละเอียดอยู่ใน PivotTable หน้าเว็บกดชื่อกางดู รูปบอกค้างเก่าสุด)", () => {
  const SD = "Submit Date to Draft";
  const TH = ["Contract Code", "Location Id", SD];
  const tS = { header: TH, rows: [[code("A", 1), "ZZXA001", new Date(2026, 11, 2, 15, 30)], [code("A", 2), "ZZXA002", d(2026, 12, 1)], [code("A", 3), "ZZXA003", d(2026, 12, 2)], [code("B", 1), "ZZXB001", null], [code("B", 2), "ZZXB002", d(2026, 11, 20)]] };
  const DH = ["Contract Code", "Location Id", SD, "Date Assign", "Assign", "Status CPA"];
  const dS = { name: "Draft", header: DH, rows: [[code("A", 1), "ZZXA001", d(2026, 12, 2), d(2026, 12, 1), "ปีม", null], [code("A", 2), "ZZXA002", d(2026, 12, 1), d(2026, 12, 1), "ปีม", "   "], [code("A", 3), "ZZXA003", d(2026, 12, 2), d(2026, 12, 1), "ปีม", null], [code("B", 1), "ZZXB001", null, d(2026, 12, 1), "กิ๊ก", null], [code("B", 2), "ZZXB002", d(2026, 11, 20), d(2026, 12, 1), "กิ๊ก", "Done"]] };
  const pS = need("plan")({ task: tS, draft: dS, history: null, today: TODAY });
  const rep = need("dayReport")(pS, pS.draftRows);
  const by = Object.fromEntries(rep.people.map((o) => [o.name, o]));
  ck("ค้างของปีมแยกวัน เวลาในวันเดียวกันรวมเป็นวันเดียว เรียงวันเก่าก่อน", by["ปีม"].days.map((x) => [x.day && x.day.getTime(), x.n]), [[d(2026, 12, 1).getTime(), 1], [d(2026, 12, 2).getTime(), 2]]);
  ck("ค้างเก่าสุดของปีม", by["ปีม"].oldest && by["ปีม"].oldest.getTime(), d(2026, 12, 1).getTime());
  ck("งานที่ทำแล้วไม่นับ งานไม่มีวันส่ง Draft อยู่ท้าย", by["กิ๊ก"].days.map((x) => [x.day, x.n]), [[null, 1]]);
  ck("ไม่มีวันที่เลยค้างเก่าสุดเป็นว่าง", by["กิ๊ก"].oldest, null);
  ck("ยอดแยกวันรวมเท่ายังไม่ทำทุกคน", rep.people.every((o) => o.days.reduce((a, x) => a + x.n, 0) === o.pending), true);
  // พี่ปอนด์ 04/12/2026 "งานรายคนควรขึ้น 10" รายชื่อแบ่งงาน 10 คน แต่คนที่ 0 งานหายจากงานรายคน
  const rZ = need("dayReport")(pS, pS.draftRows, ["ปีม", "กิ๊ก", "ว่าง"]);
  ck("คนในรายชื่อที่ไม่มีงานเลยยังขึ้นในงานรายคน เป็นศูนย์ อยู่ท้าย", rZ.people.map((o) => [o.name, o.total, o.pending, o.days.length, o.oldest]), [["ปีม", 3, 3, 2, d(2026, 12, 1)], ["กิ๊ก", 2, 1, 1, null], ["ว่าง", 0, 0, 0, null]]);
  ck("ไม่ส่งรายชื่อ ผลเหมือนเดิม", need("dayReport")(pS, pS.draftRows).people.map((o) => o.name), ["ปีม", "กิ๊ก"]);
  const pN = need("plan")({ task: { header: TASK_HEAD, rows: [[code("A", 1), "ZZXA001", d(2026, 3, 1)]] }, draft: { name: "Draft", header: DRAFT_HEAD, rows: [dr(code("A", 1), "ปีม", null, d(2026, 12, 1))] }, history: null, today: TODAY });
  const rN = need("dayReport")(pN, pN.draftRows);
  ck("ไม่มีคอลัมน์วันส่ง Draft ยังทำรายงานได้ ค้างไม่แยกวัน", [rN.people[0].days.map((x) => [x.day, x.n]), rN.people[0].oldest], [[[null, 1]], null]);
});

console.log("\n━━ ③ รอบถัดไป (ไฟล์รอบก่อนมีชีต History) ━━");
run("plan รอบสอง", () => {
  const p = need("plan")({ task, draft, history, today: TODAY });
  ck("L001 ที่อยู่ใน History กลับมา ได้ชื่อคนเดิมและ Status CPA เดิม", [p.status[8], p.draftRows[8][3], p.draftRows[8][5]], ["found", "น้อง", "Back to Draft"]);
  ck("แถวใหม่เหลือ 3", p.stats.new, 3);
  ck("History เป็นบันทึกสะสม: ประวัติเดิมครบ L001 Q001 (L001 ถูก Reject กลับมาก็ไม่ลบ) แล้วต่อด้วย D001..D003 วันนี้", p.historyRows.map((r) => [r[0], r[7], r[8]]),
    [[code("L", 1), d(2026, 11, 20), 1], [code("Q", 1), d(2026, 11, 20), 1], [code("D", 1), TODAY, 1], [code("D", 2), TODAY, 1], [code("D", 3), TODAY, 1]]);
  ck("keptHistory 2", p.stats.keptHistory, 2);
  ck("L001 กลับมาจาก History นับเป็นงาน Reject กลับมา 1", p.stats.returned, 1);
});

run("ไฟล์รอบก่อนเป็นผลของหน้านี้เอง (ชีต Draft หัวแบบ taskList + 3 คอลัมน์)", () => {
  const p1 = need("plan")({ task, draft, history: null, today: TODAY });
  const done = need("assign")(p1, ["ปีม", "กิ๊ก", "น้อง"], 7);
  const prevDraft = { name: "Draft", header: p1.draftHeader, rows: done.rows };
  const p2 = need("plan")({ task, draft: prevDraft, history: { name: "History", header: p1.historyHeader, rows: p1.historyRows }, today: d(2026, 12, 4) });
  ck("รอบสองทุกแถวเจอ ไม่มีแถวใหม่ งานเดิมที่ว่าง 2 แถวยังว่าง", [p2.stats.found, p2.stats.new, p2.stats.noassign], [10, 0, 2]);
  ck("ชื่อคนที่แบ่งรอบแรกติดมา", p2.draftRows.map((r) => r[3]), done.rows.map((r) => r[3]));
  ck("History คงเดิม 3 แถว วันที่เดิม", p2.historyRows.map((r) => r[r.length - 2]), [TODAY, TODAY, TODAY]);
  // ไฟล์รอบก่อนที่ชีต Draft มีคอลัมน์ที่ History ยังไม่มี (ของจริง: taskList มี Submit Date to Draft แต่ draftContract เดิมไม่มี)
  const h0 = { name: "History", header: ["Contract Code", "Assign", "Moved Out Date", "Moved Out Round"], rows: [[code("Q", 1), "ปีม", d(2026, 11, 20), 1]] };
  const d0 = { name: "Draft", header: ["Contract Code", "Submit Date to Draft", "Assign"], rows: [[code("Q", 2), d(2026, 12, 1), "กิ๊ก"]] };
  const p3 = need("plan")({ task: { header: TASK_HEAD, rows: [] }, draft: d0, history: h0, today: TODAY });
  ck("History ตามหัว taskList คอลัมน์ที่มีแค่ในไฟล์เดิม (Submit Date to Draft) ไม่ติดมา Moved Out ท้ายสุด", p3.historyHeader, ["Contract Code", "Assign", "Status CPA", "Submit Date CPA", "Location Id", "Start Date", "Date Assign", "Moved Out Date", "Moved Out Round"]);
  ck("คอลัมน์ที่ไม่ติดไปไฟล์ผล ขึ้นแถบเหลือง ทั้งจาก Draft และ History", K.unusedColumns(p3, d0.header, h0.header), ["Submit Date to Draft"]);
});

run("งานถูก Reject วนกลับมาแล้วออกจาก Draft อีกครั้ง (พี่ปอนด์ถาม 03/12/2026)", () => {
  // รอบนี้ L001 อยู่ใน Draft (กลับมาจาก History) แต่ taskList วันนี้ไม่มีแล้ว = ออกจาก Draft เป็นครั้งที่ 2
  const t2 = { header: TASK_HEAD, rows: task.rows.filter((r) => !String(r[0]).startsWith(code("L", 1).slice(0, 7))) };
  const dL = { name: "Draft", header: DRAFT_HEAD, rows: [dr(code("L", 1), "น้อง", "Back to draft 3rd", d(2026, 12, 2))] };
  const p = need("plan")({ task: t2, draft: dL, history, today: TODAY });
  const L = p.historyRows.filter((r) => r[0] === code("L", 1));
  const LX = (n) => p.historyHeader.indexOf(n);
  ck("L001 มี 2 แถวใน History รอบ 1 กับรอบ 2", L.map((r) => [r[LX("Status CPA")], r[LX("Moved Out Date")], r[LX("Moved Out Round")]]), [["Back to Draft", d(2026, 11, 20), 1], ["Back to Draft", TODAY, 2]]);
  const oldNoRound = { ...history, header: [...DRAFT_HEAD, "Moved Out Date"] };
  ck("History เก่าที่ยังไม่มีคอลัมน์รอบ เติมให้เอง", need("plan")({ task: t2, draft: dL, history: oldNoRound, today: TODAY }).historyRows.map((r) => r[8]), [1, 1, 2]);
});

run("งานเก่าที่ Assign ว่างกับงานใหม่ เฉลี่ยตามคนแยกกันทั้งสองกลุ่ม (พี่ปอนด์ 04/12/2026)", () => {
  const p = need("plan")({ task, draft, history: null, today: TODAY, assignBlank: true });
  const spread = (xs) => { const c = {}; for (const x of xs) c[x] = (c[x] || 0) + 1; const v = Object.values(c); return Math.max(...v) - Math.min(...v); };
  let worstOld = 0, worstNew = 0, worstAll = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const r = need("assign")(p, ["ปีม", "กิ๊ก"], seed);
    const olds = p.toAssign.filter((i) => p.status[i] === "noassign").map((i) => r.byRow[i]);
    const news = p.toAssign.filter((i) => p.status[i] === "new").map((i) => r.byRow[i]);
    worstOld = Math.max(worstOld, spread(olds)); worstNew = Math.max(worstNew, spread(news)); worstAll = Math.max(worstAll, spread([...olds, ...news]));
  }
  ck("60 รอบสุ่ม งานเก่า 2 งาน 2 คน ได้คนละ 1 ทุกรอบ , งานใหม่ 4 งาน ได้คนละ 2 ทุกรอบ , รวมห่างไม่เกิน 1", [worstOld, worstNew, worstAll], [0, 0, 0]);
  const dRemark = { name: "Draft", header: DRAFT_HEAD, rows: [dr(code("B", 1), null, "Back to draft", null)] };
  const tB = { header: TASK_HEAD, rows: [[code("B", 1), "ZZXB001", d(2026, 3, 1)]] };
  const pb = need("plan")({ task: tB, draft: dRemark, history: null, today: TODAY, assignBlank: true });
  ck("งานเก่าที่ได้ชื่อจากการแบ่ง Status CPA เดิมไม่หาย", need("assign")(pb, ["ปีม"], 1).rows[0].slice(3, 6), ["ปีม", TODAY, "Back to Draft"]);
});

run("หลุดจากกล่อง Draft แล้ว เปลี่ยนเป็น Done เฉพาะ Remark อย่างอื่นคงเดิม (พี่ปอนด์ 30/12/2026)", () => {
  const list = ["Remark", " remark ", null, "Reject", "Cancel", "Done"], col = DRAFT_HEAD.indexOf("Status CPA");
  const row = (c, s) => { const x = new Array(DRAFT_HEAD.length).fill(null); x[0] = c; x[DRAFT_HEAD.indexOf("Assign")] = "ก"; x[col] = s; return x; };
  const draft = { name: "Draft", header: DRAFT_HEAD, rows: [...list.map((s, i) => row(code("Q", i), s)), row(code("IN", 1), "Remark")] };
  const history = { name: "History", header: [...DRAFT_HEAD, "Moved Out Date"], rows: [[...row(code("OLD", 1), "Remark"), d(2026, 12, 4)]] };
  const p = need("plan")({ task: { header: TASK_HEAD, rows: [TASK_HEAD.map((h) => (h === "Contract Code" ? code("IN", 1) : null))] }, draft, history, today: TODAY, assignBlank: true });
  const at = p.historyHeader.indexOf("Status CPA"), of = (c) => p.historyRows.find((r) => r[0] === c)[at];
  ck("แถวที่เพิ่งหลุดกล่อง", list.map((_, i) => of(code("Q", i))), ["Done", "Done", null, "Reject", "Cancel", "Done"]);
  ck("ยังอยู่ในกล่องคง Remark , แถวเก่าใน History ไม่แตะ", [p.draftRows[0][p.draftHeader.indexOf("Status CPA")], of(code("OLD", 1))], ["Remark", "Remark"]);
});

run("ไฟล์รุ่นเก่าที่มี Remark CPA ไม่ส่งต่อคอลัมน์นี้ทั้ง Draft และ History (พี่ปอนด์ 04/12/2026)", () => {
  const p = need("plan")({ task, draft, history, today: TODAY });
  ck("ไม่มี Remark CPA ในหัว Draft และ History", [p.draftHeader.includes("Remark CPA"), p.historyHeader.includes("Remark CPA")], [false, false]);
  ck("History ยังมี Status CPA เดิม", p.historyRows.map((r) => r[p.historyHeader.indexOf("Status CPA")]), ["Back to Draft", "Done", "Done", "Done", "Done"]);
  const rep = need("dayReport")(p, p.draftRows);
  ck("ทำแล้วนับจาก Status CPA ที่มีค่า ยังไม่ทำคือ Status CPA ว่าง", [rep.cards.done, rep.cards.pending], [2, 10]);
});

console.log("\n━━ ⑨ ปี พ.ศ. ในไฟล์ taskList จาก SMT แปลงเป็น ค.ศ. ตอนอ่าน (พี่ปอนด์สั่ง 04/12/2026 ไฟล์จริงเป็น 2569-12-02 ทั้ง 140 แถว) ━━");
run("isoDate ceDate", () => {
  const iso = need("isoDate"), ce = need("ceDate");
  ck("2569-12-02 เป็น 02/12/2026", iso("2569-12-02"), d(2026, 12, 2));
  ck("ปี ค.ศ. คงเดิม (taskList รุ่นหน้าจะเป็น ค.ศ.)", iso("2026-03-01"), d(2026, 3, 1));
  ck("29 ก.พ. 2567 เป็น 29/02/2024 ต้องลบปีก่อนสร้างวันที่ (2567 ไม่ใช่ปีอธิกสุรทินถ้าอ่านเป็น ค.ศ.)", iso("2567-02-29"), d(2024, 2, 29));
  ck("วันที่ไม่มีจริงไม่แปลงเป็นวันอื่น", [iso("2569-02-30"), iso("2026-13-01")], [null, null]);
  ck("ไม่ใช่รูป yyyy-mm-dd ไม่แตะ", [iso("02/12/2569"), iso("Backlog")], [null, null]);
  ck("วันที่จาก xlsx ปีเกิน 2400 ลบ 543 เวลาคงเดิม", ce(new Date(2569, 11, 2, 15, 30)), new Date(2026, 11, 2, 15, 30));
  ck("วันที่ ค.ศ. และค่าอื่นไม่แตะ", [ce(d(2026, 1, 1)), ce("x"), ce(null), ce(5)], [d(2026, 1, 1), "x", null, 5]);
});

run("unusedColumns คอลัมน์ของ draftContract ที่ไม่ติดไปไฟล์ผล (พี่ปอนด์ 05/12/2026 ขึ้นแถบเหลืองบอก)", () => {
  const p = need("plan")({ task, draft, history: null, today: TODAY });
  ck("คอลัมน์ที่ไม่อยู่ใน taskList และไม่ใช่คอลัมน์ของทีม เรียงตามไฟล์", need("unusedColumns")(p, DRAFT_HEAD), ["Task status", "Remark CPA"]);
  ck("หัวว่างไม่นับ ชื่อต่างแค่ตัวพิมพ์หรือเว้นวรรคถือว่าใช้", need("unusedColumns")(p, ["contract  code", "", null, " ASSIGN ", "Task status"]), ["Task status"]);
});

console.log("\n━━ ④ แบ่งงานเฉลี่ยแบบสุ่ม ━━");
run("assign", () => {
  const a = need("assign");
  const p = need("plan")({ task, draft, history: null, today: TODAY });
  const p0 = p;
  ck("ค่าเริ่มต้น 4 แถวใหม่ 3 คน ห่างกันไม่เกิน 1", (() => { const v = Object.values(a(p0, ["ปีม", "กิ๊ก", "น้อง"], 5).perPerson); return [v.reduce((x, y) => x + y, 0), Math.max(...v) - Math.min(...v) <= 1]; })(), [4, true]);
  const pb = need("plan")({ task, draft, history: null, today: TODAY, assignBlank: true });
  const r = a(pb, ["ปีม", "กิ๊ก", "น้อง"], 42);
  ck("6 แถว 3 คน ได้คนละ 2", Object.values(r.perPerson).sort(), [2, 2, 2]);
  ck("แถวที่ไม่ต้องแบ่งไม่ถูกแตะ", r.rows.slice(0, 6).map((x) => x[3]), pb.draftRows.slice(0, 6).map((x) => x[3]));
  ck("แถวที่แบ่งได้ Date Assign วันนี้", r.rows.slice(6).map((x) => x[4]), Array(6).fill(TODAY));
  ck("แถวที่แบ่ง Status CPA ว่าง", r.rows.slice(6).map((x) => x[5]), Array(6).fill(null));
  ck("seed เดิมได้ผลเดิม", a(pb, ["ปีม", "กิ๊ก", "น้อง"], 42).rows.map((x) => x[3]), r.rows.map((x) => x[3]));
  const seeds = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => a(pb, ["ปีม", "กิ๊ก", "น้อง"], s).rows.map((x) => x[3]).join()));
  ck("seed ต่างกันได้ลำดับต่างกันมากกว่า 1 แบบ", seeds.size > 1, true);
  const r4 = a(pb, ["ปีม", "กิ๊ก", "น้อง", "ฟ้า"], 3);
  ck("6 แถว 4 คน ห่างกันไม่เกิน 1", Math.max(...Object.values(r4.perPerson)) - Math.min(...Object.values(r4.perPerson)) <= 1, true);
  ck("6 แถว 4 คน ทุกคนมีชื่อในผล (อย่างน้อย 1)", Object.keys(r4.perPerson).length, 4);
  ck("ไม่ได้เลือกคน = ไม่แบ่ง ปล่อยว่าง", a(pb, [], 1).rows.slice(6).map((x) => x[3]), Array(6).fill(null));
  ck("ชื่อซ้ำหรือว่างถูกตัด", Object.keys(a(pb, ["ปีม", " ปีม ", "", "กิ๊ก"], 1).perPerson).sort(), ["กิ๊ก", "ปีม"]);
  ck("ไม่แก้ข้อมูลของ plan เดิม", pb.draftRows[6][3], null);
});

console.log("\n━━ ⑤ แก้ชื่อคนรายแถวในเว็บ ━━");
run("override", () => {
  const p = need("plan")({ task, draft, history: null, today: TODAY });
  const r = need("assign")(p, ["ปีม", "กิ๊ก"], 9);
  const o = need("override");
  const x = o(p, r, { 6: "น้อง", 8: "", 0: "ฟ้า" });
  ck("งานเดิมที่ว่าง เลือกชื่อแล้วได้ Assign และ Date Assign วันนี้", x.rows[6].slice(3, 6), ["น้อง", TODAY, null]);
  ck("งานใหม่เลือกว่าง กลับเป็นว่างทั้ง Assign และ Date Assign", [x.rows[8][3], x.rows[8][4]], [null, null]);
  ck("แก้งานที่มีคนรับแล้ว เปลี่ยนชื่อ Date Assign วันนี้ Status CPA ไม่ถูกแตะ", [x.rows[0][3], x.rows[0][4], x.rows[0][5]], ["ฟ้า", TODAY, null]);
  const x2 = o(p, r, { 1: "ฟ้า" });
  ck("เปลี่ยนชื่องานที่มี Status CPA แล้ว ค่าเดิมยังอยู่", [x2.rows[1][3], x2.rows[1][5]], ["ฟ้า", "Done"]);
  ck("นับต่อคนรวมที่แก้", x.perPerson["น้อง"], 1);
  ck("ไม่แก้ผลเดิม", r.rows[6][3], null);
});

console.log("\n━━ ⑥ ชื่อไฟล์และหัวคอลัมน์ ━━");
run("outName", () => ck("ชื่อไฟล์ล้อชื่อ taskList (พี่เคาะ 03/12/2026)", need("outName")(TODAY), "draftContract 03-12-2026.xlsx"));
run("findCol", () => {
  const f = need("findCol");
  ck("หาแบบไม่สนตัวพิมพ์และเว้นวรรค", f([" contract  code ", "x"], "Contract Code"), 0);
  ck("ไม่เจอ -1", f(["a"], "Assign"), -1);
});
run("ไม่มีคอลัมน์ Contract Code", () => {
  let msg = "";
  try { need("plan")({ task: { header: ["Code"], rows: [] }, draft, history: null, today: TODAY }); } catch (e) { msg = e.message; }
  ck("ฟ้องชื่อคอลัมน์และไฟล์", /Contract Code/.test(msg) && /taskList/.test(msg), true);
});

console.log("\n━━ ⑦ ชีต Summary: งานที่ Status CPA ว่าง แยกคนแยก Submit Date to Draft (Remark CPA เอาออกแล้ว พี่ปอนด์ 04/12/2026) ━━");
run("summary", () => {
  const sm = need("summary");
  const H = ["Contract Code", "Submit Date to Draft", "Assign", "Status CPA", "Date Assign"];
  const R = [
    ["C1", d(2026, 12, 2), "กิ๊ก", null, null],
    ["C2", d(2026, 12, 2), "กิ๊ก", "  ", null],
    ["C3", d(2026, 12, 3), "กิ๊ก", null, null],
    ["C4", d(2026, 12, 2), "กิ๊ก", "Done 02/12/26", null],
    ["C5", d(2026, 12, 1), "ปีม", null, null],
    ["C6", null, "ปีม", null, null],
    ["C7", d(2026, 12, 3), null, null, null],
    ["C8", d(2026, 12, 3), "น้อง", "done", null],
  ];
  const s = sm({ draftHeader: H }, R);
  ck("หัว", s.header, ["Assign / Submit Date to Draft", "ยังไม่ทำ (Status CPA ว่าง)"]);
  ck("แถว คนเรียงตามจำนวนมากไปน้อย วันที่เก่าไปใหม่ ว่างไว้ท้าย ยังไม่มีคนรับไว้ท้ายสุด ตัดคนที่ไม่มีงานค้าง", s.rows, [
    ["กิ๊ก", 3], [d(2026, 12, 2), 2], [d(2026, 12, 3), 1],
    ["ปีม", 2], [d(2026, 12, 1), 1], ["(ไม่มีวันที่)", 1],
    ["(ยังไม่มีคนรับ)", 1], [d(2026, 12, 3), 1],
    ["รวม", 6],
  ]);
  ck("แถวชื่อคนกับแถวรวม (ไว้ทำตัวหนา)", s.boldRows, [0, 3, 6, 8]);
  ck("ไม่มีคอลัมน์ Submit Date to Draft = ฟ้องชื่อคอลัมน์", (() => { try { sm({ draftHeader: ["Assign", "Status CPA"] }, []); return ""; } catch (e) { return /Submit Date to Draft/.test(e.message); } })(), true);
});
run("summaryDone สรุปงานทำแล้วจาก History รายคนรายวันตาม Submit Date CPA (พี่ปอนด์ 05/12/2026)", () => {
  const sd = need("summaryDone");
  const H = ["Contract Code", "Assign", "Status CPA", "Submit Date CPA", "Moved Out Date", "Moved Out Round"];
  const R = [
    ["H1", "กิ๊ก", "Done", d(2026, 12, 4), d(2026, 12, 5), 1],
    ["H2", "กิ๊ก", "Remark", d(2026, 12, 4), d(2026, 12, 5), 1],
    ["H3", "กิ๊ก", "Cancel", d(2026, 12, 3), d(2026, 12, 5), 1],
    ["H4", "กิ๊ก", null, null, d(2026, 12, 5), 1],
    ["H5", "ปีม", "  ", d(2026, 12, 4), d(2026, 12, 5), 1],
    ["H6", "ปีม", "Back to Draft", d(2026, 12, 1), d(2026, 12, 5), 1],
    ["H7", null, "Done", d(2026, 12, 2), d(2026, 12, 5), 1],
  ];
  const s = sd({ historyHeader: H, historyRows: R });
  ck("หัว", s.header, ["Assign / Submit Date CPA", "ทำแล้ว (Status CPA มีค่า)"]);
  ck("นับเฉพาะ Status CPA มีค่า (ค่าเก่า Back to Draft ก็นับ) แยกคนแยก Submit Date CPA", s.rows, [
    ["กิ๊ก", 3], [d(2026, 12, 3), 1], [d(2026, 12, 4), 2],
    ["ปีม", 1], [d(2026, 12, 1), 1],
    ["(ยังไม่มีคนรับ)", 1], [d(2026, 12, 2), 1],
    ["รวม", 5],
  ]);
  ck("ชื่อชีตสรุปสองชีต", K.SUMMARY_SHEETS, { pending: "SummaryDraft", done: "SummaryHistory" });
  ck("History ไม่มีคอลัมน์ Submit Date CPA = ฟ้องชื่อคอลัมน์", (() => { try { sd({ historyHeader: ["Contract Code", "Assign", "Status CPA"], historyRows: [] }); return ""; } catch (e) { return /Submit Date CPA/.test(e.message) ? "ok" : e.message; } })(), "ok");
});
run("History แถวซ้ำทุกช่องเหลือแถวเดียว และรอบย้ายออกนับตามวัน (พี่ปอนด์เคาะ 05/12/2026)", () => {
  // ไฟล์ตั้งต้นของทีมมีรหัสซ้ำที่ไม่อยู่ใน taskList ย้ายไป History ทั้งคู่วันเดียวกันแล้วขึ้นรอบ 1 กับ 2
  const t = { header: TASK_HEAD, rows: [[code("T", 1), "ZZXT001", d(2026, 3, 1)]] };
  const x1 = dr(code("X", 1), "กิ๊ก", "done 01/12/26", d(2026, 11, 28));
  const x2a = dr(code("X", 2), "ปีม", null, d(2026, 11, 28));
  const x2b = dr(code("X", 2), "ปีม", null, d(2026, 11, 28)); x2b[2] = d(2026, 4, 9);   // รหัสเดียวกัน รายละเอียดต่าง
  const dft = { name: "Draft", header: DRAFT_HEAD, rows: [
    dr(code("T", 1), "น้อง", null, d(2026, 12, 1)), x1, [...x1], x2a, x2b,
    dr(code("R", 1), "น้อง", null, d(2026, 12, 1)),       // เคยออกไปแล้ว กลับมา แล้ววันนี้ออกอีก
  ] };
  const h9 = [...dr(code("H", 9), "ปีม", "done 10/11/26", d(2026, 11, 1)), d(2026, 11, 20)];
  const his = { name: "History", header: [...DRAFT_HEAD, "Moved Out Date"], rows: [
    [...dr(code("R", 1), "น้อง", "Back to draft", d(2026, 11, 1)), d(2026, 11, 20)],
    h9, [...h9],                                         // History เดิมซ้ำทุกช่อง
  ] };
  const p = K.plan({ task: t, draft: dft, history: his, today: TODAY, assignBlank: true });
  const H = p.historyHeader, k = H.indexOf("Contract Code"), rd = H.indexOf("Moved Out Round");
  const got = p.historyRows.map((r) => [r[k].slice(3, 7), r[rd]]);
  ck("ซ้ำทุกช่องเหลือแถวเดียว (X001 กับ H009) รหัสเดียวกันที่รายละเอียดต่างเก็บทั้งคู่ (X002)",
     got.map((g) => g[0]).sort(), ["H009", "R001", "R001", "X001", "X002", "X002"]);
  ck("ย้ายออกวันเดียวกัน = รอบเดียวกัน X002 ทั้งคู่รอบ 1", got.filter((g) => g[0] === "X002").map((g) => g[1]), [1, 1]);
  ck("กลับเข้ามาแล้วออกอีกวัน = แถวใหม่รอบ 2 (R001 ออก 20/11 รอบ 1 , วันนี้รอบ 2)", got.filter((g) => g[0] === "R001").map((g) => g[1]), [1, 2]);
  ck("นับแถวที่ตัดออกไว้บอกผู้ใช้", p.stats.dupHistory, 2);
  const p0 = K.plan({ task, draft, history, today: TODAY, assignBlank: true });
  ck("ไฟล์ไม่มีแถวซ้ำ ไม่ตัดอะไร", p0.stats.dupHistory, 0);
});
run("Reject reason ชื่อเก่า เติม Rejected Reason ที่ว่าง ไฟล์ผลไม่มีคอลัมน์ชื่อเก่า (พี่ปอนด์ 05/12/2026)", () => {
  const TH = ["Contract Code", "Rejected Reason"];
  const t = { header: TH, rows: [[code("J", 1), null], [code("J", 2), "จาก taskList"], [code("J", 3), null]] };
  const DH2 = ["Contract Code", "Assign", "Reject reason", "Status CPA"];
  const dft = { name: "Draft", header: DH2, rows: [[code("J", 1), "ปีม", "เหตุเดิม 1", null], [code("J", 2), "ปีม", "เหตุเดิม 2", null],
    [code("J", 3), "ปีม", null, null], [code("J", 9), "กิ๊ก", "เหตุที่ย้ายออก", "Done"]] };
  const his = { name: "History", header: [...DH2, "Extra Old", "Moved Out Date"], rows: [[code("J", 8), "กิ๊ก", "เหตุใน History", "Done", "x", d(2026, 11, 20)]] };
  const p = K.plan({ task: t, draft: dft, history: his, today: TODAY });
  const rr = p.draftHeader.indexOf("Rejected Reason");
  ck("Draft: taskList ว่าง เติมจาก Reject reason , taskList มีค่าใช้ของ taskList , ทั้งคู่ว่างคงว่าง", p.draftRows.map((r) => r[rr]), ["เหตุเดิม 1", "จาก taskList", null]);
  ck("ไฟล์ผลไม่มีคอลัมน์ชื่อเก่าและคอลัมน์ที่ตั้งเอง ทั้ง Draft และ History", [p.draftHeader, p.historyHeader].map((h) => h.filter((x) => /reject reason|extra old/i.test(x))), [[], []]);
  const hr = p.historyHeader.indexOf("Rejected Reason");
  ck("History: ค่าจาก Reject reason ย้ายมาอยู่ Rejected Reason ทั้งแถวเดิมและแถวที่ย้ายออกวันนี้", p.historyRows.map((r) => [r[0].slice(3, 7), r[hr]]), [["J008", "เหตุใน History"], ["J009", "เหตุที่ย้ายออก"]]);
  ck("แถบเหลือง: Reject reason ใช้แล้วไม่ขึ้น , Extra Old ไม่ได้ใช้ขึ้น", K.unusedColumns(p, dft.header, his.header), ["Extra Old"]);
  // วันถัดไป: ไฟล์ผลไม่มี Reject reason แล้ว taskList ยังว่าง ค่าที่เติมไว้ต้องไม่หาย
  const out = { name: "Draft", header: p.draftHeader, rows: p.draftRows };
  const p2 = K.plan({ task: t, draft: out, history: { name: "History", header: p.historyHeader, rows: p.historyRows }, today: TODAY });
  ck("วันถัดไป taskList ยังว่าง ค่าที่เติมไว้ไม่หาย", p2.draftRows.map((r) => r[rr]), ["เหตุเดิม 1", "จาก taskList", null]);
  // History ของไฟล์ผลหัวเรียงแบบ Template อยู่แล้ว วันถัดไปต้องใช้แถวเดิมตรง ๆ ไม่คัดลอก (History ล้านแถวไม่ช้าลง)
  const wr = K.reorder(p.historyHeader, p.historyRows, K.templateOrder(p.historyHeader));   // แบบที่ buildFile เขียนลงไฟล์
  const hIn = { name: "History", header: wr.header, rows: wr.rows };
  const p3 = K.plan({ task: t, draft: out, history: hIn, today: TODAY });
  ck("วันถัดไป History เดิมใช้แถวเดิม ไม่สร้างสำเนา", hIn.rows.every((r) => p3.historyRows.includes(r)), true);
});
console.log("\n━━ ⑧ ตรวจไฟล์ก่อนชน ผิด = ตีกลับพร้อมไฟล์บอกจุดผิดแบบ PV Desk (พี่ปอนด์ 04/12/2026) ━━");
run("checkFile", () => {
  const chk = need("checkFile");
  const H = ["Contract Code", "Location Id", "Submit Date to Draft"];
  const ok = chk("task", H, [[code("A", 1), "X", d(2026, 12, 2)], [code("A", 2), "X", null]]);
  ck("ไฟล์ถูก ไม่มีอะไรผิด", [ok.missing, ok.errors.length], [[], 0]);
  const bad = chk("task", H, [
    [code("A", 1), "X", d(2026, 12, 2)],
    [null, "X", d(2026, 12, 2)],
    [code("A", 1).toLowerCase() + " ", "X", null],
    [code("A", 3), "X", "Backlog"],
  ], [2, 3, 5, 6]);
  ck("แถวที่ผิดตามเลขแถว Excel จริง (แถว 4 ว่างทั้งแถวถูกข้ามไปแล้ว)", [...bad.byRow.keys()], [3, 5, 6]);
  ck("ข้อความแต่ละแถว", [...bad.byRow.values()], [
    "Contract Code ว่าง ต้องมีค่า",
    "Contract Code ซ้ำกับแถว 2",
    "Submit Date to Draft ต้องเป็นวันที่ เช่น 2026-12-02 หรือเว้นว่าง"]);
  ck("ไม่มีคอลัมน์ Contract Code = ขาดคอลัมน์ ไม่ตรวจรายแถว", chk("task", ["Location Id"], [["X"]]).missing, ["Contract Code"]);
  ck("ไม่มีคอลัมน์ Submit Date to Draft ไม่นับว่าขาด (Summary ข้ามเอง)", chk("task", ["Contract Code"], [[code("A", 1)]]).missing, []);
  ck("draftContract ต้องมี 4 คอลัมน์ ขาด Assign กับ Date Assign", chk("draft", ["Contract Code", "Remark CPA"], []).missing, ["Assign", "Date Assign"]);
  ck("draftContract ค่าใน Date Assign เป็นข้อความได้ (ไฟล์จริงมี Backlog)", chk("draft", ["Contract Code", "Assign", "Remark CPA", "Date Assign"], [[code("A", 1), null, null, "Backlog"]]).errors.length, 0);
  ck("draftContract บังคับกรอกแค่ Contract Code (พี่ปอนด์ 04/12/2026) แถวที่มีข้อมูลแต่รหัสว่าง = ผิด", [...chk("draft", ["Contract Code", "Assign", "Remark CPA", "Date Assign"], [[null, "ปีม", null, null]]).byRow.values()], ["Contract Code ว่าง ต้องมีค่า"]);
  // พี่ปอนด์ 04/12/2026: Submit Date CPA ผิดรูปแบบวันที่ตีกลับ , Status CPA กับ Submit Date CPA ต้องมีค่าทั้งคู่ มีช่องเดียวตีกลับทันที
  const PH = ["Contract Code", "Assign", "Date Assign", "Status CPA", "Submit Date CPA"];
  const pr = chk("draft", PH, [
    [code("A", 1), "ปีม", null, "Done", d(2026, 12, 2)],
    [code("A", 2), "ปีม", null, null, null],
    [code("A", 3), "ปีม", null, "Done", null],
    [code("A", 4), "ปีม", null, null, d(2026, 12, 2)],
    [code("A", 5), "ปีม", null, "   ", d(2026, 12, 2)],
    [code("A", 6), "ปีม", null, "Reject", "02/12/2026"],
    [code("A", 7), "ปีม", null, "Done", "พรุ่งนี้"],
  ]);
  ck("Status CPA กับ Submit Date CPA มีช่องเดียว ตีกลับ , วันที่เป็นข้อความ ตีกลับ , ครบคู่หรือว่างคู่ผ่าน", [...pr.byRow.entries()], [
    [4, "Status CPA กับ Submit Date CPA ต้องกรอกทั้งคู่ หรือเว้นว่างทั้งคู่"],
    [5, "Status CPA กับ Submit Date CPA ต้องกรอกทั้งคู่ หรือเว้นว่างทั้งคู่"],
    [6, "Status CPA กับ Submit Date CPA ต้องกรอกทั้งคู่ หรือเว้นว่างทั้งคู่"],
    [7, "Submit Date CPA ต้องเป็นวันที่ (dd/mm/yyyy) หรือเว้นว่าง"],
    [8, "Submit Date CPA ต้องเป็นวันที่ (dd/mm/yyyy) หรือเว้นว่าง"]]);
  ck("ไฟล์ไม่มีสองคอลัมน์นี้ ไม่ตรวจคู่", chk("draft", ["Contract Code", "Assign", "Date Assign"], [[code("A", 1), null, null]]).errors.length, 0);
  // พี่ปอนด์เจอ 04/12/2026: ชนแล้ว Status CPA มา แต่ Submit Date CPA ไม่มา ; ฟ้าลองซ้ำได้เมื่อคอลัมน์วันที่ชื่อไม่ตรง (Submit Date) ตัวตรวจคู่ข้ามไปเงียบ ๆ
  ck("มี Status CPA แต่ไม่มีคอลัมน์ Submit Date CPA = ขาดคอลัมน์ ตีกลับ", chk("draft", ["Contract Code", "Assign", "Date Assign", "Status CPA", "Submit Date"], [[code("A", 1), null, null, "Done", d(2026, 12, 2)]]).missing, ["Submit Date CPA"]);
  ck("มี Submit Date CPA แต่ไม่มีคอลัมน์ Status CPA = ขาดคอลัมน์ ตีกลับ", chk("draft", ["Contract Code", "Assign", "Date Assign", "Submit Date CPA"], [[code("A", 1), null, null, d(2026, 12, 2)]]).missing, ["Status CPA"]);
  const rs = need("rulesSheet")("draft");
  const rh = need("rulesSheet")("draft", ["Contract Code", "Start Date", "Head DQM Date", "Status CPA"]);
  ck("ส่งหัวมา ไล่ทุกคอลัมน์ตามหัว เดาชนิดจากชื่อ (template)", rh.slice(1).map((r) => r.slice(0, 3)), [["Contract Code", "Yes", "Text"], ["Start Date", "No", "Date (dd/mm/yyyy)"], ["Head DQM Date", "No", "Text"], ["Status CPA", "No", "List (Cancel, Done, Reject, Remark), fill with Submit Date CPA"]]);
  ck("ชีต How to fill หัวแบบ PV Desk (พี่ปอนด์ 04/12/2026)", rs[0], ["Column", "Required", "Type", "Example"]);
  ck("ทุกคอลัมน์ของ draftContract บังคับกรอกแค่ Contract Code", rs.slice(1).map((r) => [r[0], r[1], r[2]]), [["Contract Code", "Yes", "Text"], ["Assign", "No", "Text"], ["Date Assign", "No", "Date (dd/mm/yyyy)"], ["Status CPA", "No", "List (Cancel, Done, Reject, Remark), fill with Submit Date CPA"], ["Submit Date CPA", "No", "Date (dd/mm/yyyy), fill with Status CPA"]]);
  ck("ข้อความในชีตไม่มีโน้ตภายในหลุด", rs.flat().some((v) => /พี่ปอนด์/.test(String(v ?? ""))), false);
});

console.log("\n━━ PivotTable ของชีต Summary (ทุกข้อมาจากที่ Excel จริงเปิดไม่ได้ 04/12/2026) ━━");
run("PivotTable XML", () => {
  const H = ["Contract Code", "Assign", "Status CPA", "Submit Date to Draft", "Head DQM Date"];
  const R = [["A1", "ปีม", "Done", d(2026, 12, 2), 0], ["A2", "ปีม", "done", d(2026, 12, 2), d(2026, 5, 8)], ["A3", "กิ๊ก", null, d(2026, 12, 3), "x".repeat(300)], ["A4", "ปีม", "  ", d(2026, 12, 3), null]];
  const it = PV.axisItems(R, 2, false);
  ck("Done กับ done เป็นรายการเดียวกันแบบ Excel ช่องว่างล้วนเป็นช่องว่าง", [it.keys, it.blank, it.of("done"), it.of("DONE"), it.of("  ")], [["Done"], true, 0, 0, 1]);
  const x = PV.pivotXml({ header: H, rows: R, source: { table: "tblDraft" }, rowCols: [1, 3], dateCols: new Set([3]), page: { col: 2, keep: (k) => k === null }, dataCol: 0, dataName: "n", rowCaption: "c", lines: 6 });
  ck("ไม่เก็บสำเนาข้อมูล ให้ Excel อ่านจาก Table ตอนเปิด", [x.records, /saveData="0"/.test(x.cache), /refreshOnLoad="1"/.test(x.cache), /r:id=/.test(x.cache)], [null, true, true, false]);
  ck("คอลัมน์ที่ไม่ใช่แกนไม่เดาชนิด (เลข 0 ปนวันที่ และข้อความยาว)", (x.cache.match(/<cacheField name="Head DQM Date"[^>]*>(<sharedItems[^>]*>)/) || [])[1], "<sharedItems/>");
  ck("แกนวันที่ไม่มีช่องว่าง บอก containsSemiMixedTypes=0 และ maxDate บวก 1 วัน", /<cacheField name="Submit Date to Draft"[^>]*><sharedItems containsSemiMixedTypes="0"[^>]*maxDate="2026-12-04T00:00:00" count="2">/.test(x.cache), true);
  ck("พื้นที่ PivotTable ครอบค่าที่เขียนไว้ 6 บรรทัด", (x.table.match(/<location ref="([^"]+)"/) || [])[1], "A3:B8");
  ck("ตัวกรองติ๊กเฉพาะช่องว่าง", (x.table.match(/<pivotField axis="axisPage"[^>]*><items count="3">(.*?)<item t="default"\/>/) || [])[1], '<item x="0" h="1"/><item x="1"/>');
  const xd = PV.pivotXml({ header: H, rows: [["A1", "ปีม", "Done", d(2026, 12, 2), 0], ["A2", "กิ๊ก", "done", d(2026, 12, 3), 0]], source: { table: "tblDraft" }, rowCols: [1, 3], dateCols: new Set([3]), page: { col: 2, keep: (k) => k === null }, dataCol: 0, dataName: "n", rowCaption: "c" });
  ck("วันที่ทำครบทุกงาน ตัวกรองยังมีช่องว่างให้ติ๊ก ไม่งั้น Excel โชว์ทุกแถวเป็นงานค้าง (Excel จริง 04/12/2026 ได้ 2 แทน 0)", [/<cacheField name="Status CPA"[^>]*><sharedItems containsBlank="1" count="2"><s v="Done"\/><m\/><\/sharedItems>/.test(xd.cache), (xd.table.match(/<pivotField axis="axisPage"[^>]*><items count="3">(.*?)<item t="default"\/>/) || [])[1]], [true, '<item x="0" h="1"/><item x="1"/>']);
  ck("หัวที่ใช้ทำ Table ได้: มีชื่อทุกช่องไม่ซ้ำแบบไม่สนตัวพิมพ์", [PV.tableOk(["A", "B"]), PV.tableOk(["A", "a"]), PV.tableOk(["A", ""])], [true, false, false]);
  ck("Table XML ชื่อคอลัมน์ escape", /<tableColumn id="1" name="A&amp;B"\/>/.test(PV.tableXml({ name: "t", ref: "A1:A2", header: ["A&B"] })), true);
});

console.log(`\n${F.length ? "❌" : "✅"} ผ่าน ${pass} ตก ${F.length}`);
if (F.length) { console.log(F.join("\n")); process.exit(1); }
