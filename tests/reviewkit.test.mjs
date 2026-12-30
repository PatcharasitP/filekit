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
const TODAY = d(2026, 12, 29), CWR = "#Completed with Remark", NONE = null; // ยังไม่ทำ = Status CPA ว่าง (พี่ปอนด์ 30/12/2026 เลิกใช้ No Rejected Reason)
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
const prevOf = (p, rows = p.draftRows) => ({ prev: { name: "ReviewCompleted", header: p.draftHeader, rows }, closed: { name: K.SHEETS.completed, header: [...p.draftHeader, "Job Type"], rows: p.completedRows.map((r, i) => [...r, p.jobType[i]]) }, history: { name: "History", header: p.historyHeader, rows: p.historyRows.map((r) => [...r]) } });
// สถานะไม่ว่าแถวอยู่ชีตไหน
const stAny = (p, code) => st(p, code) ?? get(p, code, "Status CPA", p.historyRows, p.historyHeader);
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
  const two = (c) => [stAny(p, c), get(p, c, "Rejected Reason") ?? get(p, c, "Rejected Reason", p.historyRows, p.historyHeader)];
  ck("อยู่ทั้งสองไฟล์ใช้ Review", two("IN"), ["Remark", "ในไฟล์ Review"]);
  ck("Remark ที่จบด้วย CWR ใน Completed ได้สถานะและข้อความใหม่ ไม่ใช่ Done", two("C-CWR"), [NONE, NEWC]);
  ck("CWR ใน Completed มาก่อนค่าที่คนใส่", two("C-REAPP-CWR"), [NONE, NEWC]);
  ck("ไฟล์เก่าใส่ CWR แต่ taskList วันนี้ไม่มีข้อความจริงแล้ว = Done", two("C-HCWR"), ["Done", "ไม่มีคำ"]);
  ck("คนใส่ Re-Approved คงไว้", two("C-REAPP"), ["Re-Approved", "x"]);
  ck("ข้อความเดิมไม่ถูกวันที่กับชื่อเปล่าทับ = Done", two("C-TXT"), ["Done", "ขาดเอกสาร"]);
  ck("ข้อความจริงใน Completed แม้พิมพ์คำขาด = งานที่ยังไม่ทำ", two("C-ONLYC"), [NONE, "มีข้อความ #Completed with (10/11/26)"]);
  ck("ชีต CompletedRemark มีเฉพาะงานที่จบแบบมี remark ลำดับเดิม (พี่ปอนด์ 30/12/2026)", names(p.completedRows), ["C-CWR", "C-REAPP-CWR", "C-HCWR", "C-ONLYC", "NOWHERE", "NEW-CWR", "NEW-OTHER"]);
  ck("งาน remark ที่ไม่เจอใน taskList (Completed) แล้ว เลย 90 วัน = Done (พี่ปอนด์ 30/12/2026)", st(p, "NOWHERE"), "Done");
  ck("สถานะของแถวที่ไม่มีข้อความจริง คำนวณแบบเดิม", [stAny(p, "C-HIST"), stAny(p, "C-HDONE")], [NONE, "Done"]);
  ck("Job Type: Current = งานใน taskList (Completed) วันนี้ จำนวนแถวเท่าการ์ด , ที่เหลือ Old (พี่ปอนด์ 30/12/2026)", [p.completedRows.map((r, i) => `${r[0]} ${p.jobType[i]}`), p.jobType.filter((x) => x === "Current").length === K.report(p, p.draftRows).closed.total], [["C-CWR Current", "C-REAPP-CWR Current", "C-HCWR Old", "C-ONLYC Current", "NOWHERE Old", "NEW-CWR Current", "NEW-OTHER Current"], true]);
  ck("ไม่ใส่ไฟล์ Completed ใช้ Job Type เดิม , ไฟล์เก่าที่ไม่มีคอลัมน์นี้เว้นว่าง", [K.plan({ task: { header: TH, rows: [t("IN")] }, ...prevOf(p), today: TODAY }).jobType, mk([t("IN")], base).jobType], [p.jobType, [null, null]]);
  ck("จบแบบไม่มี remark ไป History", p.historyRows.map((r) => [r[0], r[p.historyHeader.indexOf("Status CPA")]]), [["C-REAPP", "Re-Approved"], ["C-TXT", "Done"], ["C-HIST", NONE], ["C-HDONE", "Done"], ["NOWHERE2", "Done"]]);
  const nf = mk([t("IN", "ในไฟล์ Review")], base);
  ck("ไม่ใส่ไฟล์ Completed อยู่ชีต Completed เฉพาะ CWR ที่เหลือรอที่ History", [names(nf.completedRows), names(nf.historyRows)], [["C-HCWR", "NOWHERE"], ["C-CWR", "C-REAPP-CWR", "C-REAPP", "C-TXT", "C-ONLYC", "C-HIST", "C-HDONE", "NOWHERE2"]]);
  ck("ไม่ใส่ไฟล์ Completed ไม่ตัดสินว่าเลย 90 วัน", st(nf, "NOWHERE"), NONE);
  const late = K.plan({ task: { header: TH, rows: [t("IN", "ในไฟล์ Review")] }, ...args, ...prevOf(nf), today: TODAY }), sorted = (rows) => rows.map((r) => JSON.stringify(r)).sort();
  ck("ใส่ไฟล์ Completed ช้าไปหนึ่งรอบ ได้แถวชุดเดียวกับใส่ตั้งแต่แรก", [sorted(late.completedRows), sorted(late.historyRows)], [sorted(p.completedRows), sorted(p.historyRows)]);
  ck("มีแต่วันที่กับชื่อ คงข้อความทุกตัวอักษร", [two("C-HIST")[1], two("C-TXT")[1]], [S, "ขาดเอกสาร"]);
  ck("ใหม่ใน Completed ดึงทุกงานที่มีข้อความจริง ว่างหรือมีแต่วันที่กับชื่อคือจบแล้ว ไม่ดึง (พี่ปอนด์ 30/12/2026)", [st(p, "NEW-CWR"), st(p, "NEW-OTHER"), st(p, "NEW-NONE"), p.stats.added, p.stats.notAdded], [NONE, NONE, undefined, 2, 1]);
  ck("แถวที่ดึงจาก Completed ไม่เข้าการแบ่งงาน", p.toAssign, []);
  const N = "(06/11/26 08:58:23, Duang W)";
  ck("รูปแบบที่จบแล้ว กับรูปแบบที่ยังเป็นงาน", ["", N, "- " + N, N + "\n" + N, "ไม่มีสัญญา Y21-Y24 " + N, "UNI:Internal:TYPE 5 REJECT COMPLETE เอกสาร: ขาดใบ " + N].map((v) => ["text", "cwr"].includes(K.reasonKind(v))), [false, false, false, false, true, true]);
  const q = K.plan({ task: { header: TH, rows: [t("IN", "ในไฟล์ Review")] }, ...args, ...prevOf(p), today: TODAY });
  ck("รอบสองได้เท่าเดิม", [q.draftRows, q.completedRows, q.historyRows, q.stats.added, q.stats.moved, q.stats.notAdded], [p.draftRows, p.completedRows, p.historyRows, 0, 0, 1]);
});

run("①ฉ ห้ามแก้ข้อความ Rejected Reason", () => {
  const raw = ["\t(29/12/26 09:24:17, Some  One) ", "- (01/12/26 09:02:09, Some One)", "  ขาด  เอกสาร\n", "#complete with Ramark "];
  const p = mk([t("R0", raw[0]), t("R1", raw[1]), t("R2", raw[2]), t("R3", raw[3])], [o("P0", raw[0], "ก", null), o("P1", raw[1], "ก", "Done"), o("P2", raw[2], "ก", null), o("P3", raw[3], "ก", null)]);
  const texts = (q) => [0, 1, 2, 3].map((i) => get(q, "R" + i, "Rejected Reason")).concat([get(q, "P3", "Rejected Reason")], [0, 1, 2].map((i) => get(q, "P" + i, "Rejected Reason", q.historyRows, q.historyHeader)));
  ck("ตรงต้นฉบับทุกตัวอักษรทั้งสามชีต", texts(p), [...raw, raw[3], raw[0], raw[1], raw[2]]);
  ck("สถานะ", ["R0", "R1", "R2", "P2", "P3"].map((c) => stAny(p, c)), [NONE, NONE, "Remark", NONE, NONE]);
  const q = K.plan({ task: { header: TH, rows: [t("R2", raw[2])] }, ...prevOf(p), today: d(2026, 12, 30) });
  ck("รอบถัดไปยังนับว่าไม่มี reason ออกจาก Review ไป History", [inHist(q, "R0"), inHist(q, "R1"), inHist(q, "R3"), st(q, "R3")], [true, true, false, NONE]);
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
  ck("ไม่อยู่ มีคำ = ยังไม่ทำ", st(p, "P-CWR"), NONE);
  ck("ไม่อยู่ มี reason = Done", stAny(p, "P-REM"), "Done");
  ck("ไม่อยู่ ไฟล์เก่าใส่ CWR = ยังไม่ทำ", st(p, "P-HCWR"), NONE);
  ck("ไม่อยู่ Done = คงไว้", stAny(p, "P-DONE"), "Done");
  ck("ไม่อยู่ Re-App. = Re-Approved", stAny(p, "P-REAPP"), "Re-Approved");
  ck("ไม่อยู่ สถานะว่าง มี reason คงว่าง", stAny(p, "P-BLANK"), NONE);
  ck("ไม่มีไฟล์ Completed: ชีต Completed มีเฉพาะ CWR", names(p.completedRows), ["P-CWR", "P-HCWR"]);
  ck("ที่เหลือรอที่ History ลำดับเดิม", names(p.historyRows), ["P-REM", "P-DONE", "P-REAPP", "P-BLANK", "H-DONE", "H-BLANK", "H-REM"]);
  const h = (c, col) => get(p, c, col, p.historyRows, p.historyHeader);
  ck("สถานะใน History", ["H-DONE", "H-BLANK", "H-REM"].map((c) => h(c, "Status CPA")), ["Done", NONE, "Done"]);
  ck("วันย้ายกับรอบ", [h("H-DONE", "Moved Out Date"), h("H-DONE", "Moved Out Round")], [TODAY, 1]);
  ck("จำนวน ReviewCompleted Completed ย้าย", [p.draftRows.length, p.stats.completed, p.stats.moved], [8, 2, 7]);
  ck("ReviewCompleted = แถวใน Review เท่านั้น", names(p.draftRows).map((c) => c.slice(0, 2)).join(""), "T-".repeat(8));
  ck("สมดุลแถวของไฟล์รอบก่อน", p.balance, { in: 16, review: 7, merged: 0, completed: 2, moved: 7, dup: 0, blankCode: 0, history: { in: 0, moved: 7, kept: 7, completed: 0, older: 0, dup: 0 } });
});

run("③ ลำดับคอลัมน์", () => {
  const p = mk([t("A")], []);
  ck("ReviewCompleted", p.draftHeader, ["Contract Code", "Assign", SUBMIT_IN, "Rejected Reason", "Status CPA", "Submit Date CPA", "Mail Sent Date", "Location Id", "Start Date", "Rejected By", "Date Assign"]);
  ck("History เพิ่มสองคอลัมน์ท้าย", p.historyHeader.slice(-3), ["Date Assign", "Moved Out Date", "Moved Out Round"]);
  ck("ชื่อชีต", K.SHEETS, { main: "ReviewCompleted", sumMain: "SummaryReviewCompleted", completed: "CompletedRemark", sumCompleted: "SummaryCompletedRemark", history: "History", sumHistory: "SummaryHistory", help: "How to fill" });
  ck("ชื่อไฟล์", K.outName(d(2026, 1, 5)), "completedContract 05-01-2026.xlsx");
  ck("dropdown ไม่มี #Completed with Remark , ชีต CompletedRemark มีแค่ Done (พี่ปอนด์ 30/12/2026)", [K.STATUS_CPA, K.STATUS_REMARK], [["Done", "Re-Approved", "Remark"], ["Done"]]);
  ck("ไม่มีคำ No Rejected Reason ใน How to fill , ไฟล์เก่าที่มีคำนี้อ่านเป็นว่าง", [JSON.stringify(K.helpRows(K.TEMPLATE_HEAD)).includes("No Rejected"), K.normStatus("No Rejected Reason"), K.normStatus(" no rejected reason ")], [false, null, null]);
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
  ck("สมดุล", p.balance, { in: 10, review: 4, merged: 2, completed: 2, moved: 0, dup: 2, blankCode: 0, history: { in: 0, moved: 0, kept: 0, completed: 0, older: 0, dup: 0 } });
  const w = mk([t("A")], [o("W", "x", "ก", "Done", null, null, "L1"), o("W", CWR, "ข", null, null, null, "L2"), o("V", "x", "ก", "Done", null, null, "L1"), o("V", null, "ข", null, null, null, "L2")]);
  ck("ตัดสินต่อรหัส แถวเดียวเป็น CWR พาทั้งรหัสไป Completed ไม่แยกสองชีต", [w.completedRows.map((r) => [r[0], r[1], r[4]]), names(w.historyRows)], [[["W", "ก", "Done"], ["W", "ข", NONE]], ["V", "V"]]);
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
  ck("ออกจาก taskList แล้วก็ยังเป็น Re-Approved รออยู่ History", ((q) => [stAny(q, "A"), inHist(q, "A"), names(all(q)).includes("A")])(again(three, three.draftRows, [t("B")])), ["Re-Approved", true, false]);
  // B ไม่มี reason ออกไป แล้วกลับมา แล้วออกอีก = รอบ 2
  const out1 = again(two, two.draftRows, [t("A", "ขาดเอกสาร")], d(2026, 12, 30));
  ck("ไม่มี reason ออกจาก taskList ไป History", [inHist(out1, "B"), st(out1, "B")], [true, undefined]);
  ck("Remark ที่ออกจาก taskList เป็น Done ข้อความเดิมอยู่ครบ", [stAny(out1, "N"), get(out1, "N", "Rejected Reason", out1.historyRows, out1.historyHeader)], ["Done", "ใหม่"]);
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
  ck("รอบสอง ไม่อยู่ทั้งสองไฟล์ ไป History ทั้งคู่ M เป็น Done", [names(two.completedRows), hs(two, "M"), hs(two, "N")], [[], "Done", NONE]);
  const wait = next(two, two.draftRows, [other], [], d(2026, 12, 30));
  ck("ยังค้างขั้น Head DQM ใส่ซ้ำได้เท่าเดิม", [wait.draftRows, wait.completedRows, wait.historyRows], [two.draftRows, two.completedRows, two.historyRows]);
  const stamp = next(two, two.draftRows, [other], [t("M", "\t(30/12/26 09:00:00, Some One)"), t("N", "- (30/12/26 09:00:00, Some One)")], d(2026, 12, 31));
  ck("โผล่ใน Completed แบบไม่มีข้อความ คือจบเรียบร้อย อยู่ History เท่าเดิม", [names(stamp.completedRows), stamp.historyRows], [[], two.historyRows]);
  const three = next(two, two.draftRows, [other], [t("M", NEWC), t("N", NEWC)], d(2026, 12, 31));
  ck("รอบสาม M จาก Done เป็นยังไม่ทำ พร้อมข้อความใหม่", [st(three, "M"), get(three, "M", "Rejected Reason")], [NONE, NEWC]);
  const team = (p) => ["Assign", "Submit Date CPA", "Mail Sent Date"].map((c) => get(p, "N", c)), want = ["ข", d(2026, 12, 20), d(2026, 12, 21)];
  ck("รอบสาม N กลับจาก History เป็นยังไม่ทำ พร้อมค่าที่คนกรอก", [st(three, "N"), ...team(three)], [NONE, ...want]);
  ck("ไม่นับเป็นงานใหม่ และไม่เหลือใน History", [three.stats.new, three.stats.added, three.stats.returned, names(three.historyRows)], [0, 0, 2, []]);
  const alt = next(two, two.draftRows, [other, t("N", "ตีกลับ")], [], d(2026, 12, 31));
  ck("กลับมาอยู่ Review ก็ได้ค่าเดิม ไม่ใช่งานใหม่", [st(alt, "N"), ...team(alt), alt.stats.new, alt.stats.returned], ["Remark", ...want, 0, 1]);
  const four = next(three, three.draftRows, [other], [t("M", NEWC), t("N", NEWC)], d(2026, 12, 31));
  ck("ใส่ซ้ำได้เท่าเดิม", [four.draftRows, four.completedRows, four.historyRows], [three.draftRows, three.completedRows, three.historyRows]);
  // Re-Approved ที่คนเลือกกับรหัสเดียวหลาย Location ไป History แล้วกลับมาครบ
  const ml = K.plan({ task: cf([other]), completed: cf([]), prev: { header: PH, rows: [o("L", "x", "ก", "Done", null, null, "L1"), o("L", "x", "ข", "Re-App.", null, null, "L2"), o("ZZ", "x", "ก", null)] }, today: TODAY });
  const ml2 = next(ml, ml.draftRows, [other], [t("L", "x")], d(2026, 12, 30));
  ck("หลาย Location กลับมาเป็นแถวเดียวเท่า taskList ชื่อแถวบน", [names(ml.historyRows), ml2.completedRows.map((r) => [r[0], r[1], r[4]]), ml2.historyRows], [["L", "L"], [["L", "ก", NONE]], []]);
  ck("กลับมาแล้วใส่ซ้ำได้เท่าเดิม", ((q) => [q.completedRows, q.historyRows])(next(ml2, ml2.draftRows, [other], [t("L", "x")], d(2026, 12, 30))), [ml2.completedRows, ml2.historyRows]);
  // รหัสในชีต Completed กลับมาอยู่ Review
  const five = next(three, three.draftRows, [other, t("N", "ตีกลับอีก")], [t("M", NEWC)], d(2027, 1, 2));
  ck("กลับจากชีต Completed มา ReviewCompleted พร้อมค่าที่คนกรอก ไม่ค้างสองชีต", [names(five.draftRows), names(five.completedRows), st(five, "N"), ...team(five), five.stats.new], [["ZZ", "N"], ["M"], "Remark", ...want, 0]);
  const both = K.plan({ task: cf([other, t("M", "x")]), ...prevOf(three, [...three.draftRows, three.completedRows.find((r) => r[0] === "M").map((v, i) => (i === 1 ? "คนใหม่" : v))]), today: TODAY });
  ck("คนคัดลอกแถวไว้ทั้งสองชีต เหลือแถวเดียว ใช้ค่าจาก ReviewCompleted และแจ้ง", [names([...both.draftRows, ...both.completedRows]).filter((c) => c === "M").length, get(both, "M", "Assign"), both.conflicts.map((c) => [c.code, c.col])], [1, "คนใหม่", [["M", "Assign"]]]);
});

run("⑦ค ไม่ใส่ไฟล์ Completed", () => {
  const NEWC = "ok #Completed with Remark (30/12/26 09:00:00, Some One)", tk = (rows) => ({ header: TH, rows });
  const one = K.plan({ task: tk([t("M", "ขาดเอกสาร"), t("N"), t("K", "x")]), prev: { header: PH, rows: [o("M", null, "ก", null), o("N", null, "ข", null), o("K", "x", "ก", null), o("OLD", "x", "ก", "Done"), o("OLDC", CWR, "ก", CWR)] }, today: TODAY });
  ck("รอบหนึ่ง CWR อยู่ Completed Done รอที่ History", [names(one.completedRows), names(one.historyRows)], [["OLDC"], ["OLD"]]);
  const two = K.plan({ task: tk([t("K", "x")]), ...prevOf(one), today: d(2026, 12, 30) });
  ck("รอบสอง M กับ N ออกจาก Review ไป History ทั้งคู่", [names(two.completedRows), names(two.historyRows), stAny(two, "M")], [["OLDC"], ["OLD", "M", "N"], "Done"]);
  const three = K.plan({ task: tk([t("K", "x")]), completed: tk([t("M", NEWC), t("N", NEWC)]), ...prevOf(two), today: d(2026, 12, 31) });
  ck("รอบสามใส่ Completed ย้ายจาก History เป็น CWR พร้อมชื่อคน", [st(three, "M"), st(three, "N"), get(three, "N", "Assign"), names(three.historyRows)], [NONE, NONE, "ข", ["OLD"]]);
});

run("⑦ง CompletedRemark เป็นขั้นสุดท้าย", () => {
  const cf = (rows) => ({ header: TH, rows }), K1 = t("K", "x"), day = (n) => d(2027, 1, n);
  const next = (p, tk, cp, today) => K.plan({ task: cf(tk), ...(cp ? { completed: cf(cp) } : {}), ...prevOf(p), today });
  const sheets = (p) => ["draftRows", "completedRows", "historyRows"].filter((n) => names(p[n]).includes("J"));
  const team = (p, rows = all(p), H = p.draftHeader) => ["Assign", "Submit Date CPA", "Mail Sent Date"].map((c) => get(p, "J", c, rows, H)), want = ["ก", day(1), day(2)];
  const one = K.plan({ task: cf([K1, t("J")]), prev: { header: PH, rows: [o("K", "x", "ก", null), o("J", null, "ก", null, day(1), day(2))] }, today: day(3) });
  const out = next(one, [K1], [], day(4));
  ck("ออกจาก Review ไป History", [sheets(out), team(out, out.historyRows, out.historyHeader)], [["historyRows"], want]);
  const clean = next(out, [K1], [t("J")], day(5));
  ck("โผล่ใน Completed แบบไม่มี reason อยู่ History เท่าเดิม", clean.historyRows, out.historyRows);
  const fin = next(out, [K1], [t("J", CWR)], day(5));
  ck("โผล่ใน Completed แบบมี remark ย้ายพร้อมค่าที่คนกรอก ไม่เหลือใน History", [sheets(fin), st(fin, "J"), team(fin)], [["completedRows"], NONE, want]);
  ck("สมดุล History", fin.balance.history, { in: 1, moved: 0, kept: 0, completed: 1, older: 0, dup: 0 });
  const same = next(fin, [K1], null, day(6)), gone = next(fin, [K1], [], day(6)), iS = fin.ix.status;
  ck("ไม่ใส่ไฟล์ Completed รอบถัดไป เท่าเดิมทุกช่อง", [same.draftRows, same.completedRows, same.historyRows], [fin.draftRows, fin.completedRows, fin.historyRows]);
  ck("หายจาก taskList Completed = Done อย่างเดียว ช่องอื่นเท่าเดิม และคงอยู่รอบถัดไป", [gone.completedRows, next(gone, [K1], [], day(7)).completedRows], Array(2).fill(fin.completedRows.map((r) => r.map((v, c) => (c === iS ? "Done" : v)))));
  const back = next(next(fin, [K1], null, day(6)), [K1, t("J", "ตีกลับ")], [t("J")], day(7));
  ck("กลับเข้า Review ได้ แม้ยังค้างในไฟล์ Completed", [sheets(back), st(back, "J"), team(back), back.stats.new], [["draftRows"], "Remark", want, 0]);

  /* ไฟล์ผลของ v284: CWR ค้างใน History , งานใน Completed มีแถวใน History ด้วย , งานที่อยู่ Review มีบันทึกใน History */
  const hr = (c, reason, who, status, dd, sub = null, loc = "L1") => [...o(c, reason, who, status, sub, null, loc), dd];
  const v284 = { prev: { name: "ReviewCompleted", header: PH, rows: [o("K", "x", "ก", null)] }, closed: { name: "Completed", header: PH, rows: [o("C", CWR, "ค", CWR)] },
    history: { name: "History", header: [...PH, "Moved Out Date"], rows: [hr("K", null, "ก", null, day(1)), hr("X", CWR, "เก่า", CWR, day(1)), hr("X", CWR, "ใหม่", CWR, day(2), day(1)), hr("C", null, "ค", null, day(1)), hr("Y", null, "ง", "Done", day(1)), hr("Q", "x", "ก", "Re-Approved", day(1), null, "L1"), hr("Q", CWR, "ข", CWR, day(1), null, "L2"), hr("Y", null, "ง", "Done", day(1))] } };
  const mig = K.plan({ task: cf([K1]), ...v284, today: day(5) });
  ck("ย้าย CWR จาก History กลับ Completed ใช้แถวรอบล่าสุด หลาย Location มาครบ", mig.completedRows.map((r) => [r[0], r[1], r[4], r[5]]), [["C", "ค", NONE, null], ["X", "ใหม่", NONE, day(1)], ["Q", "ก", "Re-Approved", null], ["Q", "ข", NONE, null]]);
  ck("History เหลืองานที่ยังไม่จบ กับบันทึกของงานที่กลับเข้า Review", names(mig.historyRows), ["K", "Y"]);
  ck("สมดุล History แยกแถวรอบเก่าและแถวซ้ำ", mig.balance.history, { in: 8, moved: 0, kept: 2, completed: 3, older: 2, dup: 1 });
  const mig2 = next(mig, [K1], null, day(6));
  ck("ใส่ซ้ำได้เท่าเดิม", [mig2.completedRows, mig2.historyRows], [mig.completedRows, mig.historyRows]);
  const nk = K.plan({ task: cf([K1]), ...v284, history: { ...v284.history, rows: [hr(null, "x", "ก", "Done", day(1))] }, today: day(5) });
  ck("แถว History ที่รหัสว่าง ไม่หายเงียบ", nk.historyRows.length, 1);
});

run("⑧ แบ่งงาน", () => {
  const p = mk([t("A"), t("B"), t("N1"), t("N2")], [o("A", null, "ก", null), o("B", null, null, null), o("P", CWR, null, CWR)], { assignBlank: true });
  ck("แบ่งงานใหม่กับแถวเก่าที่ว่างใน Review ชีต Completed ไม่แบ่ง", p.toAssign.map((i) => p.draftRows[i][0]), ["B", "N1", "N2"]);
  ck("ปิดตัวเลือกแถวเก่า", mk([t("B"), t("N1")], [o("B", null, null, null)], { assignBlank: false }).toAssign, [1]);
  const r = K.assign(p, ["ก", "ข", "ค"], 1);
  ck("เฉลี่ยคนละ 1", Object.values(r.perPerson), [1, 1, 1]);
  ck("Date Assign เฉพาะที่แบ่งวันนี้", r.rows.map((x) => x[p.ix.dateAssign] === null), [true, false, false, false]);
  ck("งานในชีต Completed ที่ไม่อยู่ในไฟล์ taskList (Completed) วันนี้ ไม่แบ่ง", [get(p, "P", "Assign"), p.loose], [null, []]);
});

run("⑧ ข แบ่งงาน #Completed with Remark (พี่ปอนด์ 30/12/2026)", () => {
  // M เก่าไม่มีชื่อสองแถว , H เก่ามีชื่อแถวเดียวในสอง , D เลือก Done แล้ว , O มีชื่อ , N1 ถึง N4 ใหม่ (N4 ไม่มีคำ) , Z ว่าง , S มีแต่วันที่กับชื่อ
  const p = mk([t("A"), t("R1"), t("R2"), t("R3"), t("R4")], [o("A", null, "ก", null), o("M", CWR, null, CWR, null, null, "L1"), o("M", CWR, null, CWR, null, null, "L2"), o("H", CWR, null, CWR, null, null, "L1"), o("H", CWR, "ก", CWR, null, null, "L2"), o("D", CWR, null, "Done"), o("O", CWR, "ข", CWR)],
    { completed: { header: TH, rowNos: [2, 3, 4, 5, 6, 7, 8, 9, 10, 12], rows: [t("N1", CWR), t("O", CWR), t("Z"), t("M", CWR), t("H", CWR), t("D", CWR), t("N2", CWR), t("S", "\t(29/12/26 09:24:17, Some One)"), t("N3", CWR), t("N4", "ไม่มีสัญญา Y21-Y24")] } });
  const code = (j) => p.completedRows[p.loose[j].at[0]][0], ia = p.ix.assign, id = p.ix.dateAssign;
  ck("แบ่งเฉพาะงานที่ยังไม่มีชื่อและยังไม่ทำ พร้อมแถวใน Excel", p.loose.map((x, j) => [code(j), x.at.length, x.row]), [["N1", 1, 2], ["M", 1, 5], ["N2", 1, 8], ["N3", 1, 10], ["N4", 1, 12]]);
  const before = JSON.stringify(p.completedRows), people = ["ก", "ข", "ค"], uneven = [];
  for (let seed = 1; seed <= 60; seed++) {
    const a = K.assign(p, people, seed), s = K.shareLoose(p, a, people, seed), one = people.map((x) => s.who.filter((w) => w === x).length), both = one.map((x, k) => x + (a.perPerson[people[k]] || 0));
    if (Math.max(...one) - Math.min(...one) > 1 || Math.max(...both) - Math.min(...both) > 1 || both.reduce((x, y) => x + y) !== 9) uneven.push([seed, one, both]);
  }
  ck("60 รอบ แต่ละกล่องและสองกล่องรวมกันห่างไม่เกิน 1", uneven.slice(0, 2), []);
  const a = K.assign(p, people, 7), s = K.shareLoose(p, a, people, 7), rows = (c) => s.completedRows.filter((r) => r[0] === c);
  ck("รหัสที่ไฟล์เดิมมีสองแถวเหลือแถวเดียว Date Assign วันนี้ Status ยังว่าง", [rows("M").length, rows("M").every((r) => r[ia] === s.who[1] && r[id] === p.today && r[p.ix.status] === NONE)], [1, true]);
  ck("แถวที่ไม่ได้แบ่งคงเดิมทุกช่อง", ["H", "D", "O"].flatMap((c) => rows(c)), ["H", "D", "O"].flatMap((c) => p.completedRows.filter((r) => r[0] === c)));
  ck("ไม่แก้ผลเดิม", JSON.stringify(p.completedRows) === before, true);
  const picked = K.shareLoose(p, a, people, 7, { 0: "ง", 2: "" });
  ck("เลือกชื่อเอง ว่างได้ แถวอื่นไม่ถูกแบ่งใหม่", [picked.who, picked.completedRows[p.loose[2].at[0]][id]], [["ง", s.who[1], null, s.who[3], s.who[4]], null]);
  ck("ไม่ติ๊กใครเลย ไม่มีชื่อ", K.shareLoose(p, K.assign(p, [], 7), [], 7).who, [null, null, null, null, null]);
  const rep = K.report(p, a.rows, [], s.completedRows);
  ck("งานรายคนนับหลังแบ่ง เหลือไม่มีชื่อเฉพาะงานที่ทำแล้ว", [rep.closedPeople.map((x) => x.name).sort(), rep.closedPeople.find((x) => x.name === "(ไม่มีชื่อ)").pending, rep.closed], [["(ไม่มีชื่อ)", "ก", "ข", "ค"], 0, { total: 8, new: 4, old: 4, done: 1, pending: 7 }]);
  ck("ไม่ใส่ไฟล์ Completed ไม่มีอะไรให้แบ่ง", mk([t("A")], [o("P", CWR, null, CWR)]).loose, []);
  const again = K.plan({ task: { header: TH, rows: [t("A")] }, completed: { header: TH, rows: [t("N1", CWR), t("M", CWR)] }, prev: { name: "ReviewCompleted", header: p.draftHeader, rows: [] }, closed: { name: "Completed", header: p.draftHeader, rows: s.completedRows }, today: new Date(2027, 0, 6) });
  ck("รอบถัดไปชื่อคงเดิม ไม่แบ่งซ้ำ", [again.loose, again.completedRows.filter((r) => r[0] === "N1").map((r) => [r[ia], r[id]])], [[], [[s.who[0], p.today]]]);
});

run("⑨ ตัวเลขสรุป", () => {
  const p = mk([t("A", "x"), t("B"), t("N", "x"), t("R", "x")], [o("A", "x", "ก", null), o("B", null, "ก", null), o("R", "x", "ข", "Re-App."), o("P", CWR, "ข", CWR), o("Q", "x", "ข", "Done"), o("S", "x", "ข", "Re-App."), o("U", null, "ข", null), o("H", null, "ค", "Done")], { completed: { header: TH, rows: ["Q", "S", "U"].map((c) => t(c)) } });
  const r = K.report(p, p.draftRows, ["ง"]);
  ck("ชีต ReviewCompleted", r.open, { total: 4, new: 1, old: 3, done: 3, pending: 1, Remark: 2, Done: 0, "Re-Approved": 1 });
  ck("ไฟล์ Completed ไม่มี #Completed with Remark เลย ไม่มีงาน", r.closed, { total: 0, new: 0, old: 0, done: 0, pending: 0 });
  const w = mk([t("A")], [o("P", CWR, "ก", CWR), o("D", CWR, "ก", "Done"), o("D", CWR, "ก", "Done"), o("OLD", CWR, "ก", CWR), o("Q", null, "ก", null)], { completed: { header: TH, rows: [t("P", CWR), t("D", CWR), t("N", CWR), t("Q"), t("Z"), t("S", "\t(29/12/26 09:24:17, Some One)"), t("TXT", "ไม่มีสัญญา Y21-Y24")] } });
  ck("การ์ดแถวสองนับเฉพาะ #Completed with Remark ในไฟล์วันนี้ คนเลือก Done แล้วนับเป็นทำแล้ว (พี่ปอนด์ 30/12/2026)", K.report(w, w.draftRows).closed, { total: 4, new: 2, old: 2, done: 1, pending: 3 });
  const day = (c, x) => { const q = t(c, CWR); q[TH.indexOf(SUBMIT_IN)] = x; return q; };
  const v = mk([t("A")], [o("P", CWR, "ก", CWR), o("E", CWR, "ก", CWR), o("D", CWR, "ก", "Done"), o("X", CWR, "ข", CWR)], { completed: { header: TH, rows: [day("P", new Date(2026, 9, 5)), day("E", new Date(2026, 9, 28)), day("D", new Date(2026, 9, 1)), day("X", null), day("N", new Date(2026, 11, 3))] } });
  ck("งานรายคนของ #Completed with Remark รายเดือน วันที่จากไฟล์ SMT งานไม่มีชื่ออยู่ท้าย (พี่ปอนด์ 30/12/2026)", K.report(v, v.draftRows).closedPeople?.map((x) => [x.name, x.new, x.open, x.pending, x.days.map((d) => [d.day && d.day.getMonth() + 1, d.n])]), [["ก", 0, 3, 2, [[10, 2]]], ["ข", 0, 1, 1, [[null, 1]]], ["(ไม่มีชื่อ)", 1, 1, 1, [[12, 1]]]]);
  ck("ไม่ใส่ไฟล์ Completed ไม่มีการ์ดแถวสอง", K.report(mk([t("A")], [o("P", CWR, "ก", CWR)]), []).closed, null);
  ck("ไฟล์", r.file, { moved: 4, history: 4 });
  ck("รายคน", r.people.map((x) => [x.name, x.new, x.open, x.pending]), [["ก", 0, 2, 1], ["ข", 0, 1, 0], ["ง", 0, 0, 0]]);
  // วันที่เข้า Review ของงานที่ยังไม่ทำ แบบหน้า Draft (พี่ปอนด์ 30/12/2026)
  const q = mk([t("A"), t("B"), t("C"), t("D"), t("E", "x")], ["A", "B", "C", "D", "E"].map((c) => o(c, c === "E" ? "x" : null, "ก", null)));
  const iIn = q.draftHeader.indexOf(SUBMIT_IN), at = { A: new Date(2026, 11, 29, 8), B: new Date(2026, 11, 28, 9), C: new Date(2026, 11, 28, 17), D: null, E: new Date(2026, 11, 1) };
  for (const x of q.draftRows) x[iIn] = at[x[0]];
  ck("วันที่เข้า Review เฉพาะงานที่ยังไม่ทำ วันเก่าก่อน ไม่มีวันที่อยู่ท้าย", K.report(q, q.draftRows).people[0].days?.map((d) => [d.day && d.day.getDate(), d.n]), [[28, 2], [29, 1], [null, 1]]);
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

// ชีต Summary แบบเดียวกับ Draft (พี่ปอนด์ 30/12/2026 ส่งภาพ SummaryDraft กับ SummaryHistory มาให้ทำตาม)
{
  const { summaries } = await import("../completedcontract-cpa/reviewbook.js");
  const p = mk([t("A", "x"), t("B"), t("C")], [o("A", "x", "ก", "ค้าง Remark"), o("B", null, "ก", null), o("C", null, "ข", null), o("P", CWR, "ข", CWR), o("Q", null, "ข", null)], { completed: { header: TH, rows: [t("Q"), t("P", CWR)] } });
  const [a, b, c] = summaries ? summaries(p.draftHeader, p.draftRows, p.completedRows, p.historyHeader, p.historyRows) : [{}, {}, {}];
  ck("SummaryReviewCompleted ตัวกรองว่าง หัวแบบ Draft นับเฉพาะยังไม่ทำ", [a.header, a.rows?.[1], a.rows?.at(-1)], [["Status CPA", "(blank)"], ["Assign / Submit Date to ReviewCompleted", "ยังไม่ทำ (Status CPA ว่าง)"], ["รวม", 2]]);
  ck("SummaryCompletedRemark แบบเดียวกัน ยังไม่ทำ = ว่าง", [b.header, b.rows?.[1], b.rows?.at(-1)], [["Status CPA", "(blank)"], ["Assign / Submit Date to ReviewCompleted", "ยังไม่ทำ (Status CPA ว่าง)"], ["รวม", 1]]);
  ck("SummaryHistory ตัวกรองมีค่า แยก Submit Date CPA", [c.header, c.rows?.[1]], [["Status CPA", "(Multiple Items)"], ["Assign / Submit Date CPA", "ทำแล้ว (Status CPA มีค่า)"]]);
  ck("ตัวกรอง SummaryCompleted ติ๊กค่าเดียว ค่าใหม่ไม่หลุดเข้ายอด", [(b.pivot?.table.match(/<item x="\d+"\/>/g) || []).length > 0, /includeNewItemsInFilter/.test(b.pivot?.table), /includeNewItemsInFilter/.test(c.pivot?.table)], [true, false, true]);
  ck("เป็น PivotTable ที่มีตัวกรอง Status CPA ไม่มีแกนคอลัมน์", [a, b, c].map((s) => [/<pageField fld=/.test(s.pivot?.table), /colFields/.test(s.pivot?.table)]), [[true, false], [true, false], [true, false]]);
}

// พี่ปอนด์ 30/12/2026: สีหัวชีตสรุปต้องเหมือน Template ของหน้า Draft ; ไฟล์ไม่มี theme แล้ว Excel ใช้ชุดสีของเครื่อง หัวฟ้าเข้มกว่า
{
  const { buildTemplate } = await import("../completedcontract-cpa/reviewbook.js");
  const JZ = (await import("module")).createRequire(import.meta.url)("../vendor/jszip.min.js");
  const z = await JZ.loadAsync(await (await buildTemplate()).arrayBuffer()), rd = (f) => (z.file(f) ? z.file(f).async("string") : "");
  ck("ไฟล์ผลมีชุดสีเดียวกับ Template หน้า Draft", [/<a:accent1><a:srgbClr val="4F81BD"\/>/.test(await rd("xl/theme/theme1.xml")), /theme\/theme1\.xml/.test(await rd("xl/_rels/workbook.xml.rels")), /\/xl\/theme\/theme1\.xml/.test(await rd("[Content_Types].xml"))], [true, true, true]);
}

// พี่ปอนด์ 30/12/2026: #Completed with Remark คือรีบปิดไปก่อน ยังต้องตามแก้ ; แก้เสร็จคนเลือก Done แล้วเว็บห้ามทับ จนกว่า SMT จะมีข้อความใหม่
{
  const old = "ขาดเอกสาร #Completed with Remark\t(10/11/26 14:40:37, A B)", f = (a) => K.closedStatus({ old: "Done", closed: true, ...a });
  ck("คนเลือก Done ข้อความใน SMT เหมือนเดิม คง Done", f({ reason: old, done: old }).status, "Done");
  ck("ต่างแค่ช่องว่างหรือขึ้นบรรทัด ยังถือว่าเหมือนเดิม", f({ reason: old, done: old.replace(" #", "\r\n#") }).status, "Done");
  ck("เลยช่วงที่ SMT แสดงแล้ว คง Done", f({ reason: old, done: undefined }).status, "Done");
  ck("SMT มีข้อความใหม่ กลับเป็นยังไม่ทำ ใช้ข้อความใหม่", f({ reason: old, done: "ลายเซ็นผิด " + old }), { status: NONE, reason: "ลายเซ็นผิด " + old });
  ck("Done ที่เว็บใส่ตอนออกจาก Review ไม่นับว่าคนเลือก", K.closedStatus({ old: "Done", reason: "ขาดเอกสาร", done: "ขาดเอกสาร" }).status, NONE);
}

run("⑪ Done ที่คนเลือกในชีต ReviewCompleted (พี่ปอนด์ 30/12/2026 ตรวจแล้วไม่ติดอะไรแต่ยังคาอยู่ในกล่อง)", () => {
  const p = mk([t("A"), t("B", "x"), t("C")], [o("A", null, "ก", "Done"), o("B", null, "ก", "Done"), o("C", null, "ก", null)]);
  ck("ไม่มี Rejected Reason คง Done , มีเมื่อไหร่กลับเป็น Remark , ไม่ได้เลือกยังเป็นยังไม่ทำ", [st(p, "A"), st(p, "B"), st(p, "C")], ["Done", "Remark", NONE]);
  const r = K.report(p, p.draftRows);
  ck("Done นับเป็นทำแล้ว", [r.open.done, r.open.pending, r.open.Done], [2, 1, 1]);
});

run("⑫ หลุดจากกล่องแล้ว เปลี่ยนเป็น Done เฉพาะ Remark อย่างอื่นคงเดิม (พี่ปอนด์ 30/12/2026)", () => {
  const list = [["REM", "Remark"], ["OLDREM", "ค้าง Remark"], ["BLANK", null], ["REAPP", "Re-Approved"], ["DONE", "Done"], ["CWR", CWR], ["TXT", null]];
  const rows = () => list.map(([c, s]) => o(c, c === "TXT" ? "ขาดเอกสาร" : null, "ก", s));
  const want = ["Done", "Done", null, "Re-Approved", "Done", NONE, null];
  const a = mk([t("IN")], rows()), any = (p, c) => [...p.completedRows, ...p.historyRows].find((r) => r[0] === c)[p.ix.status];
  ck("ไม่เจอในทั้งสองไฟล์", list.map(([c]) => any(a, c)), want);
  const b = mk([t("IN")], rows(), { completed: { header: TH, rows: list.map(([c]) => t(c)) } });
  ck("เจอใน Completed แบบไม่มีข้อความ งานที่ไฟล์เก่าใส่ CWR คือเสร็จแล้ว", list.map(([c]) => any(b, c)), want.map((v, i) => (list[i][0] === "CWR" ? "Done" : v)));
  // รหัสเดียวหลายแถวรวมเป็นแถวเดียว: ช่องที่ว่างเติมจากแถวล่าง ชื่อแถวบนชนะ ยังมีแถวที่ไม่ทำ = ยังไม่ทำ ; รหัสที่ไม่อยู่ใน taskList วันนี้คงทุกแถว
  const j = mk([t("IN")], [o("J", CWR, null, "Done", null, null, "L1"), o("J", CWR, "ข", CWR, d(2026, 12, 9), null, "L2"), o("D", CWR, "ก", "Done", null, null, "L1"), o("D", CWR, "ก", "Done", null, null, "L2"), o("Z", CWR, "ก", CWR, null, null, "L1"), o("Z", CWR, "ก", CWR, null, null, "L2")], { completed: { header: TH, rows: [t("J", CWR), t("D", CWR)] } });
  ck("รวมแถวแล้วไม่มีค่าหาย", [j.completedRows.map((r) => [r[0], r[1], r[j.ix.status], r[5]]), j.jobType, j.balance.merged], [[["J", "ข", NONE, d(2026, 12, 9)], ["D", "ก", "Done", null], ["Z", "ก", "Done", null], ["Z", "ก", "Done", null]], ["Current", "Current", "Old", "Old"], 2]);
  // ไฟล์ผลก่อน v293 ชีตชื่อ Completed มีงานที่จบเรียบร้อยปนอยู่ แยกออกไป History ค่าที่คนกรอกอยู่ครบ
  const old = K.plan({ task: { header: TH, rows: [t("IN")] }, completed: { header: TH, rows: [t("RM", CWR), t("OK"), t("DN", CWR)] }, prev: { name: "ReviewCompleted", header: PH, rows: [] },
    closed: { name: "Completed", header: PH, rows: [o("RM", CWR, "ก", CWR), o("OK", null, "ข", "Done", d(2026, 12, 9)), o("DN", CWR, "ค", "Done"), o("OLD90", CWR, "ก", CWR)] }, today: TODAY });
  ck("อ่านไฟล์ผลรุ่นก่อนได้ เหลือแต่งาน remark", [old.completedRows.map((r) => [r[0], r[1], r[old.ix.status]]), old.historyRows.map((r) => [r[0], r[1], r[old.ix.status], r[5]])], [[["RM", "ก", NONE], ["DN", "ค", "Done"], ["OLD90", "ก", "Done"]], [["OK", "ข", "Done", d(2026, 12, 9)]]]);
  ck("เลือกชีตจากไฟล์ทั้งสองรุ่น", ["CompletedRemark", "Completed"].map((n) => K.pickSources(["ReviewCompleted", n, "History"].map((name) => ({ name, header: PH, rows: [] }))).closed?.name), ["CompletedRemark", "Completed"]);
});

console.log(`\n${F.length ? "❌" : "✅"} ผ่าน ${pass} ตก ${F.length}`);
if (F.length) { console.log(F.map((x) => "  ❌ " + x).join("\n")); process.exit(1); }
