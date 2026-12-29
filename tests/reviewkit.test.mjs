// เทสสมองของหน้า CPA Completed Contract (completedcontract-cpa/reviewkit.js) รันด้วย node tests/reviewkit.test.mjs
// ข้อมูลสมมติทั้งหมด คำตอบนับด้วยมือจากเคสที่ใส่ตั้งใจ ; กติกาที่พี่ปอนด์ตอบ 29/12/2026
import * as K from "../completedcontract-cpa/reviewkit.js";
import * as PV from "../draftcontract-cpa/pivot.js";

let pass = 0; const F = [];
const ck = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : F.push(`${name}\n      ได้    : ${JSON.stringify(got)}\n      ควรได้ : ${JSON.stringify(want)}`);
  console.log(`  ${ok ? "✅" : "❌"} ${name}${ok ? "" : ` ได้ ${JSON.stringify(got)} ควรได้ ${JSON.stringify(want)}`}`);
};
const run = (name, f) => { console.log(`\n━━ ${name} ━━`); try { f(); } catch (e) { F.push(`${name}: ${e.message}`); console.log(`  ❌ ${name}: ${e.message}`); } };
const d = (y, m, dd) => new Date(y, m - 1, dd);
const TODAY = d(2026, 12, 29), CWR = "#Completed with Remark", NONE = "No Rejected Reason";
const SUBMIT_IN = "Submit Date from SAR to Waiting Review Completed Contract";

const TH = ["Contract Code", "Location Id", "Start Date", SUBMIT_IN, "Rejected By", "Rejected Reason"];
const t = (c, reason = null, loc = "L1") => [c, loc, d(2026, 1, 1), d(2026, 12, 1), null, reason];
// หัวแบบไฟล์เก่าของทีม: Date mail แก้ และไม่มี Date Assign
const PH = [...TH, "Assign", "Status CPA", "Submit Date CPA", "Date mail แก้"];
const o = (c, reason, who, st, sub = null, mail = null, loc = "L1") => [...t(c, reason, loc), who, st, sub, mail];
const mk = (task, prev, more = {}) => K.plan({ task: { header: TH, rows: task }, prev: { header: PH, rows: prev }, today: TODAY, ...more });
const get = (p, code, col, rows = [...p.draftRows, ...p.completedRows], H = p.draftHeader) => { const r = rows.find((x) => x[0] === code); return r ? r[H.indexOf(col)] : undefined; };
const all = (p) => [...p.draftRows, ...p.completedRows];
const st = (p, code) => get(p, code, "Status CPA", all(p));
const names = (rows) => rows.map((r) => r[0]);
// ใส่ไฟล์ผลรอบก่อนกลับเข้ามา อ่านครบสามชีต
const prevOf = (p, rows = p.draftRows) => ({ prev: { name: "ReviewCompleted", header: p.draftHeader, rows }, closed: { name: "Completed", header: p.draftHeader, rows: p.completedRows }, history: { name: "History", header: p.historyHeader, rows: p.historyRows.map((r) => [...r]) } });
const inHist = (p, code) => p.historyRows.some((r) => r[0] === code);

run("① คำ completed with remark", () => {
  for (const s of ["#Completed with Remark", "#complete with remark", "Completed with Remark", "แก้แล้ว#CompletedwithRemark (01/12/26)", "#Completed  with\nRemark", "#Completed with Ramark", "# completed with remark"]) ck(`เจอ ${JSON.stringify(s)}`, K.isCwr(s), true);
  for (const s of ["REJECT_COMPLETE เอกสารประกอบสัญญา", "#Completed with (10/11/26)", "กด Complete เข้ามา", "", null]) ck(`ไม่ใช่ ${JSON.stringify(s)}`, K.isCwr(s), false);
});

run("①ข ชนิดของ Rejected Reason 4 แบบ", () => {
  const S = "(29/12/26 09:24:17, Some One)";
  for (const [s, want] of [[null, "none"], [" \t ", "none"], [`\t${S}`, "stamp"], [`- ${S}`, "stamp"], [`${S}\n- \t${S}`, "stamp"], [`-- . ${S}`, "stamp"], [`ขาดเอกสาร ${S}`, "text"], [`ok ${S}`, "text"], ["(หมายเหตุ)", "text"], [`_x000D_\n${S}_x000D_`, "stamp"], [`5 ${S}`, "text"], [`#complete with ramark ${S}`, "cwr"], [`ขาดเอกสาร ${S}\n- ${S}`, "text"]]) ck(JSON.stringify(s), K.reasonKind(s), want);
});

run("①ค งานที่ออกไปอยู่ไฟล์ Completed", () => {
  const S = "\t(29/12/26 09:24:17, Some One)", NEWC = "ขาดเอกสาร #Completed with Remark (28/12/26 09:00:00, Some One)";
  const base = [o("IN", "x", "ก", "ค้าง Remark"), o("C-CWR", "ขาดเอกสาร", "ก", "ค้าง Remark"), o("C-REAPP-CWR", "x", "ก", "Re-Approved"), o("C-HCWR", "ไม่มีคำ", "ก", CWR), o("C-REAPP", "x", "ก", "Re-Approved"),
    o("C-TXT", "ขาดเอกสาร", "ก", "ค้าง Remark"), o("C-ONLYC", null, "ก", null), o("C-HIST", S, "ก", null), o("C-HDONE", null, "ก", "Done"), o("NOWHERE", CWR, "ก", CWR), o("NOWHERE2", S, "ก", "ค้าง Remark")];
  const done = [t("IN", null), t("C-CWR", NEWC), t("C-REAPP-CWR", NEWC), t("C-HCWR", S), t("C-REAPP", S), t("C-TXT", S), t("C-ONLYC", "มีข้อความ #Completed with (10/11/26)"), t("C-HIST"), t("C-HDONE", S), t("NEW-CWR", NEWC), t("NEW-OTHER", "x"), t("NEW-NONE")];
  const args = { completed: { header: TH, rows: done } };
  const p = mk([t("IN", "ในไฟล์ Review")], base, args);
  const two = (c) => [st(p, c), get(p, c, "Rejected Reason")];
  ck("อยู่ทั้งสองไฟล์ใช้ Review", two("IN"), ["Remark", "ในไฟล์ Review"]);
  ck("Remark ที่จบด้วย CWR ใน Completed ได้สถานะและข้อความใหม่ ไม่ใช่ Done", two("C-CWR"), [CWR, NEWC]);
  ck("CWR ใน Completed มาก่อนค่าที่คนใส่", two("C-REAPP-CWR"), [CWR, NEWC]);
  ck("คนใส่ CWR คงไว้", two("C-HCWR"), [CWR, "ไม่มีคำ"]);
  ck("คนใส่ Re-Approved คงไว้", two("C-REAPP"), ["Re-Approved", "x"]);
  ck("ข้อความเดิมไม่ถูกวันที่กับชื่อเปล่าทับ = Done", two("C-TXT"), ["Done", "ขาดเอกสาร"]);
  ck("ข้อความจริงใน Completed แม้พิมพ์คำขาด = CWR", two("C-ONLYC"), [CWR, "มีข้อความ #Completed with (10/11/26)"]);
  ck("ไม่มีข้อความจริง หรือไม่อยู่ทั้งสองไฟล์แม้มีข้อความ ไป History", p.historyRows.map((r) => [r[0], r[p.historyHeader.indexOf("Status CPA")]]), [["C-HIST", NONE], ["C-HDONE", "Done"], ["NOWHERE", CWR], ["NOWHERE2", NONE]]);
  const nf = mk([t("IN", "ในไฟล์ Review")], base);
  ck("ไม่ใส่ไฟล์ Completed แถวที่มีข้อความห้ามย้ายไป History", [names(nf.completedRows), names(nf.historyRows)], [["C-CWR", "C-REAPP-CWR", "C-HCWR", "C-REAPP", "C-TXT", "NOWHERE"], ["C-ONLYC", "C-HIST", "C-HDONE", "NOWHERE2"]]);
  ck("นับแถวที่ไม่อยู่ทั้งสองไฟล์และไม่ใช่ CWR", p.stats.nowhere, 1);
  ck("มีแต่วันที่กับชื่อ คงข้อความทุกตัวอักษร", [get(p, "C-HIST", "Rejected Reason", p.historyRows, p.historyHeader), get(p, "C-TXT", "Rejected Reason")], [S, "ขาดเอกสาร"]);
  ck("ข้อความจริงที่ไม่ดึงเข้า ต้องบอกรหัส", p.review, ["NEW-OTHER"]);
  ck("ใหม่ใน Completed ดึงเฉพาะ CWR บอกจำนวนที่ไม่ดึง", [st(p, "NEW-CWR"), st(p, "NEW-OTHER"), st(p, "NEW-NONE"), p.stats.added, p.stats.notAdded], [CWR, undefined, undefined, 1, 2]);
  ck("แถวที่ดึงจาก Completed ไม่เข้าการแบ่งงาน", p.toAssign, []);
  ck("สลับไม่ดึงเลย", mk([t("IN", "x")], base, { ...args, addCompleted: "none" }).stats.added, 0);
  ck("สลับดึงทั้งหมด", (() => { const q = mk([t("IN", "x")], base, { ...args, addCompleted: "all" }); return [q.stats.added, q.stats.notAdded]; })(), [3, 0]);
  const q = K.plan({ task: { header: TH, rows: [t("IN", "ในไฟล์ Review")] }, ...args, ...prevOf(p), today: TODAY });
  ck("รอบสองได้เท่าเดิม", [q.draftRows, q.completedRows, q.historyRows, q.stats.added, q.stats.moved, q.stats.notAdded], [p.draftRows, p.completedRows, p.historyRows, 0, 0, 2]);
});

run("①ฉ ห้ามแก้ข้อความ Rejected Reason", () => {
  const raw = ["\t(29/12/26 09:24:17, Some  One) ", "- (01/12/26 09:02:09, Some One)", "  ขาด  เอกสาร\n", "#complete with Ramark "];
  const p = mk([t("R0", raw[0]), t("R1", raw[1]), t("R2", raw[2]), t("R3", raw[3])], [o("P0", raw[0], "ก", null), o("P1", raw[1], "ก", "Done"), o("P2", raw[2], "ก", null), o("P3", raw[3], "ก", null)]);
  const texts = (q) => [0, 1, 2, 3].map((i) => get(q, "R" + i, "Rejected Reason")).concat([2, 3].map((i) => get(q, "P" + i, "Rejected Reason")), [0, 1].map((i) => get(q, "P" + i, "Rejected Reason", q.historyRows, q.historyHeader)));
  ck("ตรงต้นฉบับทุกตัวอักษรทั้งสามชีต", texts(p), [...raw, raw[2], raw[3], raw[0], raw[1]]);
  ck("สถานะ", ["R0", "R1", "R2", "P2", "P3"].map((c) => st(p, c)), [NONE, NONE, "Remark", "Done", CWR]);
  const q = K.plan({ task: { header: TH, rows: [t("R2", raw[2])] }, ...prevOf(p), today: d(2026, 12, 30) });
  ck("รอบถัดไปยังนับว่าไม่มี reason ออกจาก Review ไป History", [inHist(q, "R0"), inHist(q, "R1"), inHist(q, "R3"), st(q, "R3")], [true, true, false, CWR]);
  ck("ข้อความยังตรงต้นฉบับหลังรอบสอง", [0, 1].map((i) => get(q, "R" + i, "Rejected Reason", q.historyRows, q.historyHeader)), [raw[0], raw[1]]);
});

run("①ง กันใส่ไฟล์สลับช่อง", () => {
  ck("ช่อง Review เจอ completed with remark", K.swapped("review", TH, [t("A", "x"), t("B", CWR)]), true);
  ck("ช่อง Completed ไม่มีเลย", K.swapped("completed", TH, [t("A", "x"), t("B")]), true);
  ck("ใส่ถูกช่อง", [K.swapped("review", TH, [t("A", "x")]), K.swapped("completed", TH, [t("A", CWR)])], [false, false]);
});

run("② Status CPA ตามลำดับกติกา", () => {
  const p = mk(
    [t("T-REM", "ขาดเอกสาร"), t("T-NONE"), t("T-STAMP", "\t(29/12/26 09:24:17, Some One)"), t("T-REAPP", "ขาดเอกสาร"), t("T-REAPP2"), t("T-DONE", "กลับมาแก้"), t("T-HCWR", "กลับมาแก้"), t("T-NEW", "ใหม่มี reason")],
    [o("T-REM", "เก่า", "ก", "ค้าง Remark"), o("T-NONE", null, "ก", null), o("T-STAMP", "x", "ก", "ค้าง Remark"), o("T-REAPP", "x", "ก", "Re-App."), o("T-REAPP2", "x", "ก", " Re-Approved "),
      o("T-DONE", "x", "ก", "Done"), o("T-HCWR", "x", "ก", CWR),
      o("P-CWR", "จบ #Completed with Remark", "ข", "ค้าง Remark"), o("P-REM", "ขาดเอกสาร", "ข", "ค้าง Remark"), o("P-HCWR", "ไม่มีคำ", "ข", CWR), o("P-DONE", "x", "ข", "Done"), o("P-REAPP", "x", "ข", "Re-App."), o("P-BLANK", "x", "ข", null),
      o("H-DONE", null, "ค", "Done"), o("H-BLANK", "  ", "ค", null), o("H-REM", null, "ค", "ค้าง Remark")]);
  ck("อยู่ใน taskList มี reason = Remark", st(p, "T-REM"), "Remark");
  ck("Rejected Reason ใช้ของ taskList วันนี้", get(p, "T-REM", "Rejected Reason"), "ขาดเอกสาร");
  ck("อยู่ใน taskList ไม่มี reason", st(p, "T-NONE"), NONE);
  ck("อยู่ใน taskList มีแต่วันที่กับชื่อ = ไม่มีเหตุผล", st(p, "T-STAMP"), NONE);
  ck("Re-App. เดิม = Re-Approved คงไว้", st(p, "T-REAPP"), "Re-Approved");
  ck("Re-Approved คงไว้แม้ไม่มี reason", st(p, "T-REAPP2"), "Re-Approved");
  ck("Done ที่กลับมาอยู่ใน taskList = Remark", st(p, "T-DONE"), "Remark");
  ck("คนใส่ CWR ไม่มีคำ แต่ยังอยู่ใน taskList = Remark", st(p, "T-HCWR"), "Remark");
  ck("งานใหม่ก็ได้สถานะ", st(p, "T-NEW"), "Remark");
  ck("ไม่อยู่ มีคำ = CWR", st(p, "P-CWR"), CWR);
  ck("ไม่อยู่ มี reason = Done", st(p, "P-REM"), "Done");
  ck("ไม่อยู่ คนใส่ CWR ไว้ = คงไว้", st(p, "P-HCWR"), CWR);
  ck("ไม่อยู่ Done = คงไว้", st(p, "P-DONE"), "Done");
  ck("ไม่อยู่ Re-App. = Re-Approved", st(p, "P-REAPP"), "Re-Approved");
  ck("ไม่อยู่ สถานะว่าง มี reason = Done", st(p, "P-BLANK"), "Done");
  ck("แถวมี reason ที่ออกจาก Review แล้ว อยู่ชีต Completed ครบ ลำดับเดิม", names(p.completedRows), ["P-CWR", "P-REM", "P-HCWR", "P-DONE", "P-REAPP", "P-BLANK"]);
  ck("History = เฉพาะไม่มี reason และไม่อยู่ใน taskList", p.historyRows.map((r) => r[0]), ["H-DONE", "H-BLANK", "H-REM"]);
  const h = (c, col) => get(p, c, col, p.historyRows, p.historyHeader);
  ck("สถานะใน History", ["H-DONE", "H-BLANK", "H-REM"].map((c) => h(c, "Status CPA")), ["Done", NONE, NONE]);
  ck("วันย้ายกับรอบ", [h("H-DONE", "Moved Out Date"), h("H-DONE", "Moved Out Round")], [TODAY, 1]);
  ck("จำนวน ReviewCompleted Completed ย้าย", [p.draftRows.length, p.stats.completed, p.stats.moved], [8, 6, 3]);
  ck("ReviewCompleted = แถวใน Review เท่านั้น", names(p.draftRows).map((c) => c.slice(0, 2)).join(""), "T-".repeat(8));
  ck("สมดุลแถวของไฟล์รอบก่อน", p.balance, { in: 16, review: 7, merged: 0, completed: 6, moved: 3, dup: 0, blankCode: 0 });
});

run("③ ลำดับคอลัมน์", () => {
  const p = mk([t("A")], []);
  ck("ReviewCompleted", p.draftHeader, ["Contract Code", "Assign", SUBMIT_IN, "Rejected Reason", "Status CPA", "Submit Date CPA", "Mail Sent Date", "Location Id", "Start Date", "Rejected By", "Date Assign"]);
  ck("History เพิ่มสองคอลัมน์ท้าย", p.historyHeader.slice(-3), ["Date Assign", "Moved Out Date", "Moved Out Round"]);
  ck("ชื่อชีต", K.SHEETS, { main: "ReviewCompleted", sumMain: "SummaryReviewCompleted", completed: "Completed", history: "History", sumHistory: "SummaryHistory", help: "How to fill" });
  ck("ชื่อไฟล์", K.outName(d(2026, 1, 5)), "completedContract 05-01-2026.xlsx");
  ck("dropdown", K.STATUS_CPA, [CWR, "Done", "Re-Approved", "Remark", NONE]);
});

run("④ ค่าที่คนกรอก", () => {
  const p = mk([t("A", "ขาด (05/12/26 10:11:12, Somebody)"), t("B", "x")], [o("a ", "x", " พี่หนึ่ง ", "ค้าง Remark", null, d(2026, 12, 7)), o("B", "x", "สอง", "ค้าง Remark", d(2026, 12, 9), d(2026, 12, 22))]);
  ck("Assign ตัดช่องว่าง จับคู่ไม่สนตัวพิมพ์กับช่องว่างท้าย", get(p, "A", "Assign"), "พี่หนึ่ง");
  ck("Submit Date CPA ว่างต้องว่างต่อ ห้ามเติมจากวงเล็บ", get(p, "A", "Submit Date CPA"), null);
  ck("Date mail แก้ = Mail Sent Date", get(p, "A", "Mail Sent Date"), d(2026, 12, 7));
  ck("Submit Date CPA ที่คนกรอกยกมา", get(p, "B", "Submit Date CPA"), d(2026, 12, 9));
  ck("ไม่มีงานใหม่", p.stats.new, 0);
});

run("⑤ จับคู่ด้วยรหัสอย่างเดียว , ซ้ำ , หลายแถว", () => {
  const p = mk([t("A", "x", "SRT1 SNI1"), t("B", "x"), t("C", "x"), t("D", "x")], [
    o("A", "x", "ก", "ค้าง Remark", null, null, "SRT1 [SNI1]"),
    o("B", "x", "ก", "ค้าง Remark", d(2026, 11, 12)), o("B", "x", "ก", "ค้าง Remark"),          // รวมได้
    o("C", "x", "ก", "ค้าง Remark"), o("C", "x", "ข", "ค้าง Remark"),                              // Assign ขัดกัน
    o("D", "x", "ก", "ค้าง Remark"), o("D", "x", "ก", "ค้าง Remark"),                              // ซ้ำทุกช่อง
    o("Z", CWR, "ก", CWR, null, null, "L1"), o("Z", CWR, "ก", CWR, null, null, "L2"), o("Z", CWR, "ก", CWR, null, null, "L2"),
  ], {});
  ck("Location ต่างกันยังเป็นงานเดิม", [get(p, "A", "Assign"), get(p, "A", "Location Id"), p.stats.new], ["ก", "SRT1 SNI1", 0]);
  ck("สองแถวไม่ขัดกันรวมค่า", [get(p, "B", "Assign"), get(p, "B", "Submit Date CPA")], ["ก", d(2026, 11, 12)]);
  ck("แถวเดียวต่อรหัสใน taskList", p.draftRows.filter((r) => "ABCD".includes(r[0])).length, 4);
  ck("ขัดกันต้องแจ้ง พร้อมเลขแถวและค่าที่ใช้", p.conflicts.map((c) => [c.code, c.col, c.values.map((v) => [v.v, v.rows]), c.used]), [["C", "Assign", [["ก", [5]], ["ข", [6]]], "ก"]]);
  ck("ใช้ค่าจากแถวบน", get(p, "C", "Assign"), "ก");
  ck("แถวบนว่างใช้ค่าแถวถัดมา", get(mk([t("C")], [o("C", null, " ", null), o("C", null, "ข", null), o("C", null, "ค", null)]), "C", "Assign"), "ข");
  ck("ไม่อยู่ใน taskList หลาย Location คงแยก ซ้ำทุกช่องเหลือหนึ่ง", p.completedRows.filter((r) => r[0] === "Z").map((r) => r[p.draftHeader.indexOf("Location Id")]), ["L1", "L2"]);
  ck("นับแถวซ้ำทุกช่อง", p.stats.dup, 2);
  ck("นับรหัสที่รวมแถว", p.stats.merged, 2);
  ck("สมดุล", p.balance, { in: 10, review: 4, merged: 2, completed: 2, moved: 0, dup: 2, blankCode: 0 });
});

run("⑥ วันที่ที่อ่านได้ แปลงเป็น ค.ศ.", () => {
  const row = (c, start, mail = null) => { const r = o(c, CWR, "ก", CWR, null, mail); r[2] = start; return r; };
  const p = mk([t("A")], [row("P1", new Date(2569, 4, 1), "   "), row("P2", "2571-02-29"), row("P3", "29/02/2571"), row("P4", d(1968, 10, 1)), row("P5", "1/12/2026", "02/12/2569 09:05")]);
  ck("พ.ศ. เป็น ค.ศ.", get(p, "P1", "Start Date"), d(2026, 5, 1));
  ck("ช่องว่างล้วนเป็นว่าง", get(p, "P1", "Mail Sent Date"), null);
  ck("ข้อความ 2571-02-29 กับ 29/02/2571 เป็น 29/02/2028", [get(p, "P2", "Start Date"), get(p, "P3", "Start Date")], [d(2028, 2, 29), d(2028, 2, 29)]);
  ck("ปี 1968 คงค่าเดิม", get(p, "P4", "Start Date"), d(1968, 10, 1));
  ck("ข้อความ วัน/เดือน/ปี และมีเวลา", [get(p, "P5", "Start Date"), get(p, "P5", "Mail Sent Date")], [d(2026, 12, 1), new Date(2026, 11, 2, 9, 5)]);
});

run("⑥ก ช่องวันที่ที่ไม่ใช่วันที่ ต้องถูกปฏิเสธ", () => {
  const H = [...PH, "Head DQM Date", "Date Assign", "Moved Out Date"];
  const base = (c) => [...o(c, "x", "ก", "Done"), null, null, null], put = (c, m) => { const r = base(c); for (const [k, v] of Object.entries(m)) r[H.indexOf(k)] = v; return r; };
  const chk = (rows, kind = "prev", h = H) => K.checkFile(kind, h, rows, rows.map((_, i) => i + 3));
  const texts = (rows, ...a) => chk(rows, ...a).issues.map(K.issueText);
  ck("รวมคอลัมน์กับค่าเดียวกันบรรทัดเดียว บอกครบทุกข้อในครั้งเดียว", texts([put("A", { "Start Date": "#N/A", "Date mail แก้": new Date(1900, 0, 28, 9, 36) }), put("B", { "Start Date": "#N/A" }), put("C", { "Start Date": "22/12/2026รอบ2" }), base(null)]),
    ["Start Date: #N/A แถว 3, 4", "Date mail แก้: 28/01/1900 09:36 แถว 3", "Start Date: 22/12/2026รอบ2 แถว 5", "Contract Code ว่าง แถว 6"]);
  for (const c of ["Start Date", SUBMIT_IN, "Submit Date CPA", "Date mail แก้", "Head DQM Date", "Date Assign", "Moved Out Date"]) ck(`ตรวจคอลัมน์ ${c}`, texts([put("A", { [c]: "รอบ2" })]), [`${c}: รอบ2 แถว 3`]);
  for (const v of [46000, 0, "31/02/2026", "12/25/2026", "2026-13-01", new Date(1900, 5, 1), new Date(1899, 11, 31, 9, 36), new Date(NaN), true]) ck(`ผิด: ${v instanceof Date && Number.isNaN(v.getTime()) ? "วันที่เสีย" : String(v).slice(0, 25)}`, chk([put("A", { "Start Date": v })]).issues.length, 1);
  for (const v of ["  ", "2571-02-29", "29/02/2571", "29/12/2026", d(1966, 1, 1), d(1972, 12, 31), new Date(2571, 0, 1)]) ck(`ไม่ผิด: ${String(v).slice(0, 25)}`, chk([put("A", { "Start Date": v })]).issues, []);
  ck("เลข 0 ใน Head DQM Date ไม่ผิด ทุกรูปแบบ", texts([put("A", { "Head DQM Date": 0 }), put("B", { "Head DQM Date": "0" }), put("C", { "Head DQM Date": new Date(1899, 11, 31) })]), []);
  ck("เลขอื่นใน Head DQM Date ผิด", texts([put("A", { "Head DQM Date": 5 })]), ["Head DQM Date: 5 แถว 3"]);
  ck("ข้อความในคอลัมน์ที่ไม่ใช่วันที่ไม่เกี่ยว", texts([put("A", { "Rejected By": "#N/A" })]), []);
  ck("taskList ก็ตรวจ พร้อมรหัสซ้ำในครั้งเดียว", texts([t("A"), ["a", "L", "#N/A", null, null, null]], "review", TH), ["Contract Code ซ้ำ: A แถว 3, 4", "Start Date: #N/A แถว 4"]);
  ck("ชีต History ตรวจวันที่อย่างเดียว ไม่บังคับคอลัมน์", ((c) => [c.missing, c.issues.map(K.issueText)])(K.checkFile("history", ["Contract Code", "Moved Out Date"], [["A", "x"]], [2])), [[], ["Moved Out Date: x แถว 2"]]);
  ck("ขาดคอลัมน์ก็ยังบอกวันที่ผิดด้วย", ((c) => [c.missing, c.issues.length])(K.checkFile("review", ["Contract Code", "Start Date"], [["A", "x"]], [2])), [["Rejected Reason"], 1]);
  ck("ข้อความรายแถวของไฟล์ Error", [...chk([put("A", { "Start Date": "#N/A", "Date Assign": "x" })]).byRow], [[3, "Start Date: #N/A, Date Assign: x"]]);
});

run("⑥ข ไม่เหลือปี พ.ศ. ในทุกคอลัมน์ทุกชีต", () => {
  // Head DQM Date ในไฟล์จริงเป็นวันที่ปนเลข 0 (ฟ้าตรวจเจอเหลือ พ.ศ. 119 ช่อง 29/12/2026)
  const DH = [...TH, "Head DQM Date", "Remark"], be = new Date(2569, 11, 17), ce = d(2026, 12, 17);
  const r = (c, reason, v, note = null) => [...t(c, reason), v, note];
  const pr = (c, reason, v, note = null) => [...r(c, reason, v, note), "ก", null, null, null];
  const p = K.plan({ task: { header: DH, rows: [r("A", "x", be), r("Z", "x", 0)] }, completed: { header: DH, rows: [r("D", CWR, be), r("P", null, be)] }, today: TODAY,
    prev: { header: [...DH, ...PH.slice(-4)], rows: [pr("P", "x", be, be), pr("H", null, be), pr("H0", null, 0), pr("H1", null, "2569-12-17")] } });
  const g = (c, col = "Head DQM Date") => { const x = [...all(p), ...p.historyRows].find((q) => q[0] === c); return x[p.historyHeader.indexOf(col)]; };
  ck("Head DQM Date เป็น ค.ศ. ทั้งสามชีต", ["A", "P", "D", "H", "H1"].map((c) => g(c)), Array(5).fill(ce));
  ck("เลข 0 คงไว้", [g("Z"), g("H0")], [0, 0]);
  ck("วันที่ในคอลัมน์อื่นก็แปลง", g("P", "Remark"), ce);
  ck("ไม่มีช่องไหนปีเกิน 2400", [...all(p), ...p.historyRows].flat().filter((v) => v instanceof Date && v.getFullYear() > 2400).length, 0);
});

run("⑦ วงจร Re-Approved และรอบถัดไปได้เท่าเดิม", () => {
  const task = [t("A", "ขาดเอกสาร"), t("B"), t("N", "ใหม่")];
  const one = mk(task, [o("A", "x", "ก", "ค้าง Remark"), o("P", CWR, "ข", CWR), o("P", CWR + " ", "ข", "Done"), o("H", null, "ค", "Done")]);
  ck("รอบหนึ่งได้ Remark", st(one, "A"), "Remark");
  const as = K.assign(one, ["ก", "ข"], 7);
  const again = (p, rows, tk, today = TODAY) => K.plan({ task: { header: TH, rows: tk }, ...prevOf(p, rows), today });
  const two = again(one, as.rows, task);
  ck("รอบสอง ReviewCompleted กับ Completed เท่าเดิมทุกช่อง", [two.draftRows, two.completedRows], [as.rows, one.completedRows]);
  ck("รอบสอง History เท่าเดิม ไม่เพิ่ม", [two.historyRows, two.stats.moved], [one.historyRows, 0]);
  const edit = as.rows.map((r) => [...r]);
  edit.find((r) => r[0] === "A")[one.draftHeader.indexOf("Status CPA")] = "Re-Approved";
  const three = again(one, edit, task);
  ck("คนแก้เป็น Re-Approved แล้วใส่กลับ ยังเป็น Re-Approved", st(three, "A"), "Re-Approved");
  ck("รอบถัดไปอีกก็ยังอยู่", st(again(three, three.draftRows, task), "A"), "Re-Approved");
  ck("ออกจาก taskList แล้วก็ยังเป็น Re-Approved อยู่ชีต Completed", ((q) => [st(q, "A"), names(q.completedRows).includes("A"), names(q.draftRows).includes("A")])(again(three, three.draftRows, [t("B")])), ["Re-Approved", true, false]);
  // B ไม่มี reason ออกไป แล้วกลับมา แล้วออกอีก = รอบ 2
  const out1 = again(two, two.draftRows, [t("A", "ขาดเอกสาร")], d(2026, 12, 30));
  ck("ไม่มี reason ออกจาก taskList ไป History", [inHist(out1, "B"), st(out1, "B")], [true, undefined]);
  ck("Remark ที่ออกจาก taskList เป็น Done ข้อความเดิมอยู่ครบ", [st(out1, "N"), get(out1, "N", "Rejected Reason")], ["Done", "ใหม่"]);
  const back = again(out1, out1.draftRows, [t("A", "ขาดเอกสาร"), t("B")], d(2026, 12, 31));
  ck("กลับมาได้ชื่อคนเดิมจาก History ไม่นับเป็นงานใหม่", [get(back, "B", "Assign"), back.stats.new, back.stats.returned], [get(out1, "B", "Assign", out1.historyRows, out1.historyHeader), 0, 1]);
  const out2 = again(back, back.draftRows, [t("A", "ขาดเอกสาร")], d(2027, 1, 2));
  ck("ออกอีกครั้งเป็นรอบ 2", out2.historyRows.filter((r) => r[0] === "B").map((r) => r[out2.historyHeader.indexOf("Moved Out Round")]), [1, 2]);
});

run("⑦ข ผ่านขั้น Head DQM แล้วค่อยโผล่ใน Completed", () => {
  const cf = (rows) => ({ header: TH, rows }), NEWC = "แก้แล้ว #Completed with Remark (30/12/26 09:00:00, Some One)";
  const next = (p, rows, tk, cp, today) => K.plan({ task: cf(tk), completed: cf(cp), ...prevOf(p, rows), today });
  const other = t("ZZ", "x");
  const one = K.plan({ task: cf([t("M", "ขาดเอกสาร"), t("N"), other]), completed: cf([]), prev: { header: PH, rows: [o("M", null, "ก", null), o("N", null, "ข", null, d(2026, 12, 20), d(2026, 12, 21)), o("ZZ", "x", "ก", null)] }, today: TODAY });
  ck("รอบหนึ่ง", [st(one, "M"), st(one, "N")], ["Remark", NONE]);
  const two = next(one, one.draftRows, [other], [], d(2026, 12, 30));
  const hs = (p, c) => get(p, c, "Status CPA", p.historyRows, p.historyHeader);
  ck("รอบสอง ไม่อยู่ทั้งสองไฟล์ ไป History ทั้งคู่ M เป็น Done", [names(two.completedRows), hs(two, "M"), hs(two, "N"), two.stats.nowhere], [[], "Done", NONE, 2]);
  const wait = next(two, two.draftRows, [other], [], d(2026, 12, 30));
  ck("ยังค้างขั้น Head DQM ใส่ซ้ำได้เท่าเดิม", [wait.draftRows, wait.completedRows, wait.historyRows], [two.draftRows, two.completedRows, two.historyRows]);
  const stamp = next(two, two.draftRows, [other], [t("M", "\t(30/12/26 09:00:00, Some One)"), t("N", "- (30/12/26 09:00:00, Some One)")], d(2026, 12, 31));
  ck("โผล่ใน Completed แบบไม่มีข้อความ: M มีข้อความเดิมถูกดึงกลับ N ไม่มีอยู่ History ต่อ", [names(stamp.completedRows), st(stamp, "M"), get(stamp, "M", "Rejected Reason"), get(stamp, "M", "Assign")], [["M"], "Done", "ขาดเอกสาร", "ก"]);
  const three = next(two, two.draftRows, [other], [t("M", NEWC), t("N", NEWC)], d(2026, 12, 31));
  ck("รอบสาม M จาก Done เป็น CWR พร้อมข้อความใหม่", [st(three, "M"), get(three, "M", "Rejected Reason")], [CWR, NEWC]);
  const team = (p) => ["Assign", "Submit Date CPA", "Mail Sent Date"].map((c) => get(p, "N", c)), want = ["ข", d(2026, 12, 20), d(2026, 12, 21)];
  ck("รอบสาม N กลับจาก History เป็น CWR พร้อมค่าที่คนกรอก", [st(three, "N"), ...team(three)], [CWR, ...want]);
  ck("ไม่นับเป็นงานใหม่ และแถวใน History ยังอยู่", [three.stats.new, three.stats.added, three.stats.returned, three.historyRows.filter((r) => r[0] === "N").length], [0, 0, 2, 1]);
  const alt = next(two, two.draftRows, [other, t("N", "ตีกลับ")], [], d(2026, 12, 31));
  ck("กลับมาอยู่ Review ก็ได้ค่าเดิม ไม่ใช่งานใหม่", [st(alt, "N"), ...team(alt), alt.stats.new, alt.stats.returned], ["Remark", ...want, 0, 1]);
  const four = next(three, three.draftRows, [other], [t("M", NEWC), t("N", NEWC)], d(2026, 12, 31));
  ck("ใส่ซ้ำได้เท่าเดิม", [four.draftRows, four.completedRows, four.historyRows], [three.draftRows, three.completedRows, three.historyRows]);
  // Re-Approved ที่คนเลือกกับรหัสเดียวหลาย Location ไป History แล้วกลับมาครบ
  const ml = K.plan({ task: cf([other]), completed: cf([]), prev: { header: PH, rows: [o("L", "x", "ก", CWR, null, null, "L1"), o("L", "x", "ข", "Re-App.", null, null, "L2"), o("ZZ", "x", "ก", null)] }, today: TODAY });
  const ml2 = next(ml, ml.draftRows, [other], [t("L")], d(2026, 12, 30));
  ck("หลาย Location กลับมาครบทุกแถว พร้อมสถานะที่คนเลือก", ml2.completedRows.map((r) => [r[0], r[1], r[4]]), [["L", "ก", CWR], ["L", "ข", "Re-Approved"]]);
  ck("กลับมาแล้วใส่ซ้ำได้เท่าเดิม", ((q) => [q.completedRows, q.historyRows])(next(ml2, ml2.draftRows, [other], [t("L")], d(2026, 12, 30))), [ml2.completedRows, ml2.historyRows]);
  // รหัสในชีต Completed กลับมาอยู่ Review
  const five = next(three, three.draftRows, [other, t("N", "ตีกลับอีก")], [t("M", NEWC)], d(2027, 1, 2));
  ck("กลับจากชีต Completed มา ReviewCompleted พร้อมค่าที่คนกรอก ไม่ค้างสองชีต", [names(five.draftRows), names(five.completedRows), st(five, "N"), ...team(five), five.stats.new], [["ZZ", "N"], ["M"], "Remark", ...want, 0]);
  const both = K.plan({ task: cf([other, t("M", "x")]), ...prevOf(three, [...three.draftRows, three.completedRows.find((r) => r[0] === "M").map((v, i) => (i === 1 ? "คนใหม่" : v))]), today: TODAY });
  ck("คนคัดลอกแถวไว้ทั้งสองชีต เหลือแถวเดียว ใช้ค่าจาก ReviewCompleted และแจ้ง", [names([...both.draftRows, ...both.completedRows]).filter((c) => c === "M").length, get(both, "M", "Assign"), both.conflicts.map((c) => [c.code, c.col])], [1, "คนใหม่", [["M", "Assign"]]]);
});

run("⑦ค ไม่ใส่ไฟล์ Completed", () => {
  const NEWC = "ok #Completed with Remark (30/12/26 09:00:00, Some One)", tk = (rows) => ({ header: TH, rows });
  const one = K.plan({ task: tk([t("M", "ขาดเอกสาร"), t("N"), t("K", "x")]), prev: { header: PH, rows: [o("M", null, "ก", null), o("N", null, "ข", null), o("K", "x", "ก", null), o("OLD", "x", "ก", "Done"), o("OLDC", CWR, "ก", CWR)] }, today: TODAY });
  ck("รอบหนึ่ง ของเก่าที่ทีมใส่ Done หรือ CWR ไม่นับว่าเพิ่งออก", [st(one, "M"), one.stats.unchecked], ["Remark", 0]);
  const two = K.plan({ task: tk([t("K", "x")]), ...prevOf(one), today: d(2026, 12, 30) });
  ck("รอบสอง ไม่ใส่ Completed M เป็น Done N ไป History", [st(two, "M"), inHist(two, "N")], ["Done", true]);
  ck("นับงานที่เพิ่งออกจาก Review และยังไม่ได้เทียบ", [two.stats.unchecked, two.stats.nowhere], [2, 0]);
  const same = K.plan({ task: tk([t("K", "x")]), ...prevOf(two), today: d(2026, 12, 30) });
  ck("รอบถัดไปไม่นับของเก่าซ้ำ", same.stats.unchecked, 0);
  const three = K.plan({ task: tk([t("K", "x")]), completed: tk([t("M", NEWC), t("N", NEWC)]), ...prevOf(two), today: d(2026, 12, 31) });
  ck("รอบสามใส่ Completed ได้ CWR ทั้งที่เคยเป็น Done และดึงกลับจาก History", [st(three, "M"), st(three, "N"), get(three, "N", "Assign"), three.stats.unchecked], [CWR, CWR, "ข", 0]);
});

run("⑧ แบ่งงาน", () => {
  const p = mk([t("A"), t("B"), t("N1"), t("N2")], [o("A", null, "ก", null), o("B", null, null, null), o("P", CWR, null, CWR)], { assignBlank: true });
  ck("แบ่งงานใหม่กับแถวเก่าที่ว่างใน Review ชีต Completed ไม่แบ่ง", p.toAssign.map((i) => p.draftRows[i][0]), ["B", "N1", "N2"]);
  ck("ปิดตัวเลือกแถวเก่า", mk([t("B"), t("N1")], [o("B", null, null, null)], { assignBlank: false }).toAssign, [1]);
  const r = K.assign(p, ["ก", "ข", "ค"], 1);
  ck("เฉลี่ยคนละ 1", Object.values(r.perPerson), [1, 1, 1]);
  ck("Date Assign เฉพาะที่แบ่งวันนี้", r.rows.map((x) => x[p.ix.dateAssign] === null), [true, false, false, false]);
  ck("Assign ว่างในชีต Completed ปล่อยว่าง", get(p, "P", "Assign"), null);
});

run("⑨ ตัวเลขสรุป", () => {
  const p = mk([t("A", "x"), t("B"), t("N", "x"), t("R", "x")], [o("A", "x", "ก", null), o("B", null, "ก", null), o("R", "x", "ข", "Re-App."), o("P", CWR, "ข", CWR), o("Q", "x", "ข", "Done"), o("S", "x", "ข", "Re-App."), o("H", null, "ค", "Done")]);
  const r = K.report(p, p.draftRows, ["ง"]);
  ck("ชีต ReviewCompleted", r.open, { total: 4, new: 1, Remark: 2, [NONE]: 1, "Re-Approved": 1 });
  ck("ชีต Completed", r.closed, { total: 3, new: 0, [CWR]: 1, Done: 1, "Re-Approved": 1 });
  ck("ไฟล์", r.file, { moved: 1, history: 1 });
  ck("รายคน", r.people.map((x) => [x.name, x.new, x.open, x.Remark, x[NONE], x["Re-Approved"], x.closed]), [["ก", 0, 2, 1, 1, 0, 0], ["ข", 0, 1, 0, 0, 1, 3], ["ง", 0, 0, 0, 0, 0, 0]]);
  const x = K.crosstab(p.draftHeader, p.draftRows, ["Assign", SUBMIT_IN]);
  ck("ตารางไขว้ หัว เฉพาะสถานะที่มี", x.cols, ["Re-Approved", "Remark", NONE]);
  ck("ตารางไขว้ แถวรวม", x.rows.at(-1), ["Grand Total", 1, 2, 1, 4]);
  ck("ตารางไขว้ คนแรก", x.rows.find((q) => q[0] === "ข"), ["ข", 1, null, null, 1]);
});

run("⑩ ตรวจไฟล์", () => {
  const c = K.checkFile("task", TH, [t("A"), t("a "), t(null)], [2, 3, 5]);
  ck("taskList รหัสซ้ำบอกทั้งคู่ และรหัสว่าง", [...c.byRow.keys()], [2, 3, 5]);
  ck("ไฟล์เดิมรหัสซ้ำได้", K.checkFile("prev", PH, [o("A", "x", "ก", "Done"), o("A", "x", "ก", null)]).issues, []);
  ck("ขาดคอลัมน์ที่ตัดสินกติกา", K.checkFile("prev", ["Contract Code", "Assign"], []).missing, ["Status CPA", "Rejected Reason"]);
  const sh = (name, header = PH) => ({ name, header, rows: [] });
  ck("เลือกครบสามชีต", [K.pickSources([sh("SummaryReviewCompleted", ["x"]), sh("Completed"), sh("History"), sh("ReviewCompleted")])].map((q) => [q.prev.name, q.closed.name, q.history.name])[0], ["ReviewCompleted", "Completed", "History"]);
  ck("ไฟล์เดิมชีตเดียว Complete", [K.pickSources([sh("Sheet9", ["x"]), sh("Complete")])].map((q) => [q.prev.name, q.closed])[0], ["Complete", null]);
  ck("ไฟล์ของหน้า Draft ต้องรู้ว่าผิดไฟล์", K.pickSources([sh("Draft"), sh("History")]).wrong, "draft");
  ck("คอลัมน์ที่ไม่ได้ใช้", K.plan({ task: { header: TH, rows: [] }, prev: { header: [...PH, "โน้ต"], rows: [] }, today: TODAY }).unused, ["โน้ต"]);
});

run("⑪ PivotTable มีคอลัมน์ Status CPA และหน้า Draft ได้ XML เดิม", () => {
  const p = mk([t("A", "x"), t("B")], [o("P", CWR, "ข", CWR)]), H = p.draftHeader, f = (n) => H.indexOf(n);
  const spec = { header: H, rows: all(p), source: { table: "tblReviewCompleted" }, rowCols: [f("Assign"), f(SUBMIT_IN)], dateCols: new Set([f(SUBMIT_IN)]), dataCol: 0, dataName: "จำนวนสัญญา", rowCaption: "Assign", lines: 6, at: "A1" };
  const x = PV.pivotXml({ ...spec, colCol: f("Status CPA"), colSeed: K.STATUS_CPA, width: 7 });
  ck("แกนคอลัมน์", [/axis="axisCol"/.test(x.table), x.table.includes(`<colFields count="1"><field x="${f("Status CPA")}"/></colFields>`), /ref="A1:G6"/.test(x.table), /firstDataRow="2"/.test(x.table)], [true, true, true, true]);
  ck("รายการเรียงตาม dropdown", [...x.cache.matchAll(/<s v="([^"]*)"\/>/g)].map((m) => m[1]).filter((v) => K.STATUS_CPA.includes(v)), K.STATUS_CPA);
  const y = PV.pivotXml(spec);
  ck("ไม่ส่ง colCol ได้แบบเดิม", [/axisCol|colFields/.test(y.table), /firstDataRow="1"/.test(y.table), /ref="A1:B6"/.test(y.table)], [false, true, true]);
});

console.log(`\n${F.length ? "❌" : "✅"} ผ่าน ${pass} ตก ${F.length}`);
if (F.length) { console.log(F.map((x) => "  ❌ " + x).join("\n")); process.exit(1); }
