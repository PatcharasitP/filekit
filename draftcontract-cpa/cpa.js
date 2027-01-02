// หน้า CPA Draft Contract : อ่านไฟล์ แสดงผลการชน ให้เลือกคน แบ่งงาน แล้วเขียนไฟล์ผล
// สมองอยู่ที่ cpakit.js (เทส tests/cpakit.test.mjs) ไฟล์นี้มีแค่หน้าจอกับการอ่านเขียนไฟล์
import { plan, assign, override, pickSources, outName, findCol, COL, summary, checkFile, rulesSheet, CARRY, STATUS_CPA, dayReport, RULES, TASK_COLUMNS, templateOrder, reorder, isoDate, ceDate, PENDING_HEAD, unusedColumns, summaryDone, DONE_HEAD, SUMMARY_SHEETS, TEMPLATE_HEAD, HISTORY_HELP } from "./cpakit.js";
import { readXlsx, xlsxBytes, fixExcelDateSkew } from "../src/xlsxutil.js";
import { pivotXml, addTable, addPivot, tableOk, dateFormatId } from "./pivot.js";
import { readWorkbook, parseCsv, csvSep } from "../src/xlsxread.js";
import { writeWorkbook, S as XS, DATE_FMT_ID } from "../src/xlsxstream.js";
import { smartDecode } from "../src/thai.js";
import { assertSheetBytes } from "../src/filetype.js";

const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v != null && v !== false) e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return e;
};
const fmt = (n) => Number(n).toLocaleString("th-TH");
const size = (n) => (n < 1048576 ? `${fmt(Math.max(1, Math.round(n / 1024)))} KB` : `${(n / 1048576).toFixed(1)} MB`);
const STORE = "cpa.people.v1";

const S = { task: null, draftSheets: null, p: null, seed: (Date.now() % 1e9) | 0, overrides: {}, res: null, sel: null, handles: {} };
// S.sel = ชื่อที่ติ๊กในรอบนี้ ; null = ติ๊กทุกคน (ค่าเริ่มต้นทุกครั้งที่ใส่ไฟล์ พี่ปอนด์ 04/12/2026) ไม่จำข้ามวัน กันคนที่ลาเมื่อวานหลุดจากการแบ่งวันนี้

/* ── อ่านไฟล์ ─────────────────────────────────────────────── */
const NUM = /^-?(0|[1-9]\d{0,14})(\.\d+)?$/;
/* ‼️ CSV ของ SMT เขียนวันที่เป็น 2026-03-01 ถ้าให้ SheetJS แปลงเอง ได้เที่ยงคืน UTC ซึ่งในไทยคือ 07:00
   ลงไฟล์แล้ว Excel โชว์เวลาติดมา และเครื่องที่อยู่โซนติดลบได้วันก่อนหน้า (ลองใน node 03/12/2026) จึงอ่านเป็นข้อความแล้วแปลงเอง */
/* วันเดียวกันใช้ Date ตัวเดียวกัน ล้านแถวมีวันจริงไม่กี่ร้อยวัน ‼️ ห้ามเรียก set ใด ๆ บนค่าที่ได้ */
const DAYS = new Map();
const dayOf = (t) => { let d = DAYS.get(t); if (!d && (d = isoDate(t)) && DAYS.size < 65536) DAYS.set(t, d); return d; };
function cellFromCsv(v) {
  if (typeof v !== "string") return v;
  const t = v.trim();
  if (t === "") return null;
  const day = dayOf(t); // ปี พ.ศ. แปลงเป็น ค.ศ. ในตัว (พี่ปอนด์สั่ง 04/12/2026)
  if (day) return day;
  if (NUM.test(t)) return Number(t);
  return v;
}

// rowNos = เลขแถวใน Excel ของแต่ละแถว ไว้บอกจุดผิดให้ตรงกับที่คนเปิดไฟล์เห็น (แถวว่างทั้งแถวถูกตัดออก เลขจึงไม่ใช่ลำดับ + 2 เสมอ)
function sheetTable(ws, csv) {
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, blankrows: true, raw: true });
  const first = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s.r + 1 : 1;
  const hi = aoa.findIndex((r) => r && r.some((v) => v != null && String(v).trim() !== ""));
  if (hi < 0) return null;
  const header0 = aoa[hi].map((h) => (h == null ? "" : String(h).trim()));
  while (header0.length && header0[header0.length - 1] === "") header0.pop();
  // คอลัมน์ ERROR มาจากไฟล์ Error ของหน้านี้ที่แก้แล้วใส่กลับมา ไม่ใช่ข้อมูล ตัดทิ้ง (พี่ปอนด์เจอติดไป History 04/12/2026)
  const keep = header0.map((h, i) => (h.toUpperCase() === "ERROR" ? -1 : i)).filter((i) => i >= 0);
  const header = keep.map((i) => header0[i]);
  const rows = [], rowNos = [];
  aoa.slice(hi + 1).forEach((r, i) => {
    const out = keep.map((k) => (r || [])[k]).map((v) => (v === undefined ? null : csv ? cellFromCsv(v) : ceDate(v)));   // xlsx ที่ปีเป็น พ.ศ. ก็แปลงด้วย
    while (out.length < header.length) out.push(null);
    if (!out.some((v) => v != null && String(v).trim() !== "")) return;
    rows.push(out);
    rowNos.push(first + hi + 1 + i);
  });
  return { header, rows, rowNos };
}

/* ── ทางอ่านไฟล์ใหญ่ (05/12/2026 พี่ปอนด์ให้รองรับเต็มเพดาน Excel ล้านกว่าแถว) ──────────────
   ทางเดิม SheetJS: History 200,000 แถว แนบไฟล์ 22 วิ หน้าค้างช่วงละ 2.9 วิ หน่วยความจำ 1.3 GB ล้านแถวไม่จบ
   ทางใหม่อ่านทีละก้อน (src/xlsxread.js) ได้แถวพร้อมเลขแถว Excel แล้วทำตารางแบบเดียวกับ sheetTable ทุกอย่าง */
function tableFrom(list, csv) {
  const hi = list.findIndex((x) => x.v.some((v) => v != null && String(v).trim() !== ""));
  if (hi < 0) return null;
  const header0 = list[hi].v.map((h) => (h == null ? "" : String(h).trim()));
  while (header0.length && header0[header0.length - 1] === "") header0.pop();
  const keep = header0.map((h, i) => (h.toUpperCase() === "ERROR" ? -1 : i)).filter((i) => i >= 0);
  const header = keep.map((i) => header0[i]);
  const rows = [], rowNos = [];
  for (let k = hi + 1; k < list.length; k++) {
    const src = list[k].v, out = new Array(keep.length);
    let any = false;
    for (let j = 0; j < keep.length; j++) {
      const v0 = src[keep[j]];
      const v = v0 === undefined || v0 === null ? null : csv ? cellFromCsv(v0) : ceDate(v0);
      out[j] = v;
      if (!any && v != null && String(v).trim() !== "") any = true;
    }
    if (!any) continue;
    rows.push(out); rowNos.push(list[k].r);
  }
  return { header, rows, rowNos };
}
async function readSheets(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  // ‼️ Add shortcut ที่ตัวไฟล์บน SharePoint ได้ไฟล์ .url (ข้อความ [InternetShortcut] ราว 140 ไบต์) ไม่ใช่ตัว Excel (ฟ้าลองกดเอง 05/12/2026)
  if (new TextDecoder().decode(buf.subarray(0, 18)) === "[InternetShortcut]")
    throw new Error(`${file.name} เป็นแค่ลิงก์ไปไฟล์บนเว็บ ไม่ใช่ไฟล์ Excel บน SharePoint ให้กด Add shortcut ที่โฟลเดอร์ แล้วแนบไฟล์จากโฟลเดอร์นั้นใน OneDrive`);
  assertSheetBytes(buf, file);
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (["csv", "txt", "tsv"].includes(ext)) {
    const text = smartDecode(buf).text;
    const t = tableFrom(await parseCsv(text, csvSep(text, ext)), true);
    return t ? [{ name: "Sheet1", ...t }] : []; // ชื่อเดียวกับที่ SheetJS ตั้งให้ CSV
  }
  if (buf[0] === 0x50 && buf[1] === 0x4b) { // .xlsx คือ zip
    // ‼️ อ่านไม่ได้ให้ฟ้อง ห้ามถอยไป SheetJS: SheetJS เจอชีตล้านแถวคืนชีตว่างโดยไม่เตือน ข้อมูล History หายเงียบ (05/12/2026)
    const book = await readWorkbook(new Blob([buf]));
    const out = [];
    for (const sh of book) {
      if (sh.hidden) continue;
      const t = tableFrom(sh.rows, false);
      if (t && t.header.length) out.push({ name: sh.name, ...t });
    }
    return out;
  }
  const wb = fixExcelDateSkew(await readXlsx(buf, { type: "array", cellDates: true }));
  const hidden = new Map(((wb.Workbook && wb.Workbook.Sheets) || []).map((s) => [s.name, s.Hidden | 0]));
  const out = [];
  for (const name of wb.SheetNames) {
    if (hidden.get(name)) continue;
    const t = sheetTable(wb.Sheets[name], false);
    if (t && t.header.length) out.push({ name, ...t });
  }
  return out;
}

/* ── หน้าจอ ─────────────────────────────────────────────── */
function showErr(msg) {
  const e = $("#err");
  e.textContent = msg || "";
  e.hidden = !msg;
}

/** ปุ่มอยู่ล่างสุดแต่ข้อความอยู่บนสุด กดแล้วล้มต้องพาไปเห็นข้อความ (02/01/2027) */
function failJob(msg) {
  showErr(msg);
  S.errFrom = "job";
  const r = $("#err").getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight) $("#err").scrollIntoView({ block: "center" });
}
const clearJob = () => { if (S.errFrom === "job") { showErr(""); S.errFrom = null; } };

/* ไฟล์ผิดรูปแบบ (พี่ปอนด์ 04/12/2026 แบบ PV Desk): ตีกลับทั้งไฟล์ บอกจุดผิดสั้น ๆ และให้โหลดไฟล์บอกจุดผิด
   ไฟล์บอกจุดผิด = ไฟล์เดิมทุกแถวที่ตำแหน่งแถวเดิม ต่อด้วยคอลัมน์ ERROR (Row N: ข้อความ) และชีตกติกาว่าคอลัมน์ไหนบังคับ */
class Rejected extends Error {
  constructor(kind, file, sheet, check) {
    super("rejected");
    Object.assign(this, { kind, file, sheet, check });
  }
}
const SHOW = 5;
function showReject(r) {
  const e = $("#err");
  const label = r.kind === "task" ? "taskList" : "draftContract";
  const n = r.check.byRow.size;
  const lines = r.check.missing.length
    ? r.check.missing.map((c) => el("li", {}, `ไม่พบคอลัมน์ "${c}"`))
    : [...r.check.byRow].slice(0, SHOW).map(([row, msg]) => el("li", {}, `Row ${row}: ${msg}`));
  e.replaceChildren(...[ // replaceChildren แปลง null เป็นคำว่า null (จับได้จากจอจริง 04/12/2026) จึงกรองทิ้งก่อน
    el("b", {}, r.check.missing.length ? `ไฟล์ ${label} ถูกตีกลับ ขาด ${r.check.missing.length} คอลัมน์` : `ไฟล์ ${label} ถูกตีกลับ ${fmt(n)} แถวมีปัญหา`),
    el("ul", {}, ...lines),
    n > SHOW ? el("div", {}, `และอีก ${fmt(n - SHOW)} แถวในไฟล์ Error`) : null,
    el("button", { type: "button", id: "errDl", onclick: () => downloadErrors(r) }, "ดาวน์โหลดไฟล์ Error")].filter(Boolean));
  e.hidden = false;
}

async function downloadErrors(r) {
  const { header, rows, rowNos } = r.sheet;
  const base = r.file.replace(/\.[^.]+$/, "");
  const aoa = [[...header, "ERROR"]];
  rows.forEach((row, i) => {
    const at = rowNos[i];
    const msg = r.check.byRow.get(at);
    aoa[at - 1] = [...row, msg ? `Row ${at}: ${msg}` : null];
  });
  for (let i = 0; i < aoa.length; i++) if (!aoa[i]) aoa[i] = [];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true, dateNF: "dd/mm/yyyy" });
  ws["!cols"] = [...widths(header, rows), { wch: 60 }];
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: header.length } }) };
  XLSX.utils.book_append_sheet(wb, ws, base.slice(0, 31).replace(/[\\/?*[\]:]/g, " ") || "Data");
  const rs = XLSX.utils.aoa_to_sheet(rulesSheet(r.kind));
  rs["!cols"] = [{ wch: 26 }, { wch: 10 }, { wch: 30 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, rs, "How to fill");
  const errRows = [...r.check.byRow.keys()];
  const u8 = await styleHeaders(new Uint8Array(xlsxBytes(wb, { bookType: "xlsx", type: "array", compression: true })), {},
    { 1: { head: [...needCols(r.kind, header), "err"], err: { col: header.length, rows: errRows } } });
  const url = URL.createObjectURL(new Blob([u8], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = el("a", { href: url, download: `${base}_errors.xlsx` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* กากบาทเอาไฟล์ออก แบบหน้า Completed (พี่ปอนด์ 02/01/2027) */
const CLEAR = { "#dropTask": () => { S.task = null; }, "#dropDraft": () => { S.draftSheets = null; } };
function removeFile(id) {
  const box = $(id);
  CLEAR[id](); delete S.handles[id]; S.overrides = {}; S.tblOpen = undefined; S.tblQ = {};
  box.classList.remove("done", "bad"); box.title = "";
  box.querySelector("[data-file]").textContent = "";
  box.querySelector("input").value = "";
  if (S.errFrom === id) { showErr(""); S.errFrom = null; }
  clearJob();
  refresh();
}
function setupDrop(id, onFile) {
  const box = $(id);
  const input = box.querySelector("input");
  const take = async (file, handle = null) => {
    if (!file) return;
    S.handles[id] = handle;           // ที่จับไฟล์บนเครื่อง ใช้บันทึกทับ ; เลือกผ่านช่องเลือกไฟล์แบบเดิมไม่มี
    clearJob();
    box.classList.remove("done", "bad");
    S.overrides = {}; S.tblOpen = undefined; S.tblQ = {}; // เปลี่ยนไฟล์แล้วชื่อที่แก้รายแถวรอบก่อนไม่เกี่ยวกับไฟล์ใหม่ (เห็นจากภาพรอบสอง 03/12/2026 แถวขึ้น แก้ชื่อเอง ค้าง)
    box.querySelector("[data-file]").textContent = "กำลังอ่าน " + file.name;
    try {
      const n = await onFile(file);
      box.classList.add("done");
      box.querySelector("[data-file]").textContent = `แนบแล้ว ${fmt(n)} แถว, ${size(file.size)}`; // จำนวนแถวแบบหน้า Completed (พี่ปอนด์ 02/01/2027)
      box.title = file.name;
      if (S.errFrom === id) { showErr(""); S.errFrom = null; } // ล้างข้อความเฉพาะของช่องนี้ ใส่อีกช่องถูกต้องไม่ลบคำเตือนของช่องที่ยังผิด
    } catch (e) {
      S.errFrom = id;
      box.classList.add("bad");
      box.querySelector("[data-file]").textContent = file.name; // กากบาทอยู่ต่อท้ายชื่อไฟล์
      box.title = file.name;
      if (e instanceof Rejected) showReject(e); else showErr(e.message || String(e));
    }
    refresh();
  };
  input.addEventListener("change", () => take(input.files[0]));
  box.addEventListener("dragover", (e) => { e.preventDefault(); box.classList.add("over"); });
  box.addEventListener("dragleave", () => box.classList.remove("over"));
  box.addEventListener("drop", (e) => {
    e.preventDefault(); box.classList.remove("over");
    const file = e.dataTransfer.files[0];
    // ‼️ ต้องขอที่จับไฟล์ทันทีในเหตุการณ์ drop หลัง await รายการลากถูกล้างแล้ว
    const hp = canSave && e.dataTransfer.items?.[0]?.getAsFileSystemHandle ? e.dataTransfer.items[0].getAsFileSystemHandle() : null;
    (hp ? hp.catch(() => null) : Promise.resolve(null)).then((h) => take(file, h && h.kind === "file" ? h : null));
  });
  // กดเลือกไฟล์: เบราว์เซอร์ที่ให้ที่จับไฟล์ได้ (Chrome Edge) ใช้ตัวเลือกไฟล์ที่บันทึกทับได้ อื่น ๆ ใช้ช่องเลือกไฟล์เดิม
  let viaInput = false;              // ตัวเลือกไฟล์แบบใหม่ใช้ไม่ได้ ถอยไปช่องเดิม ห้ามวนกลับมาที่ตัวเลือกใหม่อีก
  if (canSave) box.addEventListener("click", async (e) => {
    if (viaInput) { viaInput = false; return; }
    e.preventDefault();
    let h;
    try { [h] = await window.showOpenFilePicker({ types: [{ description: "Excel / CSV", accept: {
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"], "application/vnd.ms-excel": [".xls"], "text/csv": [".csv"] } }] }); }
    catch (err) { if (err && err.name === "AbortError") return; viaInput = true; input.click(); return; }   // กดยกเลิก = ไม่ทำอะไร ; ใช้ไม่ได้ = ช่องเดิม
    take(await h.getFile(), h);
  });
}
/* บันทึกทับไฟล์ draftContract ที่แนบ (พี่ปอนด์ 05/12/2026 "เขียนทับไฟล์ที่เราแนบลงไปได้เลย")
   ใช้ File System Access API มีใน Chrome Edge บนคอมเท่านั้น เบราว์เซอร์อื่นไม่โชว์ปุ่ม ยังดาวน์โหลดได้ตามเดิม */
const canSave = typeof window.showOpenFilePicker === "function";

function loadPeople() {
  try { const v = JSON.parse(localStorage.getItem(STORE) || "{}"); return { extra: v.extra || [] }; }
  catch { return { extra: [] }; }
}
function savePeople(pp) { try { localStorage.setItem(STORE, JSON.stringify({ extra: pp.extra })); } catch { /* โหมดส่วนตัวบางเบราว์เซอร์เขียนไม่ได้ ไม่เป็นไร */ } }

const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };

function compute() {
  S.p = null; S.res = null;
  if (!S.task || !S.draftSheets) return;
  const task = S.task;
  const { draft, history } = pickSources(S.draftSheets);
  if (!draft) throw new Error("ไฟล์ Draft Contract ไม่มีชีตที่มีข้อมูล");
  S.src = { draft, history };
  // งานเก่าที่ Assign ว่างแบ่งรวมกับงานใหม่ (พี่ปอนด์เลือก 04/12/2026) ตัวเลขข้างชื่อรวมกันจึงเท่าแถวใน taskList
  S.p = plan({ task, draft, history, today: today(), assignBlank: true });
}

/* ‼️ 05/12/2026 พี่ปอนด์: "ถ้าไม่มีงานไม่ควรขึ้นมา" "จะขึ้นมาได้ตอนเพิ่มคนจากเว็บ"
   ชื่อจากไฟล์ขึ้นเฉพาะคนที่มีงานในชีต Draft (ชื่อที่อยู่แค่ใน History คือคนที่ไม่มีงานค้างแล้ว)
   ชื่อที่พิมพ์เพิ่มในเว็บขึ้นเสมอ ; นับครั้งเดียวต่อแผน Draft หลักแสนแถวไม่วนซ้ำทุกครั้งที่วาดใหม่ */
function fileNames() {
  if (!S.p) return [];
  if (!S.p.liveNames) {
    const live = new Set();
    for (const r of S.p.draftRows) { const a = r[S.p.ix.assign]; if (a != null && String(a).trim()) live.add(String(a).trim()); }
    S.p.liveNames = S.p.names.map((n) => n.name).filter((n) => live.has(n));
  }
  return S.p.liveNames;
}
function people() {
  const pp = loadPeople();
  const file = fileNames();
  const names = file.concat(pp.extra.filter((n) => !file.includes(n)));
  return { pp, names, file };
}
const chosen = () => [...document.querySelectorAll("#people input:checked")].map((i) => i.value);

// keep = ใช้ผลแบ่งชุดเดิม (ตอนเลือกชื่อในตารางเอง) แถวอื่นจะไม่ถูกสุ่มใหม่
function redistribute(keep = false) {
  if (!S.p) return;
  if (!keep || !S.base) S.base = assign(S.p, chosen(), S.seed);
  S.res = Object.keys(S.overrides).length ? override(S.p, S.base, S.overrides) : S.base;
  if (S.src) renderSummary();
  renderCounts();
}

function refresh() {
  try { compute(); } catch (e) { showErr(e.message); }
  const ok = !!S.p;
  for (const id of ["#s2", "#s3", "#s4"]) $(id).hidden = !ok;
  if (!ok) return;
  S.overrides = Object.fromEntries(Object.entries(S.overrides).filter(([k]) => +k < S.p.draftRows.length));
  renderSummary();
  S.sel = null;
  renderPeople();
  redistribute();
  renderShare();
  renderTable();
  renderDownload();
}

const CARDS = [["task", "แถวใน taskList", ""], ["new", "งานใหม่", "new"], ["old", "งานเก่า", ""], ["done", "ทำแล้ว", "ok"], ["pending", "งานที่ยังไม่ทำ", "warn"]];
function renderSummary() {
  const st = S.p.stats;
  const chip = (cls, n, l) => el("div", { class: "chip " + cls }, el("div", { class: "n" }, fmt(n)), el("div", { class: "l" }, l));
  // ป้ายสั้นตามที่พี่ปอนด์เลือกคำ 03/12/2026: งานเก่า, งานใหม่, งานที่ยังไม่ทำ, History ทั้งหมดพร้อมจำนวนที่ย้ายเพิ่มวันนี้
  const rep = dayReport(S.p, S.res ? S.res.rows : S.p.draftRows, people().names); // ตัวเลขชุดเดียวกับรูปสรุป ; คนในรายชื่อที่ 0 งานขึ้นด้วย (พี่ปอนด์ 04/12/2026)
  // การ์ด 2 แถว (พี่ปอนด์ 03/12/2026): แถวบนงานวันนี้ แถวล่างประวัติ
  const group = (label, ...cs) => el("div", { class: cs.length === 1 ? "group solo" : "group" }, el("div", { class: "gl" }, label), el("div", { class: "chips" }, ...cs));
  $("#chips").replaceChildren(
    group("งาน",
      ...CARDS.map(([k, l, cls]) => chip(cls, rep.cards[k], l))), // เรียงตามที่พี่ปอนด์ขอ 04/12/2026 ; ทำแล้ว = Status CPA มีค่า
    group("ประวัติ",
      chip("", rep.history, "แถวใน History")),
    perTable(rep),
  );
  // กล่องรายละเอียดเอาออก (พี่ปอนด์ 04/12/2026) เหลือแค่คำเตือนสีแดงเมื่อไฟล์มีปัญหาที่ต้องระวัง
  const n = [];
  if (st.blankTaskKeys) n.push(el("p", { class: "note warn" }, `taskList มี ${fmt(st.blankTaskKeys)} แถวที่ Contract Code ว่าง นับเป็นงานใหม่`));
  if (findCol(S.src.draft.header, COL.assign) < 0) n.push(el("p", { class: "note warn" }, "ไฟล์ draftContract ไม่มีคอลัมน์ Assign ทุกงานจะนับว่ายังไม่มีคนรับ ตรวจว่าใส่ไฟล์ถูกช่อง"));
  // แถวที่ตัดออกต้องบอก ไม่หายเงียบ (พี่ปอนด์เคาะ 05/12/2026 แถวซ้ำทุกช่องเหลือแถวเดียว)
  if (st.dupHistory) n.push(el("p", { class: "note" }, `History มีแถวซ้ำกันทุกช่อง ${fmt(st.dupHistory)} แถว เก็บไว้แถวเดียว`));
  // คอลัมน์ที่ไม่ได้ใช้ อยู่ตรงขั้นโหลดไฟล์ ข้อความสั้น เหลืองเรียบ (พี่ปอนด์ 05/12/2026)
  const un = unusedColumns(S.p, S.src.draft.header, S.src.history && S.src.history.header); // History ตาม taskList เหมือนกัน คอลัมน์ที่ตัดทิ้งต้องบอก
  $("#unused").hidden = !un.length;
  $("#unused").textContent = un.length ? `คอลัมน์ที่ไม่ได้ใช้: ${un.join(", ")}` : ""; // แถบเหลือง
  $("#notes").replaceChildren(...n);
}

// ตารางงานรายคน (พี่ปอนด์ขอ 04/12/2026 หลังเห็นในรูปสรุป) ตัวเลขชุดเดียวกับรูป, คนในรายชื่อที่ยังไม่มีงานขึ้นเป็นศูนย์
const PER_HEAD = ["ชื่อ", "งานใหม่", "งานทั้งหมด", "ยังไม่ทำ"];
const DAY_HEAD = "วันที่เข้า Draft";
// หน้ากว้างขึ้น (พี่ปอนด์ 05/12/2026) จอกว้างโชว์ 6 วันก่อนพับ จอแคบ 3 วันเหมือนเดิม
const dayMax = () => (innerWidth >= 1100 ? 6 : 3);   // มาจากคอลัมน์ Submit Date to Draft คือวันที่งานเข้ากล่อง Draft (พี่ปอนด์ถามคำ 04/12/2026 ฟ้าเสนอคำนี้)
function perTable(rep) {
  if (!rep.people.length) return null;
  const num = (v, cls) => el("td", { class: "num" + (v && cls ? " " + cls : "") }, fmt(v));
  /* ยังไม่ทำแยกวันส่ง Draft ต่อท้ายเป็นคอลัมน์สุดท้าย วันเก่าก่อน (พี่ปอนด์เลือก 04/12/2026)
     ‼️ ลองมาแล้วสองแบบที่พี่ไม่เอา: กดชื่อกางเป็นแถวย่อย ("ดูแล้วแอบงงมาก") และแถบใต้แถว ("ยังไม่ตอบโจทย์")
     ช่องว่างจริงระหว่างคำ โปรแกรมอ่านจอไม่อ่านติดกัน */
  /* วันเยอะ: โชว์ 3 วันเก่าสุดก่อน (ค้างนานสุดควรรีบสุด) ต่อด้วยปุ่ม +N วัน กดแล้วกางครบในช่องเดิม (ฟ้าเสนอ พี่ปอนด์ตกลง 04/12/2026)
     ตารางวาดใหม่ทุกครั้งที่ติ๊กหรือเปลี่ยนคน จึงจำคนที่กางไว้ใน S.dayAll */
  const all = (S.dayAll ||= new Set());
  const chip = (x) => el("span", { class: "dchip" }, x.day ? dmy(x.day) : "ไม่มีวันที่เข้า Draft", " ", el("b", {}, `${fmt(x.n)} งาน`));
  const days = (o) => {
    const DAY_MAX = dayMax();
    const ds = o.days || [], open = all.has(o.name), shown = open ? ds : ds.slice(0, DAY_MAX);
    const more = ds.length > DAY_MAX ? el("button", { type: "button", class: "dmore", "aria-expanded": String(open), onclick: () => { if (open) all.delete(o.name); else all.add(o.name); renderSummary(); } },
      open ? "ย่อ" : `+${fmt(ds.length - DAY_MAX)} วัน`) : null;
    return el("td", { class: "days" }, ...[...shown.map(chip), more].filter(Boolean).flatMap((n, i) => (i ? [" ", n] : [n])));
  };
  const row = (o) => el("tr", {}, el("td", {}, o.name), num(o.new, "new"), num(o.total), num(o.pending, "warn"), days(o));
  // พับไว้ก่อน อยากดูค่อยกาง (พี่ปอนด์ 04/12/2026) ; สรุปวาดใหม่ทุกครั้งที่ติ๊กหรือเปลี่ยนคน จึงจำสถานะกางไว้ใน S.perOpen ไม่ให้พับกลับเอง
  const box = el("details", { class: "per", open: !!S.perOpen, ontoggle: (e) => { S.perOpen = e.currentTarget.open; } },
    el("summary", {}, el("span", { class: "gl" }, "งานรายคน"), el("span", { class: "cnt" }, ` ${fmt(rep.people.length)} คน`)),
    el("div", { class: "wrap" }, el("table", { class: "tbl per" },
      el("thead", {}, el("tr", {}, ...PER_HEAD.map((h, i) => el("th", { class: i ? "num" : null }, h)), el("th", { class: "days" }, DAY_HEAD))),
      el("tbody", {}, ...rep.people.map(row)))));   // แถวรวมเอาออก การ์ดบนบอกยอดรวมแล้ว (พี่ปอนด์ 04/12/2026)
  return el("div", { class: "group" }, box);
}

function renderPeople() {
  const { names } = people();
  // ‼️ ชื่อจากไฟล์เอาออกไม่ได้ เพราะเป็นประวัติจริงในคอลัมน์ Assign ของไฟล์ Excel (พี่ปอนด์ยืนยัน 04/12/2026 หลังลองให้เอาออกได้ทุกคนแล้วงง)
  //    เอาออกได้เฉพาะชื่อที่พิมพ์เพิ่มในเว็บ ; ห้ามส่ง null เข้า replaceChildren จะขึ้นคำว่า null บนจอ (พี่ปอนด์เจอ 04/12/2026)
  const fromFile = new Set(fileNames());
  const sel = S.sel || new Set(names);
  $("#people").replaceChildren(...names.map((name) => el("label", { class: "person" },
    el("input", { type: "checkbox", value: name, checked: sel.has(name), onchange: onPick }),
    name, el("span", { class: "c", "data-n": name }),
    ...(fromFile.has(name) ? [] : [el("button", { type: "button", class: "x", "aria-label": `เอาชื่อ ${name} ออก`, title: "เอาชื่อที่เพิ่มเองออก", onclick: (e) => { e.preventDefault(); removeName(name); } }, "×")]))));
  if (!names.length) $("#people").replaceChildren(el("p", { class: "note" }, "ไฟล์เดิมยังไม่มีชื่อในคอลัมน์ Assign เพิ่มชื่อคนข้างล่างได้"));
  renderCounts();
}

// ข้างชื่อแต่ละคน = งานทั้งหมดของคนนั้นในไฟล์ที่จะโหลด รวมงานใหม่ที่เพิ่งแบ่ง (พี่ปอนด์ 03/12/2026)
function renderCounts() {
  if (!S.res) return;
  const cnt = new Map();
  for (const r of S.res.rows) { const a = r[S.p.ix.assign] == null ? "" : String(r[S.p.ix.assign]).trim(); if (a) cnt.set(a, (cnt.get(a) || 0) + 1); }
  for (const sp of document.querySelectorAll("#people .c[data-n]")) sp.textContent = `${fmt(cnt.get(sp.dataset.n) || 0)} งาน`;
}

// ชื่อที่เพิ่มเองเอาออกได้ ทีมเพิ่มหรือลดคนได้ในอนาคต (พี่บอก 03/12/2026) ; ชื่อที่มาจากไฟล์เอาออกไม่ได้ แค่ไม่ติ๊ก
function removeName(name) {
  const pp = loadPeople();
  savePeople({ extra: pp.extra.filter((n) => n !== name) });
  if (S.sel) S.sel.delete(name);
  for (const k of Object.keys(S.overrides)) if (S.overrides[k] === name) delete S.overrides[k];
  renderPeople(); redistribute(); renderShare(); renderTable(); renderDownload();
}

// เลือกชื่อในตารางเองแล้วคนนั้นยังไม่ได้ติ๊ก = เขามีงานวันนี้ ติ๊กให้ตาม (พี่ปอนด์ 04/12/2026)
// ไม่แบ่งงานใหม่ทั้งชุด แถวอื่นคงชื่อเดิม ; ถ้าภายหลังติ๊กหรือเอาออกเอง ค่อยแบ่งใหม่ตามรายชื่อที่ติ๊ก
function tickIfPicked(name) {
  if (!name) return;
  const box = [...document.querySelectorAll("#people input")].find((i) => i.value === name);
  if (box && !box.checked) { box.checked = true; S.sel = new Set(chosen()); }
}

function onPick() {
  S.sel = new Set(chosen());
  redistribute(); renderShare(); renderTable(); renderDownload();
}

// หน้าเว็บโชว์เฉพาะงานใหม่ ; งานเก่าที่ Assign ว่างระบบแบ่งเติมในไฟล์ให้ แต่ไม่โชว์ (พี่ปอนด์ 04/12/2026)
const newRows = () => S.p.draftRows.map((_, i) => i).filter((i) => S.p.status[i] === "new");

function renderShare() {
  const box = $("#share");
  const rowsNew = newRows();
  if (!rowsNew.length) { box.replaceChildren(el("em", {}, "วันนี้ไม่มีงานใหม่")); return; }   // ตัวหนังสือธรรมดา สั้น ๆ (พี่ปอนด์ 04/12/2026 "แค่นี้พอ")
  if (!chosen().length) { box.replaceChildren(el("span", {}, `มีงานใหม่ ${fmt(rowsNew.length)} งาน ติ๊กชื่อคนอย่างน้อย 1 คน`)); return; }
  const cnt = {};
  for (const i of rowsNew) { const a = S.res.rows[i][S.p.ix.assign]; if (a != null && String(a).trim()) cnt[a] = (cnt[a] || 0) + 1; }
  const per = Object.entries(cnt).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "th"));
  box.replaceChildren(el("em", {}, `งานใหม่ ${fmt(rowsNew.length)} งาน แบ่งเป็น`), ...per.map(([n, c]) => el("span", {}, el("b", {}, n), ` ${fmt(c)} งาน`)));
}

const TBL_OPEN_MAX = 20, TBL_SHOW_MAX = 1000;
function renderTable() {
  const p = S.p;
  const keyCol = findCol(p.draftHeader, COL.key);
  const locCol = findCol(p.draftHeader, "Location Id");
  const show = p.draftRows.map((_, i) => i).filter((i) => p.status[i] === "new" || (i in S.overrides));
  const tbl = $("#tbl");
  const box = $("#tblBox");
  box.hidden = !show.length;
  if (!show.length) { tbl.replaceChildren(); return; }
  // ตารางแบ่งงานพับได้ (พี่ปอนด์ 05/12/2026 งานหลายร้อยแถว) ไม่เกิน 20 แถวกางไว้ เกินนั้นพับไว้ก่อน ; ถ้าคนกดเองจำไว้
  box.open = S.tblOpen ?? show.length <= TBL_OPEN_MAX;
  $("#tblCnt").textContent = `${fmt(show.length)} งาน`;
  // พับอยู่ไม่ต้องสร้างแถว (งานใหม่หลักแสนถึงล้าน สร้างช่องเลือกทุกแถวหน้าค้าง 05/12/2026) กางเมื่อไหร่ค่อยสร้าง
  if (!box.open) { tbl.replaceChildren(); return; }
  const { names } = people();
  const opts = (cur) => {
    const list = [...new Set([...chosen(), ...names, ...(cur ? [cur] : [])])];
    return [el("option", { value: "" }, "(ว่าง)"), ...list.map((n) => el("option", { value: n, selected: n === cur }, n))];
  };
  const head = el("tr", {}, el("th", {}, "Row in taskList"), el("th", {}, COL.key), locCol >= 0 ? el("th", { class: "loc" }, "Location Id") : null, el("th", {}, "Assign"));
  /* ช่องค้นหาใต้หัวทุกคอลัมน์ (พี่ปอนด์ 05/12/2026 "มีช่องค้นหาแต่ละอันเลย 4 ช่อง") ค้นจากทุกงาน ไม่ใช่แค่ที่โชว์
     พิมพ์แล้ววาดเฉพาะแถว ช่องค้นหาไม่ถูกสร้างใหม่ โฟกัสไม่หลุด ; Assign ว่างค้นด้วยคำว่า ว่าง */
  const cols = [["n", "Row in taskList"], ["code", COL.key], ...(locCol >= 0 ? [["loc", "Location Id"]] : []), ["who", "Assign"]];
  S.tblQ = S.tblQ || {};
  const valOf = (i, k) => {
    const row = S.res.rows[i];
    if (k === "n") return String(i + 2);
    if (k === "code") return String(row[keyCol] ?? "");
    if (k === "loc") return String(row[locCol] ?? "");
    const a = row[S.p.ix.assign];
    return a == null || String(a).trim() === "" ? "(ว่าง)" : String(a);
  };
  const qrow = el("tr", { class: "q" }, ...cols.map(([k, label]) => el("th", k === "loc" ? { class: "loc" } : {},
    el("input", { type: "search", value: S.tblQ[k] || "", placeholder: "ค้นหา", "aria-label": `ค้นหา ${label}`, "data-q": k,
      oninput: (e) => { S.tblQ[k] = e.target.value; drawBody(); } }))));
  const tbody = el("tbody");
  const drawBody = () => {
    const qs = cols.map(([k]) => [k, (S.tblQ[k] || "").trim().toLowerCase()]).filter(([, q]) => q);
    const hit = qs.length ? show.filter((i) => qs.every(([k, q]) => valOf(i, k).toLowerCase().includes(q))) : show;
    const more = hit.length - TBL_SHOW_MAX;
    const shown = more > 0 ? hit.slice(0, TBL_SHOW_MAX) : hit;
    const body = shown.map((i) => {
      const row = S.res.rows[i];
      const sel = el("select", { "aria-label": `Assign แถว ${i + 2}`, onchange: (e) => { S.overrides[i] = e.target.value; tickIfPicked(e.target.value); redistribute(true); renderShare(); renderDownload(); } }, opts(row[S.p.ix.assign]));
      return el("tr", {}, el("td", {}, String(i + 2)), el("td", { class: "code" }, row[keyCol] ?? ""), locCol >= 0 ? el("td", { class: "loc" }, row[locCol] ?? "") : null, el("td", {}, sel));
    });
    const span = cols.length;
    if (!hit.length) body.push(el("tr", { class: "more" }, el("td", { colspan: span }, "ไม่พบงานที่ตรงกับคำค้น")));
    // ‼️ แถวที่เกินไม่โชว์ แต่แบ่งงานให้ครบแล้ว อยู่ในไฟล์ผลทุกแถว
    else if (more > 0) body.push(el("tr", { class: "more" }, el("td", { colspan: span }, qs.length
      ? `พบ ${fmt(hit.length)} งาน แสดง ${fmt(TBL_SHOW_MAX)} งานแรก พิมพ์คำค้นเพิ่มเพื่อหาที่เหลือ`
      : `แสดง ${fmt(TBL_SHOW_MAX)} งานแรก อีก ${fmt(more)} งานแบ่งให้แล้วตามจำนวนด้านบน อยู่ในไฟล์ผลครบ`)));
    tbody.replaceChildren(...body);
  };
  drawBody();
  tbl.replaceChildren(el("thead", {}, head, qrow), tbody);
}

function renderDownload() {
  const name = outName(S.p.today);
  // บันทึกทับได้เมื่อได้ที่จับไฟล์ .xlsx มาจากการลากวางหรือตัวเลือกไฟล์ (ไฟล์ CSV เขียน xlsx ทับไม่ได้)
  const h = S.handles["#dropDraft"];
  const ok = !!h && /\.xlsx$/i.test(h.name);
  $("#save").hidden = !ok;
  if (!ok) $("#saveNote").hidden = true;   // ‼️ ไม่มีคำอธิบายใต้ปุ่มโหลด (พี่ปอนด์ 04/12/2026) บรรทัดนี้ขึ้นเฉพาะตอนบอกผลการบันทึก
  if (ok) $("#saveText").replaceChildren("บันทึกทับไฟล์ ", el("span", { class: "nw" }, h.name));
  // ปุ่มย้อนกลับโผล่หลังบันทึกทับสำเร็จ เฉพาะไฟล์เดียวกับที่ทับ ; แนบไฟล์ใหม่แล้วยังย้อนไฟล์ที่ทับไปได้จนปิดหน้า
  $("#undoSave").hidden = !S.backup;
  if (S.backup) $("#undoText").replaceChildren("ย้อนกลับไฟล์ก่อนบันทึกทับ ", el("span", { class: "nw" }, S.backup.h.name));
  $("#dlText").replaceChildren("ดาวน์โหลดไฟล์ ", el("span", { class: "nw" }, name)); // ชื่อไฟล์ไม่ขาดกลางวันที่บนมือถือ
  $("#imgText").replaceChildren("ดาวน์โหลดรูป ", el("span", { class: "nw" }, name.replace(/\.xlsx$/, ".png"))); // แบบเดียวกับปุ่มไฟล์ (พี่ปอนด์ 04/12/2026)
}

/* ── เขียนไฟล์ ─────────────────────────────────────────────── */
function widths(header, rows) {
  return header.map((h, c) => {
    let n = String(h).length;
    for (const r of rows.slice(0, 2000)) { const v = r[c]; n = Math.max(n, v == null ? 0 : v instanceof Date ? 10 : String(v).length); }
    return { wch: Math.min(46, Math.max(9, n + 2)) };
  });
}
function sheetOf(header, rows) {
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows], { cellDates: true, dateNF: "dd/mm/yyyy" });
  ws["!cols"] = widths(header, rows);
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: header.length - 1 } }) };
  return ws;
}

/* หัวตารางตัวหนาพื้นฟ้าอ่อน ตัวหนังสือน้ำเงินเข้ม เข้ากับหน้าเว็บ (พี่ปอนด์ไม่เอาเขียว 04/12/2026) ฟอนต์ 12 เท่าเนื้อตาราง
   SheetJS รุ่นฟรีเขียนสไตล์ไม่ได้ จึงแก้ XML หลังเขียน
   bold = { ลำดับชีตเริ่ม 1: [เลขแถว Excel] } แถวเหล่านี้ตัวหนาไม่มีพื้น (แถวชื่อคนกับแถวรวมของชีต Summary)
   tones = { ลำดับชีต: { head: ["need" | "opt" | "err" ต่อคอลัมน์], err: { col, rows: [เลขแถว] } } } สีแบบ Template ของ PV Desk
   (พี่ปอนด์ 04/12/2026): บังคับกรอก พื้นแดงอ่อนตัวแดง, ไม่บังคับ พื้นเทาตัวเทาเข้ม, ERROR หัวแดงและช่องของแถวที่ผิดระบายแดง */
const colLetter = (c) => { let s = ""; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const FONTS = [["FF0F4A94", true], ["FF1B2333", true], ["FFA80000", true], ["FF5F5B57", true], ["FFA80000", false]];
const FILLS = ["FFDCE9F8", "FFFDECEC", "FFF2F2F2"];
export async function styleHeaders(u8, bold = {}, tones = {}) {
  const zip = await JSZip.loadAsync(u8);
  const sp = "xl/styles.xml";
  let st = await zip.file(sp).async("string");
  let f0 = 0, l0 = 0, x0 = 0;
  const font = ([rgb, b]) => `<font>${b ? "<b/>" : ""}<sz val="12"/><color rgb="${rgb}"/><name val="Calibri"/><family val="2"/></font>`;
  st = st.replace(/<fonts count="(\d+)"([^>]*)>([\s\S]*?)<\/fonts>/, (m, c, a, inner) => { f0 = +c; return `<fonts count="${+c + FONTS.length}"${a}>${inner}${FONTS.map(font).join("")}</fonts>`; });
  st = st.replace(/<fills count="(\d+)"([^>]*)>([\s\S]*?)<\/fills>/, (m, c, a, inner) => { l0 = +c; return `<fills count="${+c + FILLS.length}"${a}>${inner}${FILLS.map((rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`).join("")}</fills>`; });
  // xf ใหม่ตามลำดับ: หัวฟ้า, ตัวหนาไม่มีพื้น, หัวบังคับ, หัวไม่บังคับ, ช่อง ERROR
  const XF = [[0, l0], [1, 0], [2, l0 + 1], [3, l0 + 2], [4, l0 + 1]];
  st = st.replace(/<cellXfs count="(\d+)"([^>]*)>([\s\S]*?)<\/cellXfs>/, (m, c, a, inner) => { x0 = +c; return `<cellXfs count="${+c + XF.length}"${a}>${inner}${XF.map(([fo, fi]) => `<xf numFmtId="0" fontId="${f0 + fo}" fillId="${fi}" borderId="0" xfId="0" applyFont="1"${fi ? ' applyFill="1"' : ""}/>`).join("")}</cellXfs>`; });
  if (!f0 || !l0 || !x0) return u8; // โครง styles.xml ไม่ตรงที่คาด ไม่แต่งดีกว่าไฟล์เสีย
  const xf = { head: x0, bold: x0 + 1, need: x0 + 2, opt: x0 + 3, err: x0 + 2, cell: x0 + 4 };
  zip.file(sp, st);
  const setRow = (x, r, id) => x.replace(new RegExp(`<row r="${r}"([^>]*)>([\\s\\S]*?)</row>`), (m, a, inner) =>
    `<row r="${r}"${a}>${inner.replace(new RegExp(`<c r="([A-Z]+${r})"(?: s="\\d+")?`, "g"), `<c r="$1" s="${id}"`)}</row>`);
  const setCell = (x, ref, id) => x.replace(new RegExp(`<c r="${ref}"(?: s="\\d+")?`), `<c r="${ref}" s="${id}"`);
  for (const f of Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))) {
    const no = +f.match(/sheet(\d+)\.xml$/)[1];
    let x = await zip.file(f).async("string");
    const t = tones[no];
    if (t && t.head) t.head.forEach((k, c) => { x = setCell(x, `${colLetter(c)}1`, xf[k]); });
    else x = setRow(x, 1, xf.head);
    if (t && t.err) for (const r of t.err.rows) x = setCell(x, `${colLetter(t.err.col)}${r}`, xf.cell);
    for (const r of bold[no] || []) x = setRow(x, r, xf.bold);
    zip.file(f, x);
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
const needCols = (kind, header) => { const need = new Set(RULES[kind].filter((r) => r.need).map((r) => r.col)); return header.map((h) => (need.has(h) ? "need" : "opt")); };

/* dropdown Status CPA กับช่องวันที่ Submit Date CPA (พี่ปอนด์ 04/12/2026) SheetJS รุ่นฟรีเขียน data validation ไม่ได้ จึงแทรก XML เอง
   dv = { ลำดับชีตเริ่ม 1: [{ col: เลขคอลัมน์เริ่ม 0, type: "list" | "date" }] } ครอบถึงแถว 5000 ให้แถวที่ทีมเพิ่มเองก็มี dropdown */
export async function addValidation(u8, dv) {
  const zip = await JSZip.loadAsync(u8);
  for (const [sheetNo, list] of Object.entries(dv)) {
    const f = `xl/worksheets/sheet${sheetNo}.xml`;
    if (!zip.file(f) || !list.length) continue;
    const items = list.map(({ col, type }) => {
      const ref = `${colLetter(col)}2:${colLetter(col)}5000`;
      return type === "list"
        ? `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Status CPA" error="เลือกจากรายการ ${STATUS_CPA.join(", ")}" sqref="${ref}"><formula1>"${STATUS_CPA.join(",")}"</formula1></dataValidation>`
        : `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="วันที่" error="กรอกเป็นวันที่ เช่น 02/12/2026" sqref="${ref}"><formula1>1</formula1></dataValidation>`;
    }).join("");
    let x = await zip.file(f).async("string");
    const block = `<dataValidations count="${list.length}">${items}</dataValidations>`;
    // ลำดับตาม schema ของ Excel: dataValidations ต้องอยู่ก่อนทุกส่วนเหล่านี้ (ใส่หลัง ignoredErrors แล้ว Excel เปิดไม่ได้ จับได้ 04/12/2026)
    const at = x.search(/<(hyperlinks|printOptions|pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|customProperties|cellWatches|ignoredErrors|smartTags|drawing|legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)\b|<\/worksheet>/);
    x = x.slice(0, at) + block + x.slice(at);
    zip.file(f, x);
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
const dvFor = (header) => [{ col: findCol(header, COL.status), type: "list" }, { col: findCol(header, COL.submit), type: "date" }].filter((d) => d.col >= 0);

/* template draftContract สำหรับทีมที่เริ่มใหม่ หรือเตรียมไฟล์รอบแรก: ชีต Draft History และกติกา */
async function downloadTemplate() {
  const head = TEMPLATE_HEAD; // ลำดับที่พี่ปอนด์สั่ง 05/12/2026 ตัวอ่านหาคอลัมน์ตามชื่อ ลำดับไม่มีผล
  const hHead = [...head, COL.moved, COL.round];
  const wb = XLSX.utils.book_new();
  const d = XLSX.utils.aoa_to_sheet([head]);
  d["!cols"] = head.map((h) => ({ wch: Math.min(32, Math.max(14, h.length + 4)) }));
  XLSX.utils.book_append_sheet(wb, d, "Draft");
  XLSX.utils.book_append_sheet(wb, summarySheet(null, false), SUMMARY_SHEETS.pending); // Template มีชีตเหมือนไฟล์ผล (พี่ปอนด์ 04/12/2026)
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([hHead]), "History");
  XLSX.utils.book_append_sheet(wb, summarySheet(null, true), SUMMARY_SHEETS.done); // สรุปงานทำแล้วจาก History (พี่ปอนด์ 05/12/2026)
  const rs = XLSX.utils.aoa_to_sheet([...rulesSheet("draft", head), ...HISTORY_HELP]);
  rs["!cols"] = [{ wch: 26 }, { wch: 10 }, { wch: 30 }, { wch: 26 }];
  XLSX.utils.book_append_sheet(wb, rs, "How to fill");
  let u8 = await styleHeaders(new Uint8Array(xlsxBytes(wb, { bookType: "xlsx", type: "array", compression: true })), {},
    { 1: { head: needCols("draft", head) }, 3: { head: needCols("draft", hHead) } });
  u8 = await addValidation(u8, { 1: dvFor(head) });
  u8 = await addSummaryPivot(u8, { header: head, rows: [], sheetNo: 2, done: false });
  u8 = await addSummaryPivot(u8, { header: hHead, rows: [], sheetNo: 4, done: true });
  saveBytes(u8, "draftContract Template.xlsx");
}
function saveBytes(u8, name) {
  const url = URL.createObjectURL(new Blob([u8], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = el("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ช่องที่มีแต่ช่องว่างเขียนเป็นช่องว่างจริง หน้าเว็บนับว่ายังไม่ทำ แต่ PivotTable ของ Excel นับว่ามีค่า (เจอจาก Excel จริง 04/12/2026)
const clean = (rows) => rows.map((r) => r.map((v) => (typeof v === "string" && v.trim() === "" ? null : v)));
const SUM_HEAD = ["Assign / Submit Date to Draft", PENDING_HEAD];
const DONE_SUM_HEAD = ["Assign / " + COL.submit, DONE_HEAD];

/* ชีต Summary เป็น PivotTable จริง (พี่ปอนด์ 04/12/2026) จาก Excel Table tblDraft ของชีต Draft: แถว Assign แล้ว Submit Date to Draft
   ตัวกรอง Status CPA ติ๊กเฉพาะช่องว่าง (เดิม Remark CPA เอาออกแล้ว 04/12/2026) นับ Contract Code ; ค่าที่เห็นในเซลล์เขียนไว้ก่อนตามรูปของ PivotTable Excel คำนวณทับเองตอนเปิด */
async function addSummaryPivot(u8, { header, rows, sheetNo, lines, done }) {
  // done = false : ชีต Summary Pending จาก tblDraft (ชีต 1) แถว Assign แล้ว Submit Date to Draft กรอง Status CPA เฉพาะช่องว่าง
  // done = true  : ชีต Summary Done จาก tblHistory (ชีต 3) แถว Assign แล้ว Submit Date CPA กรอง Status CPA เฉพาะที่มีค่า (พี่ปอนด์ 05/12/2026)
  const k = findCol(header, COL.key), a = findCol(header, COL.assign), r = findCol(header, COL.status), d = findCol(header, done ? COL.submit : "Submit Date to Draft");
  if ([k, a, r, d].some((i) => i < 0)) return u8;
  const zip = await JSZip.loadAsync(u8);
  const [srcSheet, srcName, tName, tId] = done ? [3, "History", "tblHistory", 2] : [1, "Draft", "tblDraft", 1];
  const table = tableOk(header);
  if (table) await addTable(zip, { sheetNo: srcSheet, name: tName, header, rowCount: rows.length, id: tId });
  const src = table ? { table: tName } : { ref: `A1:${colName(header.length - 1)}${rows.length + 1}`, sheet: srcName };
  const H = done ? DONE_SUM_HEAD : SUM_HEAD;
  const xml = pivotXml({ header, rows, source: src, rowCols: [a, d], dateCols: new Set([d]), page: { col: r, keep: done ? (key) => key !== null : (key) => key === null, seed: STATUS_CPA }, dataCol: k, dataName: H[1], rowCaption: H[0], lines, dateFmt: await dateFormatId(zip), name: done ? "PivotDone" : "PivotSummary", cacheId: done ? 2 : 1 });
  await addPivot(zip, { sheetNo, xml, cacheId: done ? 2 : 1 });
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
const colName = (c) => { let s = ""; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
function summarySheet(sm, done) {
  const ws = XLSX.utils.aoa_to_sheet([[COL.status, done ? "(Multiple Items)" : "(blank)"], [], done ? DONE_SUM_HEAD : SUM_HEAD, ...(sm ? sm.rows : [])], { cellDates: true, dateNF: "dd/mm/yyyy" });
  ws["!cols"] = [{ wch: 34 }, { wch: 26 }];
  return ws;
}

/* ไฟล์ผล 5 ชีต เขียนรอบเดียวด้วยตัวเขียนทยอย (05/12/2026) แทน SheetJS แล้ว JSZip แก้ซ้ำทีละขั้น
   วัดเดิม History 200,000 แถว 41.8 วิ หน้าค้าง 16.6 วิ (.claude/evidence/2026-12-05-cpa-scale) ; หน้าตาไฟล์เหมือนเดิมทุกอย่าง
   คอลัมน์เรียงตาม templateOrder ด้วย map ไม่สร้างสำเนาแถว ; ข้อความที่มีแต่ช่องว่างเขียนเป็นช่องว่าง (แทน clean) */
const XTONE = { need: XS.need, opt: XS.opt };
function dataSheet(name, header0, rows, kind) {
  const ord = templateOrder(header0), header = ord.map((i) => header0[i]);
  const cols = header.map((h, c) => {
    let n = String(h).length;
    for (let k = 0; k < Math.min(rows.length, 2000); k++) { const v = rows[k][ord[c]]; n = Math.max(n, v == null ? 0 : v instanceof Date ? 10 : String(v).length); }
    return Math.min(46, Math.max(9, n + 2));
  });
  return { name, header, rows, map: ord, cols, blankSpaces: true, autofilter: true, headStyles: needCols(kind, header).map((k) => XTONE[k]) };
}
function pivotFor(sh, done, lines) {
  const H = sh.header, k = findCol(H, COL.key), a = findCol(H, COL.assign), r = findCol(H, COL.status), d = findCol(H, done ? COL.submit : "Submit Date to Draft");
  if ([k, a, r, d].some((i) => i < 0)) return null;
  const table = tableOk(H);
  if (table) sh.table = { name: done ? "tblHistory" : "tblDraft" };
  const src = table ? { table: sh.table.name } : { ref: `A1:${colName(H.length - 1)}${sh.rows.length + 1}`, sheet: sh.name };
  const SH = done ? DONE_SUM_HEAD : SUM_HEAD;
  return pivotXml({ header: H, rows: sh.rows, map: sh.map, source: src, rowCols: [a, d], dateCols: new Set([d]), page: { col: r, keep: done ? (key) => key !== null : (key) => key === null, seed: STATUS_CPA },
    dataCol: k, dataName: SH[1], rowCaption: SH[0], lines, dateFmt: DATE_FMT_ID, name: done ? "PivotDone" : "PivotSummary", cacheId: done ? 2 : 1 });
}
const sumSheet = (name, sm, done) => ({ name, header: [COL.status, done ? "(Multiple Items)" : "(blank)"], rows: [[], done ? DONE_SUM_HEAD : SUM_HEAD, ...(sm ? sm.rows : [])], cols: [34, 26] });

export async function buildFile(p, res, onProgress) {
  let sm = null, sd = null;
  try { sm = summary(p, res.rows); } catch { sm = null; } // ไม่มีคอลัมน์ Submit Date to Draft ข้ามชีตนี้ (หน้าจอบอกไว้แล้ว)
  try { sd = summaryDone(p); } catch { sd = null; } // History ไม่มี Submit Date CPA ข้ามชีตนี้
  const dr = dataSheet("Draft", p.draftHeader, res.rows, "draft");
  const hi = dataSheet("History", p.historyHeader, p.historyRows, "draft");
  dr.validations = dvFor(dr.header).map((v) => ({ ...v, toRow: Math.min(1048576, Math.max(5000, dr.rows.length + 1)),
    ...(v.type === "list" ? { list: STATUS_CPA, title: "Status CPA", error: `เลือกจากรายการ ${STATUS_CPA.join(", ")}` } : { title: "วันที่", error: "กรอกเป็นวันที่ เช่น 02/12/2026" }) }));
  const sheets = [dr];
  if (sm) { const s2 = sumSheet(SUMMARY_SHEETS.pending, sm, false); s2.pivot = pivotFor(dr, false, 1 + sm.rows.length); if (!s2.pivot) delete s2.pivot; sheets.push(s2); }
  sheets.push(hi);
  if (sd) { const s4 = sumSheet(SUMMARY_SHEETS.done, sd, true); s4.pivot = pivotFor(hi, true, 1 + sd.rows.length); if (!s4.pivot) delete s4.pivot; sheets.push(s4); }
  // ชีต How to fill แบบเดียวกับ Template (พี่ปอนด์ 04/12/2026) อยู่ท้ายสุด ตัวอ่านข้ามเพราะไม่มีคอลัมน์ Contract Code ในหัว
  const rs = rulesSheet("draft", dr.header);
  sheets.push({ name: "How to fill", header: rs[0], rows: [...rs.slice(1), ...HISTORY_HELP], cols: [26, 10, 30, 26] });
  return writeWorkbook(sheets, { onProgress, theme: true }); // สีหัว Summary เท่ากับ Template (30/12/2026)
}

/* รูปสรุปของวัน (พี่ปอนด์ขอ 04/12/2026 เผื่ออยากได้รูปวันที่ชนไฟล์) วาดเองบน canvas ไม่ต้องพึ่งไลบรารีจับภาพหน้าจอ
   กว้าง 960 วาดที่ 2 เท่าได้ 1920 px คมพอส่งในแชท ; สีและฟอนต์ชุดเดียวกับหน้าเว็บ */
const C = { bg: "#f3f5f9", card: "#ffffff", ink: "#1b2333", muted: "#5d6678", line: "#e4e8ef", soft: "#f7f9fc", blue: "#1462c4", blueSoft: "#eaf2fc", red: "#c8102e", redSoft: "#fdecef", redLine: "#f6c9d1" };
const FONT = '"FK Sarabun","Leelawadee UI",Tahoma,sans-serif';
const dmy = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
function box(g, x, y, w, h, r, fill, stroke) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
}
function text(g, s, x, y, { size = 16, weight = 400, color = C.ink, align = "left" } = {}) {
  g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = "alphabetic";
  g.fillText(s, x, y);
}
async function drawDay(rep) {
  await Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 16px "FK Sarabun"`)));
  const W = 960, P = 40, IN = W - P * 2, ROW = 40;
  /* คอลัมน์ แยกวันส่ง Draft ในรูปด้วย (พี่ปอนด์ 04/12/2026) รูปกดไม่ได้ จึงตัดบรรทัดจนเห็นครบทุกวัน แถวสูงตามจำนวนบรรทัด
     จัดป้ายก่อนวาด เพราะต้องรู้ความสูงรูปก่อนสร้าง canvas */
  const DX = P + IN * 0.58, DW = W - P - 16 - DX, CH = 26, CG = 6;
  const mg = document.createElement("canvas").getContext("2d");
  const cwOf = (x) => { mg.font = `400 13px ${FONT}`; const a = mg.measureText(x.day ? dmy(x.day) + " " : "ไม่มีวันที่เข้า Draft ").width; mg.font = `700 13px ${FONT}`; return a + mg.measureText(`${fmt(x.n)} งาน`).width + 20; };
  const lay = rep.people.map((o) => { let cx = 0, ln = 0; const at = (o.days || []).map((x) => { const w = cwOf(x); if (cx && cx + w > DW) { cx = 0; ln++; } const r = { x, cx, ln, w }; cx += w + CG; return r; }); return { at, lines: at.length ? ln + 1 : 1 }; });
  const rowH = lay.map((l) => Math.max(ROW, l.lines * (CH + CG) + 14 - CG));
  const H = 96 + 112 + 64 + 56 + ROW + rowH.reduce((a, h) => a + h, 0) + 64;   // ไม่มีแถวรวมแล้ว (พี่ปอนด์ 04/12/2026)
  const cv = document.createElement("canvas");
  cv.width = W * 2; cv.height = H * 2;
  const g = cv.getContext("2d");
  g.scale(2, 2);
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  box(g, 16, 16, W - 32, H - 32, 16, C.card, C.line);
  text(g, "CPA Draft Contract", P, 68, { size: 28, weight: 700 });
  text(g, `สรุปวันที่ ${dmy(rep.date)}`, W - P, 68, { size: 18, weight: 600, color: C.muted, align: "right" });
  // การ์ด 5 ใบ
  let y = 96;
  const gap = 12, cw = (IN - gap * 4) / 5;
  CARDS.forEach(([k, l, cls], i) => {
    const x = P + i * (cw + gap);
    const warn = cls === "warn";
    box(g, x, y, cw, 92, 12, warn ? C.redSoft : C.soft, warn ? C.redLine : C.line);
    text(g, fmt(rep.cards[k]), x + 16, y + 46, { size: 30, weight: 700, color: warn ? C.red : cls === "new" ? C.blue : C.ink });
    text(g, l, x + 16, y + 74, { size: 15, color: C.muted });
  });
  y += 92 + 20;
  box(g, P, y, IN, 48, 12, C.soft, C.line);
  text(g, "แถวใน History", P + 16, y + 31, { size: 16, color: C.muted });
  text(g, fmt(rep.history), W - P - 16, y + 32, { size: 20, weight: 700, align: "right" });
  y += 48 + 44;
  // ตารางรายคน
  text(g, "งานรายคน", P, y, { size: 20, weight: 600 });
  y += 16;
  // คอลัมน์ ค้างเก่าสุด เอาออกแล้ว (พี่ปอนด์ 04/12/2026 "เอาออก") รายวันดูในหน้าเว็บกดชื่อกาง หรือ PivotTable
  const cols = [[P + 16, PER_HEAD[0], "left"], [P + IN * 0.30, PER_HEAD[1], "right"], [P + IN * 0.42, PER_HEAD[2], "right"], [P + IN * 0.53, PER_HEAD[3], "right"], [DX, DAY_HEAD, "left"]];
  box(g, P, y, IN, ROW + rowH.reduce((a, h) => a + h, 0), 12, null, C.line);
  g.save(); g.beginPath(); g.roundRect(P, y, IN, ROW, [12, 12, 0, 0]); g.fillStyle = C.soft; g.fill(); g.restore();
  cols.forEach(([x, h, a]) => text(g, h, x, y + 26, { size: 14, weight: 600, color: C.muted, align: a }));
  const line = (yy) => { g.strokeStyle = C.line; g.beginPath(); g.moveTo(P, yy); g.lineTo(W - P, yy); g.stroke(); };
  let yy = y + ROW;
  rep.people.forEach((o, i) => {
    line(yy);
    text(g, o.name, cols[0][0], yy + 26, { size: 16, weight: 600 });
    text(g, fmt(o.new), cols[1][0], yy + 26, { size: 16, color: o.new ? C.blue : C.muted, weight: o.new ? 700 : 400, align: "right" });
    text(g, fmt(o.total), cols[2][0], yy + 26, { size: 16, align: "right" });
    text(g, fmt(o.pending), cols[3][0], yy + 26, { size: 16, color: o.pending ? C.red : C.muted, weight: o.pending ? 700 : 400, align: "right" });
    for (const c of lay[i].at) {
      const cx = DX + c.cx, cy = yy + 7 + c.ln * (CH + CG);
      box(g, cx, cy, c.w, CH, 13, C.card, C.line);
      const lead = c.x.day ? dmy(c.x.day) + " " : "ไม่มีวันที่เข้า Draft ";
      text(g, lead, cx + 10, cy + 18, { size: 13 });
      g.font = `400 13px ${FONT}`;
      text(g, `${fmt(c.x.n)} งาน`, cx + 10 + g.measureText(lead).width, cy + 18, { size: 13, weight: 700, color: C.red });
    }
    yy += rowH[i];
  });
  // แถวรวมเอาออก (พี่ปอนด์ 04/12/2026 "ไม่ต้องมีรวมก็ได้ เพราะ CARD โชว์อยู่แล้ว")
  text(g, `ไฟล์ ${outName(rep.date)}`, P, H - 34, { size: 13, color: C.muted });
  return new Promise((res) => cv.toBlob(res, "image/png"));
}
async function downloadImage() {
  const btn = $("#img");
  btn.disabled = true;
  clearJob();
  try {
    const blob = await drawDay(dayReport(S.p, S.res.rows, people().names));
    const a = el("a", { href: URL.createObjectURL(blob), download: outName(S.p.today).replace(/\.xlsx$/, ".png") });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) { failJob("ทำรูปไม่สำเร็จ " + (e.message || e)); }
  btn.disabled = false;
}

/* ถามก่อนเขียนทับ (พี่ปอนด์ 05/12/2026 "เวลากดมันควรถามยืนยัน") คืน true เมื่อกดยืนยัน */
function askSave(name) {
  const d = $("#saveAsk");
  $("#saveAskName").textContent = name;
  return new Promise((res) => {
    const done = (v) => { d.close(); res(v); };
    $("#saveAskYes").onclick = () => done(true);
    $("#saveAskNo").onclick = () => done(false);
    d.oncancel = (e) => { e.preventDefault(); done(false); };   // กด Esc = ยกเลิก
    d.showModal();
    $("#saveAskNo").focus();                                   // ปุ่มที่ปลอดภัยรับโฟกัสก่อน กด Enter พลาดไม่ทับไฟล์
  });
}
const hhmm = (t = new Date()) => `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")} น.`;
/** ขอสิทธิ์เขียน (ต้องอยู่ในจังหวะที่คนกด) ; คืน false เมื่อไม่ได้สิทธิ์ */
async function canWrite(h) {
  if (!h.queryPermission) return true;
  return (await h.queryPermission({ mode: "readwrite" })) === "granted" || (await h.requestPermission({ mode: "readwrite" })) === "granted";
}
/** เขียน blob ทับไฟล์ ; ‼️ เบราว์เซอร์เขียนลงไฟล์ชั่วคราวก่อนแล้วค่อยสลับตอน close ล้มกลางทางไฟล์เดิมไม่เสีย */
async function writeOver(h, blob) {
  const w = await h.createWritable();
  try { await w.write(blob); await w.close(); }
  catch (e) { try { await w.abort(); } catch { /* ปิดไม่ได้ ไฟล์ชั่วคราวถูกทิ้งเอง */ } throw e; }
}
const lockMsg = (h, e) => (e && /NoModificationAllowed|InvalidModification|InvalidState/.test(e.name || "")
  ? `เขียนทับ ${h.name} ไม่ได้ ไฟล์อาจเปิดอยู่ใน Excel ปิดไฟล์แล้วกดใหม่ ไฟล์เดิมยังไม่ถูกแก้`   // Windows ล็อกไฟล์ที่ Excel เปิดค้าง
  : `เขียนทับไม่สำเร็จ ${(e && e.message) || e} ไฟล์เดิมยังไม่ถูกแก้ ดาวน์โหลดแทนได้`);

async function saveOver() {
  const h = S.handles["#dropDraft"];
  if (!h) return;
  if (!(await askSave(h.name))) return;
  const btn = $("#save");
  btn.disabled = true;
  const note = $("#saveNote");
  const say = (t) => { note.textContent = t; note.hidden = false; };
  try {
    if (!(await canWrite(h))) { say("ยังไม่ได้อนุญาตให้แก้ไฟล์ ไฟล์เดิมยังไม่ถูกแก้ ดาวน์โหลดแทนได้"); return; }
    // เก็บไฟล์บนเครื่องตอนนี้ไว้ก่อนทับ ใช้ย้อนกลับ (พี่ปอนด์ 05/12/2026 "ย้อนกลับที่ทับได้ด้วย") อ่านตอนกด ไม่ใช่ตอนแนบ ไฟล์ที่ถูกแก้ระหว่างนั้นก็ย้อนได้ตรง
    const old = await (await h.getFile()).arrayBuffer();
    const blob = await buildFile(S.p, S.res, (k, n) => { $("#saveText").textContent = `กำลังเขียนไฟล์ ${Math.round((100 * k) / n)}%`; });
    await writeOver(h, blob);
    S.backup = { h, old };
    say(`บันทึกทับ ${h.name} แล้ว ${hhmm()}`);
  } catch (e) { say(lockMsg(h, e)); }
  finally { renderDownload(); btn.disabled = false; }
}

async function undoSave() {
  const b = S.backup;
  if (!b) return;
  const btn = $("#undoSave");
  btn.disabled = true;
  const note = $("#saveNote");
  try {
    if (!(await canWrite(b.h))) { note.textContent = "ยังไม่ได้อนุญาตให้แก้ไฟล์ ย้อนกลับไม่ได้"; return; }
    await writeOver(b.h, new Blob([b.old]));
    S.backup = null;
    note.textContent = `ย้อนกลับ ${b.h.name} เป็นไฟล์ก่อนบันทึกทับแล้ว ${hhmm()}`;
  } catch (e) { note.textContent = lockMsg(b.h, e).replace("เขียนทับ", "ย้อนกลับ"); }
  finally { renderDownload(); btn.disabled = false; }
}

async function download() {
  const btn = $("#dl");
  btn.disabled = true;
  clearJob();
  try {
    const blob = await buildFile(S.p, S.res, (k, n) => { $("#dlText").textContent = `กำลังเขียนไฟล์ ${Math.round((100 * k) / n)}%`; });
    renderDownload();
    const a = el("a", { href: URL.createObjectURL(blob), download: outName(S.p.today) });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) { failJob("เขียนไฟล์ไม่สำเร็จ " + (e.message || e)); renderDownload(); }
  btn.disabled = false;
}

/* ── เริ่ม ─────────────────────────────────────────────── */
setupDrop("#dropTask", async (f) => {
  const sheets = await readSheets(f);
  if (!sheets.length) throw new Error(`${f.name} ไม่มีข้อมูล`);
  const t = sheets[0];
  S.task = null;
  if (findCol(t.header, COL.assign) >= 0 || findCol(t.header, COL.status) >= 0)
    throw new Error("ไฟล์ช่อง taskList มีคอลัมน์ Assign หรือ Status CPA อยู่แล้ว น่าจะใส่ไฟล์ draftContract สลับช่อง ช่องซ้ายต้องเป็นไฟล์ที่โหลดจาก SMT");
  const c = checkFile("task", t.header, t.rows, t.rowNos);
  if (c.missing.length || c.errors.length) throw new Rejected("task", f.name, t, c);
  S.task = t;
  return t.rows.length;
});
setupDrop("#dropDraft", async (f) => {
  const sheets = await readSheets(f);
  S.draftSheets = null;
  if (!sheets.length) throw new Error(`${f.name} ไม่มีข้อมูล`);
  const { draft, history } = pickSources(sheets);
  const c = checkFile("draft", draft.header, draft.rows, draft.rowNos);
  if (c.missing.length || c.errors.length) throw new Rejected("draft", f.name, draft, c);
  S.draftSheets = sheets.filter((s) => findCol(s.header, COL.key) >= 0);
  return draft.rows.length + (history ? history.rows.length : 0);
});
for (const id of Object.keys(CLEAR)) $(id + " .off").addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); removeFile(id); });
const addName = () => {
  const v = $("#newName").value.trim();
  if (!v) return;
  const pp = loadPeople();
  if (!pp.extra.includes(v)) pp.extra.push(v);
  savePeople({ extra: pp.extra });
  if (S.sel) S.sel.add(v);
  $("#newName").value = "";
  if (S.p) { renderPeople(); redistribute(); renderShare(); renderTable(); renderDownload(); }
};
$("#addName").addEventListener("click", addName);
// คนกดพับหรือกางตารางแบ่งงานเอง จำไว้ ไม่ให้วาดใหม่แล้วเด้งกลับ (พี่ปอนด์ 05/12/2026)
$("#tblBox > summary").addEventListener("click", () => { S.tblOpen = !$("#tblBox").open; });
$("#tblBox").addEventListener("toggle", () => { if ($("#tblBox").open && !$("#tbl").children.length && S.p) renderTable(); }); // กางแล้วค่อยสร้างแถว
$("#newName").addEventListener("keydown", (e) => { if (e.key === "Enter") addName(); });
$("#dl").addEventListener("click", download);
$("#save").addEventListener("click", saveOver);
$("#undoSave").addEventListener("click", undoSave);
$("#tpl").addEventListener("click", downloadTemplate);
$("#img").addEventListener("click", downloadImage);
document.documentElement.dataset.ready = "1";
