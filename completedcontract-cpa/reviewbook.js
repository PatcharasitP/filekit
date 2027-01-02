// เนื้อไฟล์ผลของหน้า CPA Completed Contract : 7 ชีต Template และไฟล์ Error ไม่แตะ DOM node เรียกตรงได้
import * as K from "./reviewkit.js";
import { pivotXml, tableOk } from "../draftcontract-cpa/pivot.js";
import { tally, PENDING_HEAD, DONE_HEAD } from "../draftcontract-cpa/cpakit.js";
import { writeWorkbook, S as XS, DATE_FMT_ID } from "../src/xlsxstream.js";

const { COL, SHEETS, STATUS_CPA, STATUS_REMARK, SUBMIT_IN } = K;
const HELP_HEAD = ["Column", "Required", "Type", "Example"], HELP_COLS = [48, 10, 60, 26];
const tone = (h) => (h === COL.key ? XS.need : XS.opt);
const widths = (header, rows) => header.map((h, c) => {
  let n = String(h).length;
  for (let k = 0; k < Math.min(rows.length, 2000); k++) { const v = rows[k][c]; n = Math.max(n, v == null ? 0 : v instanceof Date ? 10 : String(v).length); }
  return Math.min(46, Math.max(9, n + 2));
});
/* ห้ามแก้ข้อความของคนใช้: XML ตัด \r ทิ้งเอง และ Excel อ่าน _x000D_ เป็นอักขระพิเศษ จึงเขียนเป็นรหัสหนีของ Excel ให้อ่านกลับได้ตรงทุกตัวอักษร */
const UNSAFE = new Date(1900, 2, 1); // วันที่ก่อนนี้ตัวเขียนไฟล์เขียนเป็นเลขวันไม่ได้ เขียนเป็นข้อความที่ตาเห็น
const rawCell = (v) => (typeof v === "string" ? v.replace(/_(?=x[0-9A-Fa-f]{4}_)/g, "_x005F_").replace(/\r/g, "_x000D_") : v instanceof Date && v < UNSAFE ? K.showValue(v) : v);
const rawText = (r) => (r.some((v) => (typeof v === "string" && (v.includes("\r") || v.includes("_x"))) || (v instanceof Date && v < UNSAFE)) ? r.map(rawCell) : r);
function dataSheet(name, header, rows, dropdown, tail = null) { // tail = ค่าคอลัมน์สุดท้ายรายแถว
  const cols = tail ? [...widths(header.slice(0, -1), rows), ...widths(header.slice(-1), tail.slice(0, 2000).map((v) => [v]))] : widths(header, rows);
  const sh = { name, header, rows: rows.map(rawText), ...(tail ? { tail: tail.map(rawCell) } : {}), cols, blankSpaces: true, autofilter: true, headStyles: header.map(tone) };
  if (dropdown) {
    const toRow = Math.min(1048576, Math.max(5000, rows.length + 1000));
    sh.validations = [{ col: header.indexOf(COL.status), type: "list", list: dropdown, title: COL.status, error: `เลือกจากรายการ ${dropdown.join(", ")} หรือเว้นว่าง`, toRow },
      ...[COL.submit, COL.mail].map((c) => ({ col: header.indexOf(c), type: "date", title: "วันที่", error: "กรอกเป็นวันที่ เช่น 02/12/2026", toRow }))];
  }
  return sh;
}
/* ชีต Summary แบบเดียวกับหน้า Draft (พี่ปอนด์ 30/12/2026): PivotTable จริง ตัวกรอง Status CPA แถว Assign แล้ววันที่ นับ Contract Code
   pick = blank ยังไม่ทำใน Review , cwr ยังต้องตามแก้ใน Completed , filled ทำแล้วใน History ; ค่าที่เขียนไว้ก่อนใช้ในโปรแกรมที่ไม่คำนวณ Pivot , Excel คำนวณทับเองตอนเปิด */
const PICK = {
  blank: { keep: (k) => k === null, shown: "(blank)", name: PENDING_HEAD },
  filled: { keep: (k) => k !== null, shown: "(Multiple Items)", name: DONE_HEAD },
};
function summarySheet(name, src, tname, dateName, pick, no) {
  const { keep, shown, name: dataName } = PICK[pick], H = src.header, d = H.indexOf(dateName), st = H.indexOf(COL.status);
  const sm = tally(H, src.rows, dateName, pick !== "blank", `ไม่พบคอลัมน์ ${dateName}`);
  const head = [`Assign / ${dateName === SUBMIT_IN ? "Submit Date to ReviewCompleted" : dateName}`, dataName];
  const table = tableOk(H);
  if (table) src.table = { name: tname };
  return { name, header: [COL.status, shown], rows: [[], head, ...sm.rows], cols: [44, 28],
    pivot: pivotXml({ header: H, rows: src.rows, source: table ? { table: tname } : { ref: `A1:${colName(H.length - 1)}${src.rows.length + 1}`, sheet: src.name }, rowCols: [H.indexOf(COL.assign), d], dateCols: new Set([d]),
      page: { col: st, keep, seed: STATUS_CPA }, dataCol: H.indexOf(COL.key), dataName, rowCaption: head[0], lines: 1 + sm.rows.length, dateFmt: DATE_FMT_ID, name: "Pivot" + name, cacheId: no }) };
}
const colName = (c) => { let s = ""; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
function book(H, rows, completedRows, HH, historyRows, jobType = []) {
  const main = dataSheet(SHEETS.main, H, rows, STATUS_CPA), done = dataSheet(SHEETS.completed, [...H, COL.job], completedRows, STATUS_REMARK, completedRows.map((_, i) => jobType[i] ?? null)), hist = dataSheet(SHEETS.history, HH, historyRows, null);
  return [main, summarySheet(SHEETS.sumMain, main, "tblReviewCompleted", SUBMIT_IN, "blank", 1), done, summarySheet(SHEETS.sumCompleted, done, "tblCompletedRemark", SUBMIT_IN, "blank", 2),
    hist, summarySheet(SHEETS.sumHistory, hist, "tblHistory", COL.submit, "filled", 3), { name: SHEETS.help, header: HELP_HEAD, rows: K.helpRows([...H, COL.job, ...HH.slice(H.length)]), cols: HELP_COLS }];
}
export const summaries = (...a) => book(...a).filter((s) => s.pivot);

export const buildFile = (p, res, onProgress) => writeWorkbook(book(p.draftHeader, res.rows, res.completedRows || p.completedRows, p.historyHeader, p.historyRows, p.jobType), { onProgress, theme: true });
/** ไฟล์แจกงานใหม่ เฉพาะ taskList (Waiting Review Completed) เลขแถวใน taskList แล้วตามด้วยทุกคอลัมน์ของชีต ReviewCompleted (พี่ปอนด์ 01/01/2027) */
export const buildNew = (header, rows) => writeWorkbook([dataSheet(SHEETS.main, header, rows, null)], { theme: true });
export const buildTemplate = () => writeWorkbook(book(K.TEMPLATE_HEAD, [], [], [...K.TEMPLATE_HEAD, COL.moved, COL.round], []), { theme: true });
/** ไฟล์ Error = ทุกชีตที่อ่านจากไฟล์นั้น แถวเดิมที่เลขแถวเดิม ต่อด้วยคอลัมน์ ERROR ; ต้องครบทุกชีต แก้แล้วใส่กลับข้อมูลชีตอื่นจะได้ไม่หาย */
export function buildErrors(sheets) {
  const out = sheets.map(({ name, header, rows, rowNos, check }) => {
    const H = [...header, "ERROR"], lines = [], err = new Map();
    rows.forEach((row, i) => {
      const at = rowNos[i] - 2, msg = check.byRow.get(rowNos[i]);
      while (lines.length < at) lines.push([]);
      lines[at] = rawText([...row, msg ? `Row ${rowNos[i]}: ${msg}` : null]);
      if (msg) err.set(at, header.length);
    });
    return { name, header: H, rows: lines, cols: [...widths(header, rows), 60], headStyles: H.map((h) => (h === "ERROR" ? XS.need : tone(h))), errCells: err, autofilter: true };
  });
  return writeWorkbook([...out, { name: SHEETS.help, header: HELP_HEAD, rows: K.helpRows(sheets[0].header), cols: HELP_COLS }], { theme: true });
}
