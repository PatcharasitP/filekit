// ── ตัวเขียน .xlsx แบบทยอย สำหรับข้อมูลหลักแสนถึงล้านแถว (ฟ้าเขียน 05/12/2026) ─────────────
// ทำไมไม่ใช้ SheetJS + JSZip: วัดที่หน้า CPA History 200,000 แถว ดาวน์โหลด 41.8 วิ หน้าค้าง 16.6 วิ
//   เวลาหมดกับ JSZip เปิดแล้วบีบซ้ำทุกขั้นแต่งไฟล์ (สีหัว dropdown ตาราง PivotTable) และเก็บขยะ 9.3 วิ
//   (.claude/evidence/2026-12-05-cpa-scale/profile_200k.log)
// ตัวนี้สร้าง XML ของชีตทีละก้อน บีบด้วย CompressionStream ของเบราว์เซอร์ทันที ไม่ถือ XML ทั้งก้อนไว้
// ใส่สไตล์ ตาราง dropdown PivotTable ในรอบเดียว ได้ Blob ของ zip (ไม่มี ZIP64 ไฟล์ต้องต่ำกว่า 4 GB)
// ข้อความเขียนเป็น inlineStr ไม่ทำ sharedStrings (โน้ตคลัง เขียนไฟล์ xlsx เองในเบราว์เซอร์ไม่ใช้ไลบรารี)
// วันที่เขียนเป็นเลขวันของ Excel จากเวลาท้องถิ่นที่ตาเห็น แบบ fixDatesForWrite ใน xlsxutil.js
// ใช้ได้ทั้งหน้าเว็บ worker และ node 18 ขึ้นไป (มี CompressionStream TextEncoder Blob)
import { crc32 } from "./zipwrite.js";

const enc = new TextEncoder();
export const MAX_ROWS = 1048576; // เพดานแถวต่อชีตของ Excel รวมแถวหัว
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
const SAFE_FROM = Date.UTC(1900, 2, 1); // ก่อน 1 มี.ค. 1900 Excel นับ 29 ก.พ. 1900 ผิด เขียนเป็นข้อความแทน

export const colLetter = (c) => { let s = ""; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
// eslint-disable-next-line no-control-regex
const BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
export const esc = (s) => String(s).replace(BAD, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* สไตล์ตายตัวชุดเดียวทั้งไฟล์ เลข s ของเซลล์คือลำดับใน cellXfs
   0 ปกติ , 1 วันที่ dd/mm/yyyy , 2 วันที่มีเวลา , 3 หัวฟ้า , 4 ตัวหนา , 5 หัวบังคับกรอก , 6 หัวไม่บังคับ , 7 ช่อง ERROR
   สีชุดเดียวกับ styleHeaders ของหน้า CPA (หัวฟ้า ตัวน้ำเงินเข้ม , บังคับ พื้นแดงอ่อนตัวแดง , ไม่บังคับ พื้นเทาตัวเทาเข้ม) */
export const S = { none: 0, date: 1, datetime: 2, head: 3, bold: 4, need: 5, opt: 6, err: 7 };
export const DATE_FMT_ID = 164;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm:ss"/></numFmts><fonts count="6"><font><sz val="12"/><color theme="1"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font><font><b/><sz val="12"/><color rgb="FF0F4A94"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="12"/><color rgb="FF1B2333"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="12"/><color rgb="FFA80000"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="12"/><color rgb="FF5F5B57"/><name val="Calibri"/><family val="2"/></font><font><sz val="12"/><color rgb="FFA80000"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE9F8"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFDECEC"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2F2F2"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="5" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/* ชุดสี Office 2007 ถึง 2010 ชุดเดียวกับที่ SheetJS ใส่ (Template หน้า Draft) ; ไม่ใส่ theme แล้ว Excel ใช้ชุดสีเริ่มต้นของเครื่อง
   Excel รุ่นใหม่ทำให้หัว PivotTable ฟ้าเข้มกว่า (พี่ปอนด์เห็นจากจอจริง 30/12/2026) */
const themeXml = () => {
  const rgb = [["dk2", "1F497D"], ["lt2", "EEECE1"], ["accent1", "4F81BD"], ["accent2", "C0504D"], ["accent3", "9BBB59"], ["accent4", "8064A2"], ["accent5", "4BACC6"], ["accent6", "F79646"], ["hlink", "0000FF"], ["folHlink", "800080"]].map(([k, v]) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join("");
  const font = (n, f) => `<a:${n}><a:latin typeface="${f}"/><a:ea typeface=""/><a:cs typeface=""/></a:${n}>`;
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const line = (w) => `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${fill}<a:prstDash val="solid"/></a:ln>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>${rgb}</a:clrScheme><a:fontScheme name="Office">${font("majorFont", "Cambria")}${font("minorFont", "Calibri")}</a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line(9525)}${line(25400)}${line(38100)}</a:lnStyleLst><a:effectStyleLst>${"<a:effectStyle><a:effectLst/></a:effectStyle>".repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
};

/** วันที่ (เวลาท้องถิ่นที่ตาเห็น) เป็นเลขวันของ Excel ; ก่อน 1 มี.ค. 1900 คืน null */
export function excelSerial(d) {
  const ms = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
  return ms < SAFE_FROM ? null : (ms - EXCEL_EPOCH) / 86400000;
}

/** XML ของเซลล์หนึ่งช่อง ค่าว่างคืน "" (ไม่เขียนเซลล์) ; style = เลข s ที่บังคับ (หัว ตัวหนา) */
function cellXml(ref, v, style) {
  if (v == null || v === "") return style ? `<c r="${ref}" s="${style}"/>` : "";
  const s = style ? ` s="${style}"` : "";
  if (typeof v === "number") return Number.isFinite(v) ? `<c r="${ref}"${s}><v>${v}</v></c>` : "";
  if (typeof v === "boolean") return `<c r="${ref}"${s} t="b"><v>${v ? 1 : 0}</v></c>`;
  if (v instanceof Date) {
    if (!Number.isFinite(v.getTime())) return "";
    const n = excelSerial(v);
    if (n == null) return `<c r="${ref}"${s} t="inlineStr"><is><t>${v.toISOString().slice(0, 10)}</t></is></c>`;
    return `<c r="${ref}" s="${style || (n % 1 ? S.datetime : S.date)}"><v>${n}</v></c>`;
  }
  const t = esc(v);
  return `<c r="${ref}"${s} t="inlineStr"><is><t${/^\s|\s$/.test(t) ? ' xml:space="preserve"' : ""}>${t}</t></is></c>`;
}

/* ส่วนของ zip ที่บีบแล้ว: ป้อนสตริงทีละก้อน คืน { chunks, crc, size, csize } ; ไม่ถือข้อความทั้งก้อน */
async function deflateParts(gen) {
  const cs = new CompressionStream("deflate-raw");
  const w = cs.writable.getWriter();
  const out = [];
  let csize = 0;
  const pump = (async () => { const r = cs.readable.getReader(); for (;;) { const { value, done } = await r.read(); if (done) break; out.push(value); csize += value.length; } })();
  let crc = 0, size = 0, n = 0;
  for await (const s of gen) {
    if (!s) continue;
    const u8 = enc.encode(s);
    crc = crc32(u8, crc); size += u8.length;
    await w.write(u8);
    // ‼️ write ที่คิวยังว่างคืนผลทันทีแบบ microtask ทั้งชีตจึงกลายเป็นงานก้อนเดียว หน้าค้าง (500,000 แถวค้าง 8 วิ 05/12/2026) พักให้หน้าเว็บทุก 4 ก้อน
    if (++n % 4 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  await w.close(); await pump;
  if (size >= 0xFFFFFFFF || csize >= 0xFFFFFFFF) throw new Error("ส่วนหนึ่งของไฟล์ใหญ่เกิน 4 GB เขียนไม่ได้");
  return { chunks: out, crc, size, csize };
}

/* ชีตข้อมูล: แถวหัวกับแถวข้อมูล สร้าง XML ทีละ batch แถว */
async function* sheetXml(sh, rels) {
  const { header, rows } = sh;
  const n = rows.length + 1;
  if (n > MAX_ROWS) throw new Error(`ชีต ${sh.name} มี ${n.toLocaleString()} แถว เกินเพดาน Excel ${MAX_ROWS.toLocaleString()} แถว`);
  const lastCol = colLetter(Math.max(0, header.length - 1));
  const letters = header.map((_, c) => colLetter(c));
  yield `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:${lastCol}${n}"/>`;
  yield `<sheetViews><sheetView workbookViewId="0"${sh.freeze ? "" : ""}>${sh.freeze ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ""}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`;
  if (sh.cols && sh.cols.length) yield `<cols>${sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`;
  yield "<sheetData>";
  const hs = sh.headStyles || header.map(() => S.head);
  yield `<row r="1">${header.map((h, c) => cellXml(`${letters[c]}1`, h, hs[c] ?? S.head)).join("")}</row>`;
  const bold = sh.boldRows ? new Set(sh.boldRows) : null;   // เลขแถวข้อมูลเริ่ม 0
  const errAt = sh.errCells || null;                          // Map แถวข้อมูล -> เลขคอลัมน์ที่ระบายแดง
  const map = sh.map || null;                                 // คอลัมน์ c ของไฟล์มาจาก r[map[c]] ไม่ต้องสร้างสำเนาแถวเพื่อเรียงคอลัมน์
  const tail = sh.tail || null, last = tail ? header.length - 1 : -1; // ค่าของคอลัมน์สุดท้ายรายแถว เก็บแยก ไม่ต้องสร้างสำเนาแถวเพื่อเติมช่องเดียว
  const trim = !!sh.blankSpaces;                              // ข้อความที่มีแต่ช่องว่างเขียนเป็นช่องว่าง (PivotTable นับว่ามีค่า)
  const BATCH = 2000;
  for (let i = 0; i < rows.length; i += BATCH) {
    let s = "";
    const end = Math.min(rows.length, i + BATCH);
    for (let k = i; k < end; k++) {
      const r = rows[k], rn = k + 2, st = bold && bold.has(k) ? S.bold : 0, ec = errAt ? errAt.get(k) : undefined;
      let cells = "";
      for (let c = 0; c < header.length; c++) {
        let v = c === last ? tail[k] : r[map ? map[c] : c];
        if (trim && typeof v === "string" && v.trim() === "") v = null;
        cells += cellXml(letters[c] + rn, v, c === ec ? S.err : st);
      }
      s += `<row r="${rn}">${cells}</row>`;
    }
    yield s;
  }
  yield "</sheetData>";
  if (sh.autofilter && !sh.table) yield `<autoFilter ref="A1:${lastCol}${n}"/>`;
  if (sh.validations && sh.validations.length) {
    yield `<dataValidations count="${sh.validations.length}">${sh.validations.map((v) => {
      const ref = `${colLetter(v.col)}2:${colLetter(v.col)}${v.toRow || 5000}`;
      return v.type === "list"
        ? `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${esc(v.title || "")}" error="${esc(v.error || "")}" sqref="${ref}"><formula1>"${esc(v.list.join(","))}"</formula1></dataValidation>`
        : `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="${esc(v.title || "")}" error="${esc(v.error || "")}" sqref="${ref}"><formula1>1</formula1></dataValidation>`;
    }).join("")}</dataValidations>`;
  }
  yield '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>';
  if (rels.table) yield `<tableParts count="1"><tablePart r:id="${rels.table}"/></tableParts>`;
  yield "</worksheet>";
}

/** XML ของ Excel Table ครอบหัวกับทุกแถว ไม่สลับสีแถว (พี่ปอนด์ 04/12/2026 ตารางคลีน) */
export function tableXml({ id, name, header, rowCount }) {
  const ref = `A1:${colLetter(header.length - 1)}${Math.max(2, rowCount + 1)}`;
  const seen = new Map();
  const cols = header.map((h, i) => {
    let nm = String(h ?? "").trim() || `Column${i + 1}`; const k = nm.toLowerCase();
    const c = (seen.get(k) || 0) + 1; seen.set(k, c); if (c > 1) nm += c; // ชื่อคอลัมน์ใน Table ห้ามซ้ำ
    return `<tableColumn id="${i + 1}" name="${esc(nm)}"/>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${esc(name)}" displayName="${esc(name)}" ref="${ref}" totalsRowShown="0"><autoFilter ref="${ref}"/><tableColumns count="${header.length}">${cols.join("")}</tableColumns><tableStyleInfo name="TableStyleLight1" showFirstColumn="0" showLastColumn="0" showRowStripes="0" showColumnStripes="0"/></table>`;
}

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const CT = "application/vnd.openxmlformats-officedocument.spreadsheetml";
const rels = (list) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${type.startsWith("http") ? type : `${REL}/${type}`}" Target="${target}"/>`).join("")}</Relationships>`;
async function* one(s) { yield s; }

/**
 * เขียนสมุดงานทั้งเล่มเป็น Blob
 * sheets: [{ name, header, rows, cols?: [ความกว้าง], headStyles?: [เลข S ต่อคอลัมน์], boldRows?: [แถวข้อมูลเริ่ม 0],
 *            errCells?: Map(แถว -> คอลัมน์), freeze?, autofilter?, table?: { name }, validations?: [{ col, type, list, title, error }],
 *            pivot?: { cache, records?, table } (จาก pivotXml) , map?: [คอลัมน์ต้นทาง] , blankSpaces?: true }]
 * theme = true ใส่ชุดสี Office เดียวกับไฟล์ที่ SheetJS เขียน ; ค่าตั้งต้นไม่ใส่ ไฟล์เหมือนเดิม
 * onProgress(ส่วนที่เขียนแล้ว, ทั้งหมด) เรียกทีละส่วนของไฟล์
 */
export async function writeWorkbook(sheets, { onProgress, theme = false } = {}) {
  const parts = [];   // [ชื่อใน zip, ตัวสร้างสตริง]
  const types = [];
  const wbRels = [];
  let tableNo = 0, pivotNo = 0;
  sheets.forEach((sh, i) => {
    const no = i + 1, sr = [], rid = {};
    if (sh.table) {
      tableNo++; rid.table = "rIdT"; sr.push(["rIdT", "table", `../tables/table${tableNo}.xml`]);
      parts.push([`xl/tables/table${tableNo}.xml`, one(tableXml({ id: tableNo, name: sh.table.name, header: sh.header, rowCount: sh.rows.length }))]);
      types.push([`/xl/tables/table${tableNo}.xml`, `${CT}.table+xml`]);
    }
    if (sh.pivot) {
      pivotNo++; const p = pivotNo;
      sr.push(["rIdP", "pivotTable", `../pivotTables/pivotTable${p}.xml`]);
      parts.push([`xl/pivotTables/pivotTable${p}.xml`, one(sh.pivot.table)]);
      parts.push([`xl/pivotTables/_rels/pivotTable${p}.xml.rels`, one(rels([["rId1", "pivotCacheDefinition", `../pivotCache/pivotCacheDefinition${p}.xml`]]))]);
      parts.push([`xl/pivotCache/pivotCacheDefinition${p}.xml`, one(sh.pivot.cache)]);
      if (sh.pivot.records) {
        parts.push([`xl/pivotCache/pivotCacheRecords${p}.xml`, one(sh.pivot.records)]);
        parts.push([`xl/pivotCache/_rels/pivotCacheDefinition${p}.xml.rels`, one(rels([["rId1", "pivotCacheRecords", `pivotCacheRecords${p}.xml`]]))]);
        types.push([`/xl/pivotCache/pivotCacheRecords${p}.xml`, `${CT}.pivotCacheRecords+xml`]);
      }
      types.push([`/xl/pivotTables/pivotTable${p}.xml`, `${CT}.pivotTable+xml`], [`/xl/pivotCache/pivotCacheDefinition${p}.xml`, `${CT}.pivotCacheDefinition+xml`]);
      wbRels.push([`rIdC${p}`, "pivotCacheDefinition", `pivotCache/pivotCacheDefinition${p}.xml`, sh.pivot.cacheId || p]);
    }
    parts.push([`xl/worksheets/sheet${no}.xml`, sheetXml(sh, rid)]);
    if (sr.length) parts.push([`xl/worksheets/_rels/sheet${no}.xml.rels`, one(rels(sr))]);
    types.push([`/xl/worksheets/sheet${no}.xml`, `${CT}.worksheet+xml`]);
  });
  if (theme) { parts.push(["xl/theme/theme1.xml", one(themeXml())]); types.push(["/xl/theme/theme1.xml", "application/vnd.openxmlformats-officedocument.theme+xml"]); }
  const caches = wbRels.length ? `<pivotCaches>${wbRels.map(([id, , , cid]) => `<pivotCache cacheId="${cid}" r:id="${id}"/>`).join("")}</pivotCaches>` : "";
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((sh, i) => `<sheet name="${esc(sh.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr calcId="191029"/>${caches}</workbook>`;
  const head = [
    ["[Content_Types].xml", one(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/>${types.map(([p, t]) => `<Override PartName="${p}" ContentType="${t}"/>`).join("")}</Types>`)],
    ["_rels/.rels", one(rels([["rId1", "officeDocument", "xl/workbook.xml"]]))],
    ["xl/workbook.xml", one(workbook)],
    ["xl/_rels/workbook.xml.rels", one(rels([...sheets.map((_, i) => [`rId${i + 1}`, "worksheet", `worksheets/sheet${i + 1}.xml`]), ["rIdS", "styles", "styles.xml"], ...(theme ? [["rIdH", "theme", "theme/theme1.xml"]] : []), ...wbRels.map(([id, t, target]) => [id, t, target])]))],
    ["xl/styles.xml", one(STYLES)],
  ];
  const all = [...head, ...parts];
  const blobParts = [], cd = [];
  let off = 0, done = 0;
  for (const [name, gen] of all) {
    const nameBytes = enc.encode(name);
    const z = await deflateParts(gen);
    const lh = new Uint8Array(30 + nameBytes.length), v = new DataView(lh.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 8, true);
    v.setUint16(12, 0x5821, true); v.setUint32(14, z.crc, true); v.setUint32(18, z.csize, true); v.setUint32(22, z.size, true); v.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);
    const ch = new Uint8Array(46 + nameBytes.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 8, true);
    cv.setUint16(14, 0x5821, true); cv.setUint32(16, z.crc, true); cv.setUint32(20, z.csize, true); cv.setUint32(24, z.size, true); cv.setUint16(28, nameBytes.length, true); cv.setUint32(42, off, true);
    ch.set(nameBytes, 46);
    blobParts.push(lh, ...z.chunks); cd.push(ch);
    off += lh.length + z.csize;
    if (off >= 0xFFFFFFFF) throw new Error("ไฟล์ใหญ่เกิน 4 GB");
    onProgress?.(++done, all.length);
  }
  const cdSize = cd.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, cd.length, true); ev.setUint16(10, cd.length, true); ev.setUint32(12, cdSize, true); ev.setUint32(16, off, true);
  return new Blob([...blobParts, ...cd, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
