// หน้า CPA Draft Contract : อ่านไฟล์ แสดงผลการชน ให้เลือกคน แบ่งงาน แล้วเขียนไฟล์ผล
// สมองอยู่ที่ cpakit.js (เทส tests/cpakit.test.mjs) ไฟล์นี้มีแค่หน้าจอกับการอ่านเขียนไฟล์
import { plan, assign, override, pickSources, outName, findCol, COL, summary, checkFile, rulesSheet, CARRY, STATUS_CPA } from "./cpakit.js";
import { readXlsx, xlsxBytes, fixExcelDateSkew } from "../src/xlsxutil.js";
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
const STORE = "cpa.people.v1";

const S = { task: null, draftSheets: null, p: null, seed: (Date.now() % 1e9) | 0, overrides: {}, res: null, sel: null };
// S.sel = ชื่อที่ติ๊กในรอบนี้ ; null = ติ๊กทุกคน (ค่าเริ่มต้นทุกครั้งที่ใส่ไฟล์ พี่ปอนด์ 04/12/2026) ไม่จำข้ามวัน กันคนที่ลาเมื่อวานหลุดจากการแบ่งวันนี้

/* ── อ่านไฟล์ ─────────────────────────────────────────────── */
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const NUM = /^-?(0|[1-9]\d{0,14})(\.\d+)?$/;
/* ‼️ CSV ของ SMT เขียนวันที่เป็น 2026-03-01 ถ้าให้ SheetJS แปลงเอง ได้เที่ยงคืน UTC ซึ่งในไทยคือ 07:00
   ลงไฟล์แล้ว Excel โชว์เวลาติดมา และเครื่องที่อยู่โซนติดลบได้วันก่อนหน้า (ลองใน node 03/12/2026) จึงอ่านเป็นข้อความแล้วแปลงเอง */
function cellFromCsv(v) {
  if (typeof v !== "string") return v;
  const t = v.trim();
  if (t === "") return null;
  const m = ISO.exec(t);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  if (NUM.test(t)) return Number(t);
  return v;
}

// rowNos = เลขแถวใน Excel ของแต่ละแถว ไว้บอกจุดผิดให้ตรงกับที่คนเปิดไฟล์เห็น (แถวว่างทั้งแถวถูกตัดออก เลขจึงไม่ใช่ลำดับ + 2 เสมอ)
function sheetTable(ws, csv) {
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, blankrows: true, raw: true });
  const first = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s.r + 1 : 1;
  const hi = aoa.findIndex((r) => r && r.some((v) => v != null && String(v).trim() !== ""));
  if (hi < 0) return null;
  const header = aoa[hi].map((h) => (h == null ? "" : String(h).trim()));
  while (header.length && header[header.length - 1] === "") header.pop();
  const rows = [], rowNos = [];
  aoa.slice(hi + 1).forEach((r, i) => {
    const out = (r || []).slice(0, header.length).map((v) => (csv ? cellFromCsv(v) : v));
    while (out.length < header.length) out.push(null);
    if (!out.some((v) => v != null && String(v).trim() !== "")) return;
    rows.push(out);
    rowNos.push(first + hi + 1 + i);
  });
  return { header, rows, rowNos };
}

async function readSheets(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  assertSheetBytes(buf, file);
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (["csv", "txt", "tsv"].includes(ext)) {
    const wb = XLSX.read(smartDecode(buf).text, { type: "string", raw: true });
    const t = sheetTable(wb.Sheets[wb.SheetNames[0]], true);
    return t ? [{ name: wb.SheetNames[0], ...t }] : [];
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
  const rs = XLSX.utils.aoa_to_sheet(rulesSheet(r.kind, header));
  rs["!cols"] = [{ wch: 24 }, { wch: 14 }, { wch: 12 }, { wch: 70 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, rs, "กติกา");
  const u8 = await styleHeaders(new Uint8Array(xlsxBytes(wb, { bookType: "xlsx", type: "array", compression: true })));
  const url = URL.createObjectURL(new Blob([u8], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = el("a", { href: url, download: `${base}_errors.xlsx` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function setupDrop(id, onFile) {
  const box = $(id);
  const input = box.querySelector("input");
  const take = async (file) => {
    if (!file) return;
    box.classList.remove("done", "bad");
    S.overrides = {}; // เปลี่ยนไฟล์แล้วชื่อที่แก้รายแถวรอบก่อนไม่เกี่ยวกับไฟล์ใหม่ (เห็นจากภาพรอบสอง 03/12/2026 แถวขึ้น แก้ชื่อเอง ค้าง)
    box.querySelector("[data-file]").textContent = "กำลังอ่าน " + file.name;
    try {
      await onFile(file);
      box.classList.add("done");
      box.querySelector("[data-file]").textContent = file.name;
      box.title = file.name;
      if (S.errFrom === id) { showErr(""); S.errFrom = null; } // ล้างข้อความเฉพาะของช่องนี้ ใส่อีกช่องถูกต้องไม่ลบคำเตือนของช่องที่ยังผิด
    } catch (e) {
      S.errFrom = id;
      box.classList.add("bad");
      box.querySelector("[data-file]").textContent = e instanceof Rejected ? "" : file.name;
      box.title = file.name;
      if (e instanceof Rejected) showReject(e); else showErr(e.message || String(e));
    }
    refresh();
  };
  input.addEventListener("change", () => take(input.files[0]));
  box.addEventListener("dragover", (e) => { e.preventDefault(); box.classList.add("over"); });
  box.addEventListener("dragleave", () => box.classList.remove("over"));
  box.addEventListener("drop", (e) => { e.preventDefault(); box.classList.remove("over"); take(e.dataTransfer.files[0]); });
}

function loadPeople() {
  try { const v = JSON.parse(localStorage.getItem(STORE) || "{}"); return { extra: v.extra || [] }; }
  catch { return { extra: [] }; }
}
function savePeople(pp) { try { localStorage.setItem(STORE, JSON.stringify(pp)); } catch { /* โหมดส่วนตัวบางเบราว์เซอร์เขียนไม่ได้ ไม่เป็นไร */ } }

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

function people() {
  const pp = loadPeople();
  const names = (S.p ? S.p.names.map((n) => n.name) : []).concat(pp.extra.filter((n) => !S.p || !S.p.names.some((x) => x.name === n)));
  return { pp, names };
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

function renderSummary() {
  const st = S.p.stats;
  const chip = (cls, n, l) => el("div", { class: "chip " + cls }, el("div", { class: "n" }, fmt(n)), el("div", { class: "l" }, l));
  // ป้ายสั้นตามที่พี่ปอนด์เลือกคำ 03/12/2026: งานเก่า , งานใหม่ , งานที่ยังไม่ทำ , History ทั้งหมดพร้อมจำนวนที่ย้ายเพิ่มวันนี้
  const rows = S.res ? S.res.rows : S.p.draftRows;
  const pending = rows.filter((r) => r[S.p.ix.remark] == null || String(r[S.p.ix.remark]).trim() === "").length;
  // การ์ด 2 แถว (พี่ปอนด์ 03/12/2026): แถวบนงานวันนี้ แถวล่างประวัติ
  const group = (label, ...cs) => el("div", { class: cs.length === 1 ? "group solo" : "group" }, el("div", { class: "gl" }, label), el("div", { class: "chips" }, ...cs));
  $("#chips").replaceChildren(
    group("งาน",
      chip("", st.task, "แถวใน taskList"),
      chip("new", st.new, "งานใหม่"),
      chip("", st.found + st.noassign, "งานเก่า"),
      chip("ok", rows.length - pending, "ทำแล้ว"), // Remark CPA มีค่า (พี่ปอนด์ขอ 04/12/2026 เรียง แถวใน taskList งานใหม่ งานเก่า ทำแล้ว ยังไม่ทำ)
      chip("warn", pending, "งานที่ยังไม่ทำ")),
    group("ประวัติ",
      chip("", S.p.historyRows.length, "แถวใน History")),
  );
  // กล่องรายละเอียดเอาออก (พี่ปอนด์ 04/12/2026) เหลือแค่คำเตือนสีแดงเมื่อไฟล์มีปัญหาที่ต้องระวัง
  const n = [];
  if (st.blankTaskKeys) n.push(el("p", { class: "note warn" }, `taskList มี ${fmt(st.blankTaskKeys)} แถวที่ Contract Code ว่าง นับเป็นงานใหม่`));
  if (findCol(S.src.draft.header, COL.assign) < 0) n.push(el("p", { class: "note warn" }, "ไฟล์ draftContract ไม่มีคอลัมน์ Assign ทุกงานจะนับว่ายังไม่มีคนรับ ตรวจว่าใส่ไฟล์ถูกช่อง"));
  $("#notes").replaceChildren(...n);
}

function renderPeople() {
  const { names } = people();
  const fromFile = new Set(S.p.names.map((x) => x.name));
  const sel = S.sel || new Set(names);
  $("#people").replaceChildren(...names.map((name) => el("label", { class: "person" },
    el("input", { type: "checkbox", value: name, checked: sel.has(name), onchange: onPick }),
    name, el("span", { class: "c", "data-n": name }), fromFile.has(name) ? null : [
      el("button", { type: "button", class: "x", "aria-label": `เอาชื่อ ${name} ออก`, title: "เอาชื่อออก", onclick: (e) => { e.preventDefault(); removeName(name); } }, "×")])));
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
  if (!rowsNew.length) { box.replaceChildren(el("span", {}, "วันนี้ไม่มีงานใหม่")); return; }
  if (!chosen().length) { box.replaceChildren(el("span", {}, `มีงานใหม่ ${fmt(rowsNew.length)} งาน ติ๊กชื่อคนอย่างน้อย 1 คน`)); return; }
  const cnt = {};
  for (const i of rowsNew) { const a = S.res.rows[i][S.p.ix.assign]; if (a != null && String(a).trim()) cnt[a] = (cnt[a] || 0) + 1; }
  const per = Object.entries(cnt).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "th"));
  box.replaceChildren(el("em", {}, `งานใหม่ ${fmt(rowsNew.length)} งาน แบ่งเป็น`), ...per.map(([n, c]) => el("span", {}, el("b", {}, n), ` ${fmt(c)} งาน`)));
}

function renderTable() {
  const p = S.p;
  const keyCol = findCol(p.draftHeader, COL.key);
  const locCol = findCol(p.draftHeader, "Location Id");
  const show = p.draftRows.map((_, i) => i).filter((i) => p.status[i] === "new" || (i in S.overrides));
  const tbl = $("#tbl");
  if (!show.length) { tbl.replaceChildren(); return; }
  const { names } = people();
  const opts = (cur) => {
    const list = [...new Set([...chosen(), ...names, ...(cur ? [cur] : [])])];
    return [el("option", { value: "" }, "(ว่าง)"), ...list.map((n) => el("option", { value: n, selected: n === cur }, n))];
  };
  const head = el("tr", {}, el("th", {}, "แถว"), el("th", {}, COL.key), locCol >= 0 ? el("th", { class: "loc" }, "Location Id") : null, el("th", {}, "Assign"));
  const body = show.map((i) => {
    const row = S.res.rows[i];
    const sel = el("select", { "aria-label": `Assign แถว ${i + 2}`, onchange: (e) => { S.overrides[i] = e.target.value; tickIfPicked(e.target.value); redistribute(true); renderShare(); renderDownload(); } }, opts(row[S.p.ix.assign]));
    return el("tr", {}, el("td", {}, String(i + 2)), el("td", { class: "code" }, row[keyCol] ?? ""), locCol >= 0 ? el("td", { class: "loc" }, row[locCol] ?? "") : null, el("td", {}, sel));
  });
  tbl.replaceChildren(el("thead", {}, head), el("tbody", {}, body));
}

function renderDownload() {
  const name = outName(S.p.today);
  $("#dlText").replaceChildren("ดาวน์โหลด ", el("span", { class: "nw" }, name)); // ชื่อไฟล์ไม่ขาดกลางวันที่บนมือถือ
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
   bold = { ลำดับชีตเริ่ม 1: [เลขแถว Excel] } แถวเหล่านี้ตัวหนาไม่มีพื้น (แถวชื่อคนกับแถวรวมของชีต Summary) */
export async function styleHeaders(u8, bold = {}) {
  const zip = await JSZip.loadAsync(u8);
  const sp = "xl/styles.xml";
  let st = await zip.file(sp).async("string");
  let fontId = 0, fillId = 0, xfHead = 0;
  st = st.replace(/<fonts count="(\d+)"([^>]*)>([\s\S]*?)<\/fonts>/, (m, c, a, inner) => { fontId = +c; return `<fonts count="${+c + 2}"${a}>${inner}<font><b/><sz val="12"/><color rgb="FF0F4A94"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="12"/><color rgb="FF1B2333"/><name val="Calibri"/><family val="2"/></font></fonts>`; });
  st = st.replace(/<fills count="(\d+)"([^>]*)>([\s\S]*?)<\/fills>/, (m, c, a, inner) => { fillId = +c; return `<fills count="${+c + 1}"${a}>${inner}<fill><patternFill patternType="solid"><fgColor rgb="FFDCE9F8"/><bgColor indexed="64"/></patternFill></fill></fills>`; });
  st = st.replace(/<cellXfs count="(\d+)"([^>]*)>([\s\S]*?)<\/cellXfs>/, (m, c, a, inner) => { xfHead = +c; return `<cellXfs count="${+c + 2}"${a}>${inner}<xf numFmtId="0" fontId="${fontId}" fillId="${fillId}" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="${fontId + 1}" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>`; });
  if (!fontId || !fillId || !xfHead) return u8; // โครง styles.xml ไม่ตรงที่คาด ไม่แต่งดีกว่าไฟล์เสีย
  const xfBold = xfHead + 1;
  zip.file(sp, st);
  const setRow = (x, r, xf) => x.replace(new RegExp(`<row r="${r}"([^>]*)>([\\s\\S]*?)</row>`), (m, a, inner) =>
    `<row r="${r}"${a}>${inner.replace(new RegExp(`<c r="([A-Z]+${r})"(?: s="\\d+")?`, "g"), `<c r="$1" s="${xf}"`)}</row>`);
  for (const f of Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n))) {
    let x = await zip.file(f).async("string");
    x = setRow(x, 1, xfHead);
    for (const r of bold[+f.match(/sheet(\d+)\.xml$/)[1]] || []) x = setRow(x, r, xfBold);
    zip.file(f, x);
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

/* dropdown Status CPA กับช่องวันที่ Submit Date CPA (พี่ปอนด์ 04/12/2026) SheetJS รุ่นฟรีเขียน data validation ไม่ได้ จึงแทรก XML เอง
   dv = { ลำดับชีตเริ่ม 1: [{ col: เลขคอลัมน์เริ่ม 0, type: "list" | "date" }] } ครอบถึงแถว 5000 ให้แถวที่ทีมเพิ่มเองก็มี dropdown */
const colLetter = (c) => { let s = ""; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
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
  const head = [COL.key, ...CARRY];
  const wb = XLSX.utils.book_new();
  const d = XLSX.utils.aoa_to_sheet([head]);
  d["!cols"] = head.map((h) => ({ wch: Math.max(14, h.length + 4) }));
  XLSX.utils.book_append_sheet(wb, d, "Draft");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[...head, COL.moved, COL.round]]), "History");
  const rs = XLSX.utils.aoa_to_sheet(rulesSheet("draft", head));
  rs["!cols"] = [{ wch: 24 }, { wch: 14 }, { wch: 12 }, { wch: 70 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, rs, "กติกา");
  let u8 = await styleHeaders(new Uint8Array(xlsxBytes(wb, { bookType: "xlsx", type: "array", compression: true })));
  u8 = await addValidation(u8, { 1: dvFor(head) });
  saveBytes(u8, "draftContract Template.xlsx");
}
function saveBytes(u8, name) {
  const url = URL.createObjectURL(new Blob([u8], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = el("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function buildFile(p, res) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetOf(p.draftHeader, res.rows), "Draft");
  const bold = {};
  let sm = null;
  try { sm = summary(p, res.rows); } catch { sm = null; } // ไม่มีคอลัมน์ Submit Date to Draft ข้ามชีตนี้ (หน้าจอบอกไว้แล้ว)
  if (sm) {
    const ws = XLSX.utils.aoa_to_sheet([sm.header, ...sm.rows], { cellDates: true, dateNF: "dd/mm/yyyy" });
    ws["!cols"] = [{ wch: 34 }, { wch: 26 }];
    XLSX.utils.book_append_sheet(wb, ws, "Summary");
    bold[2] = sm.boldRows.map((i) => i + 2);
  }
  XLSX.utils.book_append_sheet(wb, sheetOf(p.historyHeader, p.historyRows), "History");
  const u8 = new Uint8Array(xlsxBytes(wb, { bookType: "xlsx", type: "array", compression: true }));
  return addValidation(await styleHeaders(u8, bold), { 1: dvFor(p.draftHeader) });
}

async function download() {
  const btn = $("#dl");
  btn.disabled = true;
  try {
    const bytes = await buildFile(S.p, S.res);
    const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = el("a", { href: URL.createObjectURL(blob), download: outName(S.p.today) });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (e) { showErr("เขียนไฟล์ไม่สำเร็จ " + (e.message || e)); }
  btn.disabled = false;
}

/* ── เริ่ม ─────────────────────────────────────────────── */
setupDrop("#dropTask", async (f) => {
  const sheets = await readSheets(f);
  if (!sheets.length) throw new Error(`${f.name} ไม่มีข้อมูล`);
  const t = sheets[0];
  S.task = null;
  if (findCol(t.header, COL.assign) >= 0 || findCol(t.header, COL.remark) >= 0)
    throw new Error("ไฟล์ช่อง taskList มีคอลัมน์ Assign หรือ Remark CPA อยู่แล้ว น่าจะใส่ไฟล์ draftContract สลับช่อง ช่องซ้ายต้องเป็นไฟล์ที่โหลดจาก SMT");
  const c = checkFile("task", t.header, t.rows, t.rowNos);
  if (c.missing.length || c.errors.length) throw new Rejected("task", f.name, t, c);
  S.task = t;
});
setupDrop("#dropDraft", async (f) => {
  const sheets = await readSheets(f);
  S.draftSheets = null;
  if (!sheets.length) throw new Error(`${f.name} ไม่มีข้อมูล`);
  const { draft } = pickSources(sheets);
  const c = checkFile("draft", draft.header, draft.rows, draft.rowNos);
  if (c.missing.length || c.errors.length) throw new Rejected("draft", f.name, draft, c);
  S.draftSheets = sheets.filter((s) => findCol(s.header, COL.key) >= 0);
});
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
$("#newName").addEventListener("keydown", (e) => { if (e.key === "Enter") addName(); });
$("#dl").addEventListener("click", download);
$("#tpl").addEventListener("click", downloadTemplate);
document.documentElement.dataset.ready = "1";
