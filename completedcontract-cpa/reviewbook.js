// เนื้อไฟล์ผลของหน้า CPA Completed Contract : 7 ชีต Template และไฟล์ Error ไม่แตะ DOM node เรียกตรงได้
import * as K from "./reviewkit.js";
import { pivotXml, tableOk } from "../draftcontract-cpa/pivot.js";
import { writeWorkbook, S as XS, DATE_FMT_ID } from "../src/xlsxstream.js";

const { COL, SHEETS, STATUS_CPA, SUBMIT_IN } = K;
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
function dataSheet(name, header, rows, dropdown) {
  const sh = { name, header, rows: rows.map(rawText), cols: widths(header, rows), blankSpaces: true, autofilter: true, headStyles: header.map(tone) };
  if (dropdown) {
    const toRow = Math.min(1048576, Math.max(5000, rows.length + 1000));
    sh.validations = [{ col: header.indexOf(COL.status), type: "list", list: STATUS_CPA, title: COL.status, error: `เลือกจากรายการ ${STATUS_CPA.join(", ")}`, toRow },
      ...[COL.submit, COL.mail].map((c) => ({ col: header.indexOf(c), type: "date", title: "วันที่", error: "กรอกเป็นวันที่ เช่น 02/12/2026", toRow }))];
  }
  return sh;
}
/* ชีตสรุปเป็น PivotTable จริง คอลัมน์ Status CPA นับ Contract Code ; ค่าที่เขียนไว้ก่อนใช้ในโปรแกรมที่ไม่คำนวณ Pivot , Excel คำนวณทับเองตอนเปิด */
const DATA_NAME = "จำนวนสัญญา";
function pivotSheet(name, src, tname, rowCols, no) {
  const H = src.header, at = rowCols.map((c) => H.indexOf(c)), x = K.crosstab(H, src.rows, rowCols), caption = rowCols.join(" / ");
  const sh = { name, header: [DATA_NAME, COL.status], rows: [[caption, ...x.cols, K.GRAND], ...x.rows], cols: [44, ...x.cols.map((c) => Math.max(12, c.length + 4)), 14], boldRows: [0, ...x.bold.map((i) => i + 1)] };
  while (sh.header.length < x.cols.length + 2) sh.header.push(null);
  if (at.some((i) => i < 0)) return sh;
  const table = tableOk(H);
  if (table) src.table = { name: tname };
  sh.pivot = pivotXml({ header: H, rows: src.rows, source: table ? { table: tname } : { ref: `A1:${colName(H.length - 1)}${src.rows.length + 1}`, sheet: src.name }, rowCols: at, dateCols: new Set(at.filter((i) => H[i] !== COL.assign)),
    colCol: H.indexOf(COL.status), colSeed: STATUS_CPA, width: x.cols.length + 2, dataCol: H.indexOf(COL.key), dataName: DATA_NAME, rowCaption: caption, lines: sh.rows.length + 1, dateFmt: DATE_FMT_ID, name: "Pivot" + name, cacheId: no, at: "A1" });
  return sh;
}
const colName = (c) => { let s = ""; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
function book(H, rows, completedRows, HH, historyRows) {
  const main = dataSheet(SHEETS.main, H, rows, true), done = dataSheet(SHEETS.completed, H, completedRows, true), hist = dataSheet(SHEETS.history, HH, historyRows, false);
  const sum1 = pivotSheet(SHEETS.sumMain, main, "tblReviewCompleted", [COL.assign, SUBMIT_IN], 1), sum2 = pivotSheet(SHEETS.sumCompleted, done, "tblCompleted", [COL.assign, SUBMIT_IN], 2), sum3 = pivotSheet(SHEETS.sumHistory, hist, "tblHistory", [COL.submit, COL.assign], 3);
  return [main, sum1, done, sum2, hist, sum3, { name: SHEETS.help, header: HELP_HEAD, rows: K.helpRows(HH), cols: HELP_COLS }];
}

export const buildFile = (p, res, onProgress) => writeWorkbook(book(p.draftHeader, res.rows, p.completedRows, p.historyHeader, p.historyRows), { onProgress, theme: true });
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
