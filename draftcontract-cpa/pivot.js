// PivotTable กับ Excel Table ที่เขียน XML เอง (SheetJS รุ่นฟรีเขียนสองอย่างนี้ไม่ได้) พี่ปอนด์ขอ 04/12/2026 ให้ชีต Summary เป็น PivotTable จริง
// ต้นแบบพิสูจน์กับ Excel จริงแล้ว .claude/evidence/2026-12-04-cpa-pivot (mine3.xlsx เปิดได้ refreshOnLoad คำนวณเองตอนเปิด ได้ค่าเท่า PivotTable ที่ Excel สร้างเอง)
// กับดักที่เจอระหว่างทำ: ลำดับรายการใน sharedItems ต้องตรงกับเลข x ใน records และ items ; ห้ามบอก containsSemiMixedTypes="0" เมื่อมีช่องว่าง (Excel เปิดไม่ได้)
// pivotCaches ใน workbook.xml ต้องอยู่หลัง calcPr ; โมดูลนี้ไม่แตะ DOM ใช้กับ node ได้

const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const CT = "application/vnd.openxmlformats-officedocument.spreadsheetml";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const isBlank = (v) => v == null || (typeof v === "string" && v.trim() === "");
const isDate = (v) => v instanceof Date && !isNaN(v.getTime());
export const colLetter = (c) => { let s = ""; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** หัวตารางใช้ทำ Excel Table ได้ไหม: ทุกช่องมีชื่อ ไม่ซ้ำ (ไม่สนตัวพิมพ์เล็กใหญ่ แบบ Excel) */
export function tableOk(header) {
  const seen = new Set();
  for (const h of header) {
    const k = String(h ?? "").trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
  }
  return header.length > 0;
}

/** คีย์ของค่าในช่องที่ใช้เป็นรายการ (แกนแถวและตัวกรอง): วันที่ใช้วัน, ค่าอื่นเป็นข้อความ, ว่าง = null */
function itemKey(v, dateField) {
  if (isBlank(v)) return null;
  if (dateField) return isDate(v) ? iso(new Date(v.getFullYear(), v.getMonth(), v.getDate())) : null;
  return isDate(v) ? iso(v) : String(v);
}

/** รายการของคอลัมน์ที่เป็นแกน: ค่าไม่ว่างตามลำดับที่เจอ แล้วช่องว่างท้ายสุด (ลำดับนี้คือเลข x ทุกที่) */
// Excel ถือข้อความที่ต่างกันแค่ตัวพิมพ์เล็กใหญ่เป็นรายการเดียวกัน (Done กับ done) แยกเป็นสองรายการแล้ว Excel เปิดไฟล์ไม่ได้ (เจอจากไฟล์จริง 04/12/2026)
const fold = (k, dateField) => (k === null || dateField ? k : k.toLowerCase());
export function axisItems(rows, col, dateField, get = (r, c) => r[c]) {
  const keys = [], at = new Map();
  let blank = false;
  for (const r of rows) {
    const k = itemKey(get(r, col), dateField);
    if (k === null) { blank = true; continue; }
    const f = fold(k, dateField);
    if (!at.has(f)) { at.set(f, keys.length); keys.push(k); }
  }
  if (blank) at.set(null, keys.length);
  return { keys, blank, at, of: (v) => at.get(fold(itemKey(v, dateField), dateField)) };
}

// ธงชนิดและขอบวันที่เขียนตามที่ Excel เขียนเอง (เทียบกับ PivotTable ที่ Excel สร้างจากข้อมูลชุดเดียวกัน 04/12/2026):
// maxDate = วันของค่าสูงสุดบวก 1 วัน ; คอลัมน์ที่ไม่มีข้อความและไม่มีช่องว่างต้องบอก containsSemiMixedTypes="0" ไม่งั้น Excel เปิดไฟล์ไม่ได้
const dayAfter = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + 1); return iso(x); };
function sharedAxis(it, dateField) {
  const n = it.keys.length + (it.blank ? 1 : 0);
  const blank = it.blank ? ' containsBlank="1"' : "";
  const m = it.blank ? "<m/>" : "";
  if (!dateField) return `<sharedItems${blank} count="${n}">${it.keys.map((k) => `<s v="${esc(k)}"/>`).join("")}${m}</sharedItems>`;
  if (!it.keys.length) return `<sharedItems containsNonDate="0" containsString="0"${blank} count="${n}">${m}</sharedItems>`;
  const sorted = [...it.keys].sort();
  const semi = it.blank ? "" : ' containsSemiMixedTypes="0"';
  return `<sharedItems${semi} containsNonDate="0" containsDate="1" containsString="0"${blank} minDate="${sorted[0]}" maxDate="${dayAfter(new Date(sorted[sorted.length - 1]))}" count="${n}">${it.keys.map((k) => `<d v="${k}"/>`).join("")}${m}</sharedItems>`;
}

/** คอลัมน์ที่ไม่ได้เป็นแกน: ไม่มีรายการ ค่าอยู่ใน records ตรง ๆ ; ธงชนิดต้องตรงกับค่าที่มีจริง */
function sharedPlain(rows, col, get) {
  let str = false, num = false, int = true, date = false, blank = false, lo = Infinity, hi = -Infinity, dlo = null, dhi = null;
  for (const r of rows) {
    const v = get(r, col);
    if (isBlank(v)) blank = true;
    else if (isDate(v)) { date = true; if (!dlo || v < dlo) dlo = v; if (!dhi || v > dhi) dhi = v; }
    else if (typeof v === "number" && isFinite(v)) { num = true; if (!Number.isInteger(v)) int = false; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    else str = true;
  }
  const a = [];
  if (!str && !blank) a.push('containsSemiMixedTypes="0"');
  if (!str && !num) a.push('containsNonDate="0"');
  if (date) a.push('containsDate="1"');
  if (!str) a.push('containsString="0"');
  if ([str, num, date].filter(Boolean).length > 1) a.push('containsMixedTypes="1"');
  if (num) a.push('containsNumber="1"');
  if (num && int) a.push('containsInteger="1"');
  if (blank) a.push('containsBlank="1"');
  if (num) a.push(`minValue="${lo}" maxValue="${hi}"`);
  if (date) a.push(`minDate="${iso(new Date(dlo.getFullYear(), dlo.getMonth(), dlo.getDate()))}" maxDate="${dayAfter(dhi)}"`);
  return `<sharedItems${a.length ? " " + a.join(" ") : ""}/>`;
}
function plainValue(v) {
  if (isBlank(v)) return "<m/>";
  if (isDate(v)) return `<d v="${iso(v)}"/>`;
  if (typeof v === "number" && isFinite(v)) return `<n v="${v}"/>`;
  return `<s v="${esc(v)}"/>`;
}

/**
 * สร้าง XML ของ pivot cache, records และ PivotTable
 * spec = { header, rows, source: { table }, rowCols: [คอลัมน์แกนแถวตามลำดับ], dateCols: Set ของคอลัมน์ที่เป็นวันที่ ,
 *          colCol , colSeed , width: แกนคอลัมน์ (หน้า Review Completed 29/12/2026) ไม่ส่ง = ไม่มีแกนคอลัมน์ ได้ XML เดิมทุกตัวอักษร ; colSeed = รายการที่ขึ้นก่อนตามลำดับ , width = จำนวนคอลัมน์ที่เขียนค่าไว้
 *          page: { col, keep: (key) => boolean } ตัวกรองบนสุด (ติ๊กเฉพาะรายการที่ keep), dataCol, dataName, rowCaption, name, cacheId, at: "A3" }
 */
export function pivotXml(spec) {
  const { header, rows, rowCols, dateCols = new Set(), page = null, dataCol, dataName, rowCaption, name = "PivotSummary", cacheId = 1, dateFmt = 14 } = spec;
  // spec.map = ตำแหน่งคอลัมน์ในแถวต้นทางของแต่ละคอลัมน์ใน header (ไม่ต้องสร้างสำเนาแถวทั้งตารางเพื่อเรียงคอลัมน์ 05/12/2026)
  const get = spec.map ? (r, c) => r[spec.map[c]] : (r, c) => r[c];
  const used = new Map();
  const colCol = spec.colCol ?? null;
  for (const c of [...rowCols, ...(page ? [page.col] : []), ...(colCol == null ? [] : [colCol])]) used.set(c, axisItems(rows, c, dateCols.has(c), get));
  // ตัวกรองที่ติ๊กช่องว่าง ต้องมีรายการช่องว่างเสมอแม้ไม่มีแถวว่าง (วันที่ทำครบทุกงาน) ไม่งั้นทุกรายการถูกซ่อน
  // Excel ห้ามซ่อนหมดจึงโชว์ทุกแถวแทน ยอดงานค้างกลายเป็นยอดทั้งหมด (เจอจาก Excel จริง 04/12/2026)
  // ตัวกรองแบบเอาเฉพาะที่มีค่า (สรุป History 05/12/2026) ก็ใส่รายการช่องว่างไว้ซ่อนล่วงหน้า แถวว่างที่ทีมเพิ่มทีหลังจะไม่หลุดเข้ายอด
  // page.seed = ค่าที่ใส่ในตัวกรองล่วงหน้าแม้ไม่มีในข้อมูล (Status CPA ทั้งรายการ) Template ว่างจะได้มีรายการที่ติ๊กไว้ ไม่งั้นมีแค่ช่องว่างที่ซ่อน
  // Excel ห้ามซ่อนทุกรายการจึงนับแถวว่างด้วย (เจอจาก Excel จริง 05/12/2026) ; ช่องว่างต้องอยู่ท้ายสุดเสมอ จึงเลื่อนเลขช่องว่างตาม
  if (page && page.seed) { const it = used.get(page.col); for (const k of page.seed) { const f = fold(k, false); if (!it.at.has(f)) { it.keys.push(k); it.at.set(f, it.keys.length - 1); } } if (it.blank) it.at.set(null, it.keys.length); }
  if (page) { const it = used.get(page.col); if (!it.blank) { it.blank = true; it.at.set(null, it.keys.length); } }
  if (colCol != null && spec.colSeed) { // รายการของแกนคอลัมน์เรียงตาม colSeed ก่อน ที่เหลือตามที่เจอ ช่องว่างท้ายสุด
    const it = used.get(colCol), first = new Set(spec.colSeed.map((k) => fold(k, false)));
    it.keys = [...spec.colSeed, ...it.keys.filter((k) => !first.has(fold(k, false)))];
    it.at.clear();
    it.keys.forEach((k, i) => it.at.set(fold(k, false), i));
    if (it.blank) it.at.set(null, it.keys.length);
  }
  // records = false (ค่าตั้งต้น): ไม่เก็บสำเนาข้อมูลใน cache ให้ Excel อ่านจาก Table ใหม่ตอนเปิด (refreshOnLoad) คอลัมน์ที่ไม่ใช่แกนจึงไม่ต้องเดาชนิดแทน Excel
  // (ไฟล์จริงมีเลข 0 ในคอลัมน์วันที่ที่ Excel ถือเป็นวันที่ และข้อความยาวเกิน 255 ตัวที่ต้องบอก longText เดาพลาดแล้ว Excel เปิดไม่ได้ 04/12/2026)
  const keep = !!spec.records;
  const fields = header.map((h, c) => `<cacheField name="${esc(h)}" numFmtId="${dateCols.has(c) ? dateFmt : 0}">${used.has(c) ? sharedAxis(used.get(c), dateCols.has(c)) : keep ? sharedPlain(rows, c, get) : "<sharedItems/>"}</cacheField>`);
  const src = spec.source.table ? `<worksheetSource name="${esc(spec.source.table)}"/>` : `<worksheetSource ref="${spec.source.ref}" sheet="${esc(spec.source.sheet)}"/>`;
  const cache = `${HEAD}<pivotCacheDefinition xmlns="${NS}" xmlns:r="${NS_R}"${keep ? ' r:id="rId1"' : ""} refreshOnLoad="1"${keep ? "" : ' saveData="0"'} createdVersion="6" refreshedVersion="6" minRefreshableVersion="3" recordCount="${rows.length}"><cacheSource type="worksheet">${src}</cacheSource><cacheFields count="${header.length}">${fields.join("")}</cacheFields></pivotCacheDefinition>`;
  // สำเนาข้อมูลใน cache ทำเฉพาะตอนขอ (keep) เดิมสร้างทุกครั้งแล้วทิ้ง ล้านแถวคือสตริงหลายร้อย MB เปล่า ๆ
  const records = keep ? `${HEAD}<pivotCacheRecords xmlns="${NS}" xmlns:r="${NS_R}" count="${rows.length}">${rows.map((r) => `<r>${header.map((_, c) => (used.has(c) ? `<x v="${used.get(c).of(get(r, c))}"/>` : plainValue(get(r, c)))).join("")}</r>`).join("")}</pivotCacheRecords>` : null;
  const pf = header.map((_, c) => {
    if (used.has(c)) {
      const it = used.get(c), n = it.keys.length + (it.blank ? 1 : 0);
      const isPage = page && page.col === c;
      const keys = [...it.keys, ...(it.blank ? [null] : [])];
      const items = keys.map((k, x) => `<item x="${x}"${isPage && !page.keep(k) ? ' h="1"' : ""}/>`).join("");
      // ตัวกรองแบบเอาทุกค่ายกเว้นช่องว่าง ต้องนับค่าใหม่ที่ทีมเติมทีหลังด้วย (Cancel ที่ไม่เคยมีในไฟล์) ไม่งั้น Excel ไม่นับ (เจอจาก Excel จริง 05/12/2026)
      return `<pivotField axis="${isPage ? "axisPage" : colCol === c ? "axisCol" : "axisRow"}"${isPage ? ' multipleItemSelectionAllowed="1"' : ""}${isPage && (page.newItems ?? !page.keep(null)) ? ' includeNewItemsInFilter="1"' : ""}${dateCols.has(c) ? ` numFmtId="${dateFmt}"` : ""}${dateCols.has(c) && !isPage ? ' sortType="ascending"' : ""} showAll="0"><items count="${n + 1}">${items}<item t="default"/></items></pivotField>`;
    }
    return c === dataCol ? '<pivotField dataField="1" showAll="0"/>' : '<pivotField showAll="0"/>';
  });
  const at = spec.at || "A3";
  // พื้นที่ของ PivotTable ต้องครอบค่าที่เขียนไว้ล่วงหน้าทั้งหมด ไม่งั้นตอน Excel คำนวณใหม่จะชนเซลล์ที่มีค่าแล้วขึ้น #SPILL! (เจอจาก Excel จริง 04/12/2026)
  const lines = Math.max(2, spec.lines || 2);
  const pageXml = page ? `<pageFields count="1"><pageField fld="${page.col}" hier="-1"/></pageFields>` : "";
  const table = `${HEAD}<pivotTableDefinition xmlns="${NS}" name="${esc(name)}" cacheId="${cacheId}" applyNumberFormats="0" applyBorderFormats="0" applyFontFormats="0" applyPatternFormats="0" applyAlignmentFormats="0" applyWidthHeightFormats="1" dataCaption="Values" updatedVersion="6" minRefreshableVersion="3" useAutoFormatting="1" itemPrintTitles="1" createdVersion="6" indent="0" outline="1" outlineData="1" multipleFieldFilters="0" rowHeaderCaption="${esc(rowCaption)}"${colCol == null ? "" : ` colHeaderCaption="${esc(header[colCol])}"`}><location ref="${at}:${colLetter(col0(at) + (colCol == null ? 1 : Math.max(1, (spec.width || 2) - 1)))}${row0(at) + lines - 1}" firstHeaderRow="1" firstDataRow="${colCol == null ? 1 : 2}" firstDataCol="1"${page ? ' rowPageCount="1" colPageCount="1"' : ""}/><pivotFields count="${header.length}">${pf.join("")}</pivotFields><rowFields count="${rowCols.length}">${rowCols.map((c) => `<field x="${c}"/>`).join("")}</rowFields><rowItems count="1"><i t="grand"><x/></i></rowItems>${colCol == null ? "" : `<colFields count="1"><field x="${colCol}"/></colFields>`}<colItems count="1">${colCol == null ? "<i/>" : '<i t="grand"><x/></i>'}</colItems>${pageXml}<dataFields count="1"><dataField name="${esc(dataName)}" fld="${dataCol}" subtotal="count" baseField="0" baseItem="0"/></dataFields><pivotTableStyleInfo name="PivotStyleLight16" showRowHeaders="1" showColHeaders="1" showRowStripes="0" showColStripes="0" showLastColumn="1"/></pivotTableDefinition>`;
  return { cache, records, table };
}
const col0 = (a) => { const m = /^([A-Z]+)/.exec(a)[1]; let n = 0; for (const ch of m) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const row0 = (a) => Number(/(\d+)$/.exec(a)[1]);

/** XML ของ Excel Table ครอบ ref ทั้งช่วง หัวคือแถวแรก มีตัวกรองในตัว */
export function tableXml({ id = 1, name, ref, header, style = "TableStyleLight1" }) {
  const cols = header.map((h, i) => `<tableColumn id="${i + 1}" name="${esc(String(h).trim())}"/>`).join("");
  return `${HEAD}<table xmlns="${NS}" id="${id}" name="${esc(name)}" displayName="${esc(name)}" ref="${ref}" totalsRowShown="0"><autoFilter ref="${ref}"/><tableColumns count="${header.length}">${cols}</tableColumns><tableStyleInfo name="${style}" showFirstColumn="0" showLastColumn="0" showRowStripes="0" showColumnStripes="0"/></table>`;   // ไม่สลับสีแถว (พี่ปอนด์ 04/12/2026 "TABLE แบบคลีน ๆ")
}

/** ส่วนท้ายชีตเรียงตาม schema ของ Excel ; แทรก xml ก่อนส่วนแรกที่ต้องอยู่หลังมัน */
const SHEET_TAIL = ["phoneticPr", "conditionalFormatting", "dataValidations", "hyperlinks", "printOptions", "pageMargins", "pageSetup", "headerFooter", "rowBreaks", "colBreaks", "customProperties", "cellWatches", "ignoredErrors", "smartTags", "drawing", "legacyDrawing", "legacyDrawingHF", "picture", "oleObjects", "controls", "webPublishItems", "tableParts", "extLst"];
export function insertInSheet(x, tag, xml) {
  const after = SHEET_TAIL.slice(SHEET_TAIL.indexOf(tag) + 1);
  const re = new RegExp(`<(${after.join("|")})\\b|</worksheet>`);
  const at = x.search(re);
  return x.slice(0, at) + xml + x.slice(at);
}
async function addRel(zip, relPath, type, target) {
  const f = zip.file(relPath);
  let x = f ? await f.async("string") : `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
  let n = 1;
  while (x.includes(`Id="rIdX${n}"`)) n++;
  const id = `rIdX${n}`;
  x = x.replace("</Relationships>", `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/></Relationships>`);
  zip.file(relPath, x);
  return id;
}
async function addType(zip, part, type) {
  let x = await zip.file("[Content_Types].xml").async("string");
  if (!x.includes(`PartName="${part}"`)) x = x.replace("</Types>", `<Override PartName="${part}" ContentType="${CT}.${type}+xml"/></Types>`);
  zip.file("[Content_Types].xml", x);
}

/** ใส่ Excel Table ให้ชีต sheetNo (ลบ autoFilter ของชีตเดิมทิ้ง เพราะ Table มีตัวกรองของตัวเอง ซ้อนกันแล้วไฟล์เสีย) */
export async function addTable(zip, { sheetNo, name, header, rowCount, id = 1 }) {
  const ref = `A1:${colLetter(header.length - 1)}${Math.max(2, rowCount + 1)}`;
  zip.file(`xl/tables/table${id}.xml`, tableXml({ id, name, ref, header }));
  await addType(zip, `/xl/tables/table${id}.xml`, "table");
  const rid = await addRel(zip, `xl/worksheets/_rels/sheet${sheetNo}.xml.rels`, "table", `../tables/table${id}.xml`);
  const sp = `xl/worksheets/sheet${sheetNo}.xml`;
  let x = (await zip.file(sp).async("string")).replace(/<autoFilter\b[^>]*\/>|<autoFilter\b[^>]*>[\s\S]*?<\/autoFilter>/, "");
  if (!/xmlns:r=/.test(x.slice(0, x.indexOf(">", x.indexOf("<worksheet"))))) x = x.replace("<worksheet", `<worksheet xmlns:r="${NS_R}"`);
  x = insertInSheet(x, "tableParts", `<tableParts count="1"><tablePart r:id="${rid}"/></tableParts>`);
  zip.file(sp, x);
  return ref;
}

/** ใส่ PivotTable ลงชีต sheetNo จาก XML ของ pivotXml */
export async function addPivot(zip, { sheetNo, xml, cacheId = 1 }) {
  // ไฟล์ละหลาย PivotTable ได้ (พี่ปอนด์ 05/12/2026 สรุปทั้ง Draft และ History) ชื่อไฟล์ส่วนตาม cacheId ไม่ทับกัน
  const n = cacheId, R = "http://schemas.openxmlformats.org/package/2006/relationships";
  zip.file(`xl/pivotCache/pivotCacheDefinition${n}.xml`, xml.cache);
  if (xml.records) zip.file(`xl/pivotCache/pivotCacheRecords${n}.xml`, xml.records);
  if (xml.records) zip.file(`xl/pivotCache/_rels/pivotCacheDefinition${n}.xml.rels`, `${HEAD}<Relationships xmlns="${R}"><Relationship Id="rId1" Type="${REL}/pivotCacheRecords" Target="pivotCacheRecords${n}.xml"/></Relationships>`);
  zip.file(`xl/pivotTables/pivotTable${n}.xml`, xml.table);
  zip.file(`xl/pivotTables/_rels/pivotTable${n}.xml.rels`, `${HEAD}<Relationships xmlns="${R}"><Relationship Id="rId1" Type="${REL}/pivotCacheDefinition" Target="../pivotCache/pivotCacheDefinition${n}.xml"/></Relationships>`);
  await addType(zip, `/xl/pivotCache/pivotCacheDefinition${n}.xml`, "pivotCacheDefinition");
  if (xml.records) await addType(zip, `/xl/pivotCache/pivotCacheRecords${n}.xml`, "pivotCacheRecords");
  await addType(zip, `/xl/pivotTables/pivotTable${n}.xml`, "pivotTable");
  await addRel(zip, `xl/worksheets/_rels/sheet${sheetNo}.xml.rels`, "pivotTable", `../pivotTables/pivotTable${n}.xml`);
  const wrid = await addRel(zip, "xl/_rels/workbook.xml.rels", "pivotCacheDefinition", `pivotCache/pivotCacheDefinition${n}.xml`);
  let w = await zip.file("xl/workbook.xml").async("string");
  const one = `<pivotCache xmlns:r="${NS_R}" cacheId="${cacheId}" r:id="${wrid}"/>`;
  if (w.includes("</pivotCaches>")) w = w.replace("</pivotCaches>", `${one}</pivotCaches>`); // workbook มี pivotCaches ได้ก้อนเดียว
  else {
    // ลำดับใน workbook.xml: ... sheets, definedNames, calcPr, oleSize, customWorkbookViews, pivotCaches ... (วางก่อนกลุ่มที่ต้องอยู่หลัง)
    const at = w.search(/<(smartTagPr|smartTagTypes|webPublishing|fileRecoveryPr|webPublishObjects|extLst)\b|<\/workbook>/);
    w = w.slice(0, at) + `<pivotCaches>${one}</pivotCaches>` + w.slice(at);
  }
  zip.file("xl/workbook.xml", w);
}

/** เลขรูปแบบตัวเลข dd/mm/yyyy ใน styles.xml (กติกาวันที่ของพี่ปอนด์) ไม่มีก็เพิ่มให้ ; คืนเลขที่ใช้ได้ */
export async function dateFormatId(zip, code = "dd/mm/yyyy") {
  let x = await zip.file("xl/styles.xml").async("string");
  const hit = new RegExp(`<numFmt numFmtId="(\\d+)" formatCode="${code.replace(/\//g, "\\/")}"`).exec(x);
  if (hit) return Number(hit[1]);
  const ids = [...x.matchAll(/numFmtId="(\d+)"/g)].map((m) => Number(m[1]));
  const id = Math.max(163, ...ids) + 1;
  const tag = `<numFmt numFmtId="${id}" formatCode="${code}"/>`;
  x = /<numFmts\b/.test(x)
    ? x.replace(/<numFmts count="(\d+)">/, (m, c) => `<numFmts count="${+c + 1}">${tag}`)
    : x.replace(/(<styleSheet\b[^>]*>)/, `$1<numFmts count="1">${tag}</numFmts>`);
  zip.file("xl/styles.xml", x);
  return id;
}
