// หน้า CPA Completed Contract : อ่าน 3 ไฟล์ แสดงผลการชน แบ่งงาน แล้วเขียนไฟล์ผล 6 ชีต
// สมองอยู่ที่ reviewkit.js (เทส tests/reviewkit.test.mjs) ; หน้าตาและลำดับการใช้งานตามหน้า ../draftcontract-cpa/
// ‼️ ส่วนอ่านไฟล์ ลากวาง บันทึกทับ คัดจาก cpa.js โดยตั้งใจ ไม่แยกเป็นโมดูลร่วม เพราะหน้านั้นทีมใช้อยู่ทุกวัน ห้ามกระทบ (ใบสั่งงาน 29/12/2026)
import * as K from "./reviewkit.js";
import { readXlsx, fixExcelDateSkew } from "../src/xlsxutil.js";
import { readWorkbook, parseCsv, csvSep } from "../src/xlsxread.js";
import { buildFile, buildTemplate, buildErrors, buildNew } from "./reviewbook.js";
import { smartDecode } from "../src/thai.js";
import { assertSheetBytes } from "../src/filetype.js";

const { COL, findCol } = K;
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
const pad2 = (n) => String(n).padStart(2, "0");
const dmy = (d) => `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
const blank = (v) => v == null || String(v).trim() === "";
const STORE = "cpa.review.people.v1";
const FILES = { review: "taskList.csv (Waiting Review Completed)", completed: "taskList.csv (Completed)", prev: "ไฟล์รอบก่อน" };

const S = { task: null, completed: null, doneBad: false, src: null, p: null, seed: (Date.now() % 1e9) | 0, overrides: {}, picks: {}, base: null, res: null, sel: null, handles: {}, open: {}, tblQ: {} };

/* ── อ่านไฟล์ ─────────────────────────────────────────────── */
const NUM = /^-?(0|[1-9]\d{0,14})(\.\d+)?$/;
/* วันเดียวกันใช้ Date ตัวเดียวกัน ล้านแถวมีวันจริงไม่กี่ร้อยวัน ‼️ ห้ามเรียก set ใด ๆ บนค่าที่ได้ */
const DAYS = new Map();
const dayOf = (t) => { let d = DAYS.get(t); if (!d && (d = K.isoDate(t)) && DAYS.size < 65536) DAYS.set(t, d); return d; };
function cellFromCsv(v) {
  if (typeof v !== "string") return v;
  const t = v.trim();
  if (t === "") return null;
  return dayOf(t) || (NUM.test(t) ? Number(t) : v); // ปี พ.ศ. แปลงเป็น ค.ศ. ใน isoDate
}
/* list = [{ r: เลขแถว Excel, v: [ค่า] }] หัวคือแถวแรกที่มีค่า (ไฟล์ของทีมแถว 1 ว่าง) ; คอลัมน์ ERROR จากไฟล์ Error ของหน้านี้ตัดทิ้ง */
function tableFrom(list, csv) {
  const hi = list.findIndex((x) => x.v.some((v) => !blank(v)));
  if (hi < 0) return null;
  const header0 = list[hi].v.map((h) => (h == null ? "" : String(h).trim()));
  while (header0.length && header0[header0.length - 1] === "") header0.pop();
  const keep = header0.map((h, i) => (h.toUpperCase() === "ERROR" ? -1 : i)).filter((i) => i >= 0);
  const rows = [], rowNos = [];
  for (let k = hi + 1; k < list.length; k++) {
    const out = keep.map((j) => { const v = list[k].v[j]; return v == null ? null : csv ? cellFromCsv(v) : v; });
    if (!out.some((v) => !blank(v))) continue;
    rows.push(out); rowNos.push(list[k].r);
  }
  return { header: keep.map((i) => header0[i]), rows, rowNos };
}
const XLS_ERR = { 0: "#NULL!", 7: "#DIV/0!", 15: "#VALUE!", 23: "#REF!", 29: "#NAME?", 36: "#NUM!", 42: "#N/A" };
async function readSheets(file) {
  let buf = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(buf.subarray(0, 18)) === "[InternetShortcut]")
    throw new Error(`${file.name} เป็นแค่ลิงก์ไปไฟล์บนเว็บ ไม่ใช่ไฟล์ Excel บน SharePoint ให้กด Add shortcut ที่โฟลเดอร์ แล้วแนบไฟล์จากโฟลเดอร์นั้นใน OneDrive`);
  assertSheetBytes(buf, file);
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  let book;
  const csv = ["csv", "txt", "tsv"].includes(ext);
  if (csv) {
    const text = smartDecode(buf).text;
    buf = null; // ไฟล์หลายร้อย MB ไม่ต้องถือไว้คู่กับข้อความ
    book = [{ name: "Sheet1", rows: await parseCsv(text, csvSep(text, ext)) }];
  } else if (buf[0] === 0x50 && buf[1] === 0x4b) book = await readWorkbook(new Blob([buf]), { errorText: true }); // #N/A คงเป็นข้อความ ไม่หายเงียบ
  else { // .xls รุ่นเก่า
    const wb = fixExcelDateSkew(await readXlsx(buf, { type: "array", cellDates: true }));
    const info = (wb.Workbook && wb.Workbook.Sheets) || [];
    book = wb.SheetNames.map((name) => {
      const ws = wb.Sheets[name];
      for (const k of Object.keys(ws)) if (ws[k] && ws[k].t === "e") Object.assign(ws[k], { t: "s", v: ws[k].w || XLS_ERR[ws[k].v] || "#ERROR" }); // sheet_to_json ทิ้งช่อง error เป็นว่าง ต้องเห็น #N/A
      const first = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s.r + 1 : 1;
      return { name, hidden: !!(info.find((s) => s.name === name) || {}).Hidden, rows: XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, blankrows: true, raw: true }).map((v, i) => ({ r: first + i, v: v || [] })) };
    });
  }
  const out = [];
  for (const sh of book) {
    const t = sh.hidden ? null : tableFrom(sh.rows, csv);
    if (t && t.header.length) out.push({ name: sh.name, csv, ...t });
  }
  if (!out.length) throw new Error(`${file.name} ไม่มีข้อมูล`);
  return out;
}

/* ── ไฟล์ผิด ─────────────────────────────────────────────── */
function showErr(msg) { const e = $("#err"); e.textContent = msg || ""; e.hidden = !msg; }
/** ปุ่มอยู่ล่างสุดแต่ข้อความอยู่บนสุด กดแล้วล้มต้องพาไปเห็นข้อความ (02/01/2027) */
function failJob(msg) {
  showErr(msg);
  S.errFrom = "job";
  const r = $("#err").getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight) $("#err").scrollIntoView({ block: "center" });
}
const clearJob = () => { if (S.errFrom === "job") { showErr(""); S.errFrom = null; } };
class Rejected extends Error {
  constructor(file, sheets, swap = null) { super("rejected"); Object.assign(this, { file, sheets, swap }); }
}
/** ตรวจทุกชีตที่อ่าน list = [[ชนิด, ชีต]] ผิดข้อไหนก็ตามโยน Rejected ที่มีครบทุกข้อของไฟล์ */
function checkAll(file, list, swap = null) {
  const sheets = list.filter(([, t]) => t).map(([kind, t]) => ({ ...t, check: K.checkFile(kind, t.header, t.rows, t.rowNos) }));
  if (swap || sheets.some(({ check: c }) => c.missing.length || c.issues.length)) throw new Rejected(file, sheets, swap);
}
const LINE_MAX = 50;
function showReject(r) {
  const n = r.sheets.reduce((a, { check: c }) => a + c.missing.length + c.issues.reduce((b, x) => b + x.rows.length, 0), r.swap ? 1 : 0);
  const at = (t) => (t.csv ? "" : `ชีต ${t.name} `);
  const lines = [...(r.swap ? [r.swap] : []), ...r.sheets.flatMap((t) => [...t.check.missing.map((c) => `${at(t)}ไม่พบคอลัมน์ "${c}"`), ...t.check.issues.map((x) => at(t) + K.issueText(x))])];
  $("#err").replaceChildren(...[
    el("b", {}, `${r.file} ถูกตีกลับ ${fmt(n)} จุด`),
    el("ul", {}, ...lines.slice(0, LINE_MAX).map((t) => el("li", {}, t))),
    lines.length > LINE_MAX ? el("div", {}, `และอีก ${fmt(lines.length - LINE_MAX)} รายการในไฟล์ Error`) : null,
    r.sheets.some((t) => t.check.byRow.size) ? el("button", { type: "button", id: "errDl", onclick: () => downloadErrors(r) }, "ดาวน์โหลดไฟล์ Error") : null].filter(Boolean));
  $("#err").hidden = false;
}
const downloadErrors = async (r) => save(await buildErrors(r.sheets), `${r.file.replace(/\.[^.]+$/, "")}_errors.xlsx`);

/* ── ช่องใส่ไฟล์ ─────────────────────────────────────────── */
const LOCKED = `ใส่ไฟล์ ${FILES.review} ก่อน แล้วค่อยใส่ ${FILES.completed}`;
/* ช่อง Completed ไม่บังคับ ล็อกจนกว่าไฟล์ Review จะอ่านผ่าน (พี่ปอนด์ 29/12/2026) ; ไฟล์ที่แนบไว้แล้วคงอยู่ตอนเปลี่ยนไฟล์ Review */
function lockDone() {
  const box = $("#dropDone"), off = !S.task;
  box.classList.toggle("locked", off);
  box.setAttribute("aria-disabled", String(off && !box.matches(".done, .bad"))); // มีไฟล์ค้างอยู่ปุ่มเอาออกยังต้องกดได้
  box.querySelector("input").disabled = off;
}
/* ปุ่มเอาออกมีทุกช่อง (พี่ปอนด์ 30/12/2026) ; เอา Review ออก ช่อง Completed ล็อกอีกครั้งแต่ไฟล์ที่แนบไว้คงอยู่ */
const CLEAR = { "#dropReview": () => { S.task = null; }, "#dropDone": () => { S.completed = null; S.doneBad = false; }, "#dropPrev": () => { S.src = null; } };
function removeFile(id) {
  const box = $(id);
  CLEAR[id](); delete S.handles[id]; S.overrides = {}; S.picks = {}; S.open = {}; S.tblQ = {};
  box.classList.remove("done", "bad"); box.title = "";
  box.querySelector("[data-file]").textContent = "";
  box.querySelector("input").value = "";
  if (S.errFrom === id) { showErr(""); S.errFrom = null; }
  clearJob();
  refresh();
}
const canSave = typeof window.showOpenFilePicker === "function"; // Chrome Edge บนคอม บันทึกทับไฟล์ที่แนบได้
function setupDrop(id, onFile) {
  const box = $(id), input = box.querySelector("input"), label = box.querySelector("[data-file]");
  const locked = () => box.classList.contains("locked");
  const take = async (file, handle = null) => {
    if (!file) return;
    if (locked()) { showErr(LOCKED); return; }
    S.handles[id] = handle;
    clearJob();
    box.classList.remove("done", "bad");
    S.overrides = {}; S.picks = {}; S.open = {}; S.tblQ = {}; // เปลี่ยนไฟล์แล้วชื่อที่แก้รายแถวไม่เกี่ยวกับไฟล์ใหม่
    label.textContent = "กำลังอ่าน " + file.name;
    box.title = file.name;
    try {
      const n = await onFile(file);
      box.classList.add("done");
      label.textContent = `แนบแล้ว ${fmt(n)} แถว, ${size(file.size)}`;
      if (S.errFrom === id) { showErr(""); S.errFrom = null; }
    } catch (e) {
      S.errFrom = id;
      box.classList.add("bad");
      label.textContent = file.name; // กากบาทอยู่ต่อท้ายชื่อไฟล์
      if (e instanceof Rejected) showReject(e); else showErr(e.message || String(e));
    }
    refresh();
  };
  // ล้างค่าหลังหยิบไฟล์ ไม่งั้นแก้ไฟล์เดิมใน Excel แล้วเลือกไฟล์ชื่อเดิมซ้ำ เบราว์เซอร์ไม่แจ้งว่าเปลี่ยน กล่องปฏิเสธค้าง (เทสจับได้ 29/12/2026)
  input.addEventListener("change", () => { const f = input.files[0]; input.value = ""; take(f); });
  box.addEventListener("dragover", (e) => { e.preventDefault(); if (!locked()) box.classList.add("over"); });
  box.addEventListener("dragleave", () => box.classList.remove("over"));
  box.addEventListener("drop", (e) => {
    e.preventDefault(); box.classList.remove("over");
    const file = e.dataTransfer.files[0];
    // ‼️ ต้องขอที่จับไฟล์ทันทีในเหตุการณ์ drop หลัง await รายการลากถูกล้างแล้ว
    const hp = canSave && e.dataTransfer.items?.[0]?.getAsFileSystemHandle ? e.dataTransfer.items[0].getAsFileSystemHandle() : null;
    (hp ? hp.catch(() => null) : Promise.resolve(null)).then((h) => take(file, h && h.kind === "file" ? h : null));
  });
  if (!canSave) box.addEventListener("click", () => { if (locked()) showErr(LOCKED); });
  let viaInput = false; // ตัวเลือกไฟล์แบบใหม่ใช้ไม่ได้ ถอยไปช่องเดิม ห้ามวนกลับ
  if (canSave) box.addEventListener("click", async (e) => {
    if (viaInput) { viaInput = false; return; }
    e.preventDefault();
    if (locked()) { showErr(LOCKED); return; }
    let h;
    try { [h] = await window.showOpenFilePicker({ types: [{ description: "Excel / CSV", accept: {
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"], "application/vnd.ms-excel": [".xls"], "text/csv": [".csv"] } }] }); }
    catch (err) { if (err && err.name === "AbortError") return; viaInput = true; input.click(); return; }
    take(await h.getFile(), h);
  });
}

/* ── คำนวณ ─────────────────────────────────────────────── */
function loadExtra() { try { return JSON.parse(localStorage.getItem(STORE) || "{}").extra || []; } catch { return []; } }
function saveExtra(extra) { try { localStorage.setItem(STORE, JSON.stringify({ extra })); } catch { /* โหมดส่วนตัวเขียนไม่ได้ ไม่เป็นไร */ } }
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };

function compute() {
  S.p = null; S.res = null;
  if (!S.task || !S.src || S.doneBad) return; // ไฟล์ Completed ไม่บังคับ แต่แนบแล้วอ่านไม่ผ่านต้องแก้หรือเอาออกก่อน ไม่งั้นคนใช้เข้าใจว่าเทียบแล้ว
  S.p = K.plan({ task: S.task, completed: S.completed, ...S.src, today: today() });
}
// ชื่อจากไฟล์ขึ้นเฉพาะคนที่มีงานในชีต ReviewCompleted , ชื่อที่พิมพ์เพิ่มขึ้นเสมอ (แบบหน้า Draft)
function fileNames() {
  if (!S.p.live) {
    const live = new Set(S.p.draftRows.map((r) => r[S.p.ix.assign]).filter((a) => !blank(a)).map((a) => String(a).trim()));
    S.p.live = S.p.names.map((n) => n.name).filter((n) => live.has(n));
    for (const n of live) if (!S.p.live.includes(n)) S.p.live.push(n);
  }
  return S.p.live;
}
const people = () => { const f = fileNames(); return f.concat(loadExtra().filter((n) => !f.includes(n))); };
const chosen = () => [...document.querySelectorAll("#people input:checked")].map((i) => i.value);

// keep = ใช้ผลแบ่งชุดเดิม (ตอนเลือกชื่อในตารางเอง) แถวอื่นไม่ถูกสุ่มใหม่
function redistribute(keep = false) {
  if (!keep || !S.base) S.base = K.assign(S.p, chosen(), S.seed);
  S.res = { ...(Object.keys(S.overrides).length ? K.override(S.p, S.base, S.overrides) : S.base), ...K.shareLoose(S.p, S.base, keep ? S.shared : (S.shared = chosen()), S.seed, S.picks) };
  renderSummary();
  renderCounts();
}
function redraw() { redistribute(); renderShare(); renderTables(); renderDownload(); }
function refresh() {
  lockDone();
  try { compute(); } catch (e) { S.p = null; showErr(e.message); }
  if (S.doneBad && S.task && S.src && $("#err").hidden) { showErr(`ไฟล์ ${FILES.completed} อ่านไม่ผ่าน ใส่ใหม่หรือกดเอาออก`); S.errFrom = "#dropDone"; }
  const ok = !!S.p;
  for (const id of ["#s2", "#s3", "#s4"]) $(id).hidden = !ok;
  if (!ok) return;
  S.sel = null;
  renderPeople();
  redraw();
}

/* ── หน้าจอ ─────────────────────────────────────────────── */
const CARDS = [["total", "แถวใน taskList (Waiting Review Completed)", ""], ["new", "งานใหม่", "new"], ["old", "งานเก่า", ""], ["done", "ทำแล้ว", "ok"], ["pending", "งานที่ยังไม่ทำ", "warn"]]; // ชุดเดียวกับหน้า Draft (พี่ปอนด์ 30/12/2026)
const splitLabel = (l) => l.split(/ (?=\()/); // วงเล็บขึ้นบรรทัดใหม่ทั้งก้อน
const cardLabel = (l) => (l.includes(" (") ? el("span", {}, ...splitLabel(l).flatMap((s, i) => [i ? " " : null, el("span", { class: "part" }, s)]).filter(Boolean)) : l);
const DONE_CARDS = [["total", "แถวใน taskList (Completed)", ""], ...CARDS.slice(1)];
const report = () => K.report(S.p, S.res ? S.res.rows : S.p.draftRows, people(), S.res ? S.res.completedRows : S.p.completedRows);

function renderSummary() {
  const rep = report();
  const chip = (cls, n, l) => el("div", { class: "chip " + cls }, el("div", { class: "n" }, fmt(n)), el("div", { class: "l" }, l));
  $("#chips").replaceChildren(...[
    ...[["งาน", CARDS, rep.open], ["งาน #Completed with Remark", DONE_CARDS, rep.closed]].filter((x) => x[2]).map(([h, list, n]) => el("div", { class: "group" }, el("div", { class: "gl" }, h), el("div", { class: "chips" }, ...list.map(([k, l, cls]) => chip(cls, n[k], cardLabel(l)))))),
    el("div", { class: "group solo" }, el("div", { class: "gl" }, "ประวัติ"), el("div", { class: "chips" },
      chip("", rep.file.history, "แถวใน History"))),
    ...TABLES.map((T) => perTable(T, rep))].filter(Boolean));
  $("#unused").hidden = !S.p.unused.length;
  $("#unused").textContent = S.p.unused.length ? `คอลัมน์ที่ไม่ได้ใช้: ${S.p.unused.join(", ")}` : "";
}

// ตารางเดียวกับหน้า Draft (พี่ปอนด์ 30/12/2026) วันเก่าก่อน เกินที่โชว์กดปุ่ม +N วัน จำคนที่กางไว้ใน S.dayAll
// ตารางเดียวกับหน้า Draft (พี่ปอนด์ 30/12/2026) วันเก่าก่อน เกินที่โชว์กดปุ่ม +N จำคนที่กางไว้ใน S.dayAll ; Completed งานย้อนหลังหลายวันจึงรวมเป็นรายเดือน
const PER = [["new", "งานใหม่", "new"], ["open", "งานทั้งหมด", ""], ["pending", "ยังไม่ทำ", "warn"]], NO_DAY = "ไม่มีวันที่เข้า ReviewCompleted";
const TABLES = [
  { id: "perBox", title: "งานรายคน", list: (rep) => rep.people, head: "วันที่เข้า ReviewCompleted", unit: "วัน", text: (x) => (x.day ? dmy(x.day) : NO_DAY) },
  { id: "perDone", title: "งานรายคน #Completed with Remark", list: (rep) => rep.closedPeople, head: "เดือนที่เข้า ReviewCompleted", unit: "เดือน", text: (x) => (x.day ? dmy(x.day).slice(3) : NO_DAY) },
];
const dayMax = () => (innerWidth >= 1100 ? 6 : 3);
function dayCell(T, o) {
  const all = (S.dayAll ||= new Set()), key = `${T.id} ${o.name}`, max = dayMax(), open = all.has(key);
  const more = o.days.length > max ? el("button", { type: "button", class: "dmore", "aria-expanded": String(open), onclick: () => { if (open) all.delete(key); else all.add(key); renderSummary(); } }, open ? "ย่อ" : `+${fmt(o.days.length - max)} ${T.unit}`) : null;
  const chips = (open ? o.days : o.days.slice(0, max)).map((x) => el("span", { class: "dchip" }, T.text(x), " ", el("b", {}, `${fmt(x.n)} งาน`)));
  return el("td", { class: "days" }, ...[...chips, more].filter(Boolean).flatMap((n, i) => (i ? [" ", n] : [n])));
}
function perTable(T, rep) {
  const list = T.list(rep);
  if (!list.length) return null;
  return el("div", { class: "group" }, el("details", { class: "per", id: T.id, open: !!S.open[T.id], ontoggle: (e) => { S.open[T.id] = e.currentTarget.open; } },
    el("summary", {}, el("span", { class: "gl" }, T.title), el("span", { class: "cnt" }, ` ${fmt(list.filter((o) => o.name !== K.NO_NAME).length)} คน`)),
    el("div", { class: "wrap" }, el("table", { class: "tbl per" },
      el("thead", {}, el("tr", {}, el("th", {}, "ชื่อ"), ...PER.map(([, h]) => el("th", { class: "num" }, h)), el("th", { class: "days" }, T.head))),
      el("tbody", {}, ...list.map((o) => el("tr", {}, el("td", {}, o.name), ...PER.map(([k, , cls]) => el("td", { class: "num" + (o[k] && cls ? " " + cls : "") }, fmt(o[k]))), dayCell(T, o))))))));
}

function renderPeople() {
  const names = people(), fromFile = new Set(fileNames()), sel = S.sel || new Set(names);
  $("#people").replaceChildren(...names.map((name) => el("label", { class: "person" },
    el("input", { type: "checkbox", value: name, checked: sel.has(name), onchange: () => { S.sel = new Set(chosen()); redraw(); } }),
    name, el("span", { class: "c", "data-n": name }),
    ...(fromFile.has(name) ? [] : [el("button", { type: "button", class: "x", "aria-label": `เอาชื่อ ${name} ออก`, title: "เอาชื่อที่เพิ่มเองออก", onclick: (e) => { e.preventDefault(); removeName(name); } }, "×")]))));
  if (!names.length) $("#people").replaceChildren(el("p", { class: "note" }, "ไฟล์รอบก่อนยังไม่มีชื่อในคอลัมน์ Assign เพิ่มชื่อคนข้างล่างได้"));
}
// ข้างชื่อ = งานทั้งหมดของคนนั้นในชีต ReviewCompleted รวมงานที่เพิ่งแบ่ง
function renderCounts() {
  const cnt = new Map();
  for (const r of S.res.rows) { const a = r[S.p.ix.assign]; if (!blank(a)) cnt.set(String(a).trim(), (cnt.get(String(a).trim()) || 0) + 1); }
  for (const sp of document.querySelectorAll("#people .c[data-n]")) sp.textContent = `${fmt(cnt.get(sp.dataset.n) || 0)} งาน`;
}
function removeName(name) {
  saveExtra(loadExtra().filter((n) => n !== name));
  if (S.sel) S.sel.delete(name);
  for (const o of [S.overrides, S.picks]) for (const k of Object.keys(o)) if (o[k] === name) delete o[k];
  renderPeople(); redraw();
}

/* งานที่แบ่งวันนี้: งานใหม่ใน Review กับงาน #Completed with Remark ที่ยังไม่มีชื่อ (พี่ปอนด์ 30/12/2026) หนึ่งบรรทัดกับหนึ่งตารางต่อกล่อง ; งานเก่าใน Review ที่ไม่มีชื่อปล่อยว่างไว้
   list = ลำดับงาน , row = แถวในไฟล์ผล , no = แถวใน Excel ของ taskList , set = จำชื่อที่คนเลือกเอง */
// ทุกงานเพิ่งเข้าวันนี้เขียน งานใหม่ เลขเท่าการ์ด (พี่ปอนด์ถาม 30/12/2026) ; มีงานเก่าที่ไม่มีชื่อปนอยู่เขียนตามจริง
const doneWhat = () => (S.p.loose.every(({ at }) => at[0] >= S.p.completedRows.length - S.p.stats.added) ? "งานใหม่ #Completed with Remark" : "งาน #Completed with Remark ที่ยังไม่มีชื่อ");
const BOXES = [
  { id: "tbl", share: "#share", what: () => "งานใหม่", head: "Row in taskList (Waiting Review Completed)", label: "Assign แถว", list: () => S.p.toAssign, row: (i) => S.res.rows[i], no: (i) => i + 2, set: (i, v) => { S.overrides[i] = v; } },
  { id: "tblDone", share: "#shareDone", what: doneWhat, head: "Row in taskList (Completed)", label: "Assign Completed แถว", list: () => S.p.loose.map((_, j) => j), row: (j) => S.res.completedRows[S.p.loose[j].at[0]], no: (j) => S.p.loose[j].row, set: (j, v) => { S.picks[j] = v; } },
];
function renderShare() {
  const none = !chosen().length;
  for (const B of BOXES) {
    const list = B.list(), box = $(B.share), what = `${B.what()} ${fmt(list.length)} งาน`;
    box.hidden = !list.length && B.id !== "tbl";
    if (!list.length) { box.replaceChildren(el("em", {}, "วันนี้ไม่มีงานใหม่")); continue; }
    if (none) { box.replaceChildren(el("span", {}, `มี${what} ติ๊กชื่อคนอย่างน้อย 1 คน`)); continue; }
    const cnt = {};
    for (const i of list) { const a = B.row(i)[S.p.ix.assign]; if (!blank(a)) cnt[a] = (cnt[a] || 0) + 1; }
    box.replaceChildren(el("em", {}, `${what} แบ่งเป็น`), ...Object.entries(cnt).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "th")).map(([n, c]) => el("span", {}, el("b", {}, n), ` ${fmt(c)} งาน`)));
  }
}

/* ตารางเลือกชื่อเอง เฉพาะงานที่แบ่งวันนี้ เลขจะได้ตรงกับบรรทัดข้างบน (พี่ปอนด์ 30/12/2026) */
const OPEN_MAX = 20, SHOW_MAX = 1000;
const renderTables = () => { BOXES.forEach(renderTable); $("#newDl").hidden = !S.p.toAssign.length; };
function renderTable(B) {
  const p = S.p, kc = findCol(p.draftHeader, COL.key), lc = findCol(p.draftHeader, "Location Id");
  const show = B.list(), box = $(`#${B.id}Box`), tbl = $(`#${B.id}`), Q = (S.tblQ[B.id] ||= {});
  box.hidden = !show.length;
  if (!show.length) { tbl.replaceChildren(); return; }
  box.open = S.open[B.id] ?? show.length <= OPEN_MAX;
  $(`#${B.id}Cnt`).textContent = `${fmt(show.length)} งาน`;
  if (!box.open) { tbl.replaceChildren(); return; } // พับอยู่ไม่ต้องสร้างแถว
  const names = people();
  const cols = [["n", B.head], ["code", COL.key], ...(lc >= 0 ? [["loc", "Location Id"]] : []), ["who", "Assign"]];
  const valOf = (i, k) => { const r = B.row(i); return k === "n" ? String(B.no(i)) : k === "code" ? String(r[kc] ?? "") : k === "loc" ? String(r[lc] ?? "") : blank(r[p.ix.assign]) ? "(ว่าง)" : String(r[p.ix.assign]); };
  const cls = (k) => (k === "loc" || k === "code" ? { class: k } : {});
  const tbody = el("tbody");
  const draw = () => {
    const qs = cols.map(([k]) => [k, (Q[k] || "").trim().toLowerCase()]).filter(([, q]) => q);
    const hit = show.filter((i) => qs.every(([k, q]) => valOf(i, k).toLowerCase().includes(q)));
    const body = hit.slice(0, SHOW_MAX).map((i) => {
      const cur = B.row(i)[p.ix.assign], list = [...new Set([...names, ...(blank(cur) ? [] : [String(cur)])])];
      const sel = el("select", { "aria-label": `${B.label} ${B.no(i)}`, onchange: (e) => { B.set(i, e.target.value); tick(e.target.value); redistribute(true); renderShare(); renderDownload(); } },
        el("option", { value: "" }, "(ว่าง)"), ...list.map((n) => el("option", { value: n, selected: n === cur }, n)));
      return el("tr", {}, ...cols.map(([k]) => el("td", cls(k), k === "who" ? sel : valOf(i, k))));
    });
    const more = (t) => body.push(el("tr", { class: "more" }, el("td", { colspan: cols.length }, t)));
    if (!hit.length) more("ไม่พบงานที่ตรงกับคำค้น");
    else if (hit.length > SHOW_MAX) more(`แสดง ${fmt(SHOW_MAX)} งานแรกจาก ${fmt(hit.length)} งาน พิมพ์คำค้นเพื่อหาที่เหลือ ทุกงานอยู่ในไฟล์ผลครบ`);
    tbody.replaceChildren(...body);
  };
  draw();
  tbl.replaceChildren(el("thead", {}, el("tr", {}, ...cols.map(([k, h]) => el("th", k === "loc" ? cls(k) : {}, cardLabel(h)))),
    el("tr", { class: "q" }, ...cols.map(([k, h]) => el("th", k === "loc" ? cls(k) : {}, el("input", { type: "search", value: Q[k] || "", placeholder: "ค้นหา", "aria-label": `ค้นหา ${h}`, oninput: (e) => { Q[k] = e.target.value; draw(); } }))))), tbody);
}
// เลือกชื่อในตารางเองแล้วคนนั้นยังไม่ได้ติ๊ก ติ๊กให้ตาม ไม่แบ่งใหม่ทั้งชุด
function tick(name) {
  const box = name && [...document.querySelectorAll("#people input")].find((i) => i.value === name);
  if (box && !box.checked) { box.checked = true; S.sel = new Set(chosen()); }
}

function renderDownload() {
  const name = K.outName(S.p.today), h = S.handles["#dropPrev"], ok = !!h && /\.xlsx$/i.test(h.name), nw = (t) => el("span", { class: "nw" }, t);
  $("#save").hidden = !ok;
  if (!ok) $("#saveNote").hidden = true;
  if (ok) $("#saveText").replaceChildren("บันทึกทับไฟล์ ", nw(h.name));
  $("#undoSave").hidden = !S.backup;
  if (S.backup) $("#undoText").replaceChildren("ย้อนกลับไฟล์ก่อนบันทึกทับ ", nw(S.backup.h.name));
  $("#dlText").replaceChildren("ดาวน์โหลดไฟล์ ", nw(name));
  $("#imgText").replaceChildren("ดาวน์โหลดรูป ", nw(name.replace(/\.xlsx$/, ".png")));
}

/* ── เขียนไฟล์ (เนื้อไฟล์อยู่ที่ reviewbook.js) ─────────────────── */
function save(blob, name) {
  const a = el("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function busy(btn, failMsg, f) {
  btn.disabled = true;
  clearJob();
  try { await f(); } catch (e) { failJob(`${failMsg} ${e.message || e}`); }
  btn.disabled = false;
}
const download = () => busy($("#dl"), "เขียนไฟล์ไม่สำเร็จ", async () => {
  try { save(await buildFile(S.p, S.res, (k, n) => { $("#dlText").textContent = `กำลังเขียนไฟล์ ${Math.round((100 * k) / n)}%`; }), K.outName(S.p.today)); } finally { renderDownload(); }
});
const downloadNew = () => busy($("#newDl"), "ทำไฟล์งานใหม่ไม่สำเร็จ", async () => {
  const B = BOXES[0];
  save(await buildNew([B.head, ...S.p.draftHeader], B.list().map((i) => [B.no(i), ...B.row(i)])), K.newName(S.p.today));
});
const downloadTemplate = () => busy($("#tpl"), "ทำ Template ไม่สำเร็จ", async () => save(await buildTemplate(), "completedContract Template.xlsx"));

/* รูปสรุปของวัน ตัวเลขชุดเดียวกับหน้าเว็บ สีและฟอนต์แบบหน้า Draft */
const C = { bg: "#f3f5f9", card: "#ffffff", ink: "#1b2333", muted: "#5d6678", line: "#e4e8ef", soft: "#f7f9fc", blue: "#1462c4", red: "#c8102e", redSoft: "#fdecef", redLine: "#f6c9d1" };
const FONT = '"FK Sarabun","Leelawadee UI",Tahoma,sans-serif';
function rect(g, x, y, w, h, r, fill, stroke) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
}
function text(g, s, x, y, { size: z = 16, weight = 400, color = C.ink, align = "left" } = {}) {
  g.font = `${weight} ${z}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y);
}
async function drawDay(rep) {
  await Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 16px "FK Sarabun"`)));
  const W = 1040, P = 40, IN = W - P * 2, ROW = 40;
  // ป้ายวันที่ตัดบรรทัดจนครบทุกวัน (รูปกดไม่ได้) จัดก่อนวาดเพราะต้องรู้ความสูงรูป แบบหน้า Draft
  const DX = P + IN * 0.56, DW = W - P - 16 - DX, CH = 26, CG = 6, mg = document.createElement("canvas").getContext("2d");
  const wide = (s, w) => { mg.font = `${w} 13px ${FONT}`; return mg.measureText(s).width; };
  const tables = TABLES.map((T) => ({ T, list: T.list(rep) })).filter((x) => x.list.length).map(({ T, list }) => {
    const lay = list.map((o) => {
      let cx = 0, ln = 0;
      const at = o.days.map((x) => { const lead = T.text(x) + " ", n = `${fmt(x.n)} งาน`, lw = wide(lead, 400), w = lw + wide(n, 700) + 20; if (cx && cx + w > DW) { cx = 0; ln++; } const q = { lead, n, lw, w, cx, ln }; cx += w + CG; return q; });
      return { at, h: Math.max(ROW, (ln + 1) * (CH + CG) + 14 - CG) };
    });
    return { T, list, lay, h: ROW + lay.reduce((a, l) => a + l.h, 0) };
  });
  const sets = [[CARDS, rep.open], [DONE_CARDS, rep.closed]].filter((x) => x[1]);
  const H = 96 + sets.length * 108 + 56 + tables.reduce((a, x) => a + x.h + 60, 0) + 68;
  const cv = document.createElement("canvas");
  cv.width = W * 2; cv.height = H * 2;
  const g = cv.getContext("2d");
  g.scale(2, 2);
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  rect(g, 16, 16, W - 32, H - 32, 16, C.card, C.line);
  text(g, "CPA Completed Contract", P, 68, { size: 28, weight: 700 });
  text(g, `สรุปวันที่ ${dmy(rep.date)}`, W - P, 68, { size: 18, weight: 600, color: C.muted, align: "right" });
  let y = 96;
  const gap = 12, cw = (IN - gap * 4) / 5;
  for (const [list, n] of sets) {
    list.forEach(([k, l, cls], i) => {
      const x = P + i * (cw + gap), warn = cls === "warn";
      rect(g, x, y, cw, 92, 12, warn ? C.redSoft : C.soft, warn ? C.redLine : C.line);
      text(g, fmt(n[k]), x + 16, y + 46, { size: 30, weight: 700, color: warn ? C.red : cls === "new" ? C.blue : C.ink });
      const parts = splitLabel(l);
      if (parts.length === 1) text(g, l, x + 16, y + 74, { size: 14, color: C.muted });
      else parts.forEach((s, j) => text(g, s, x + 16, y + 66 + j * 16, { size: 12, color: C.muted }));
    });
    y += 92 + 16;
  }
  rect(g, P, y, IN, 46, 12, C.soft, C.line);
  text(g, "แถวใน History", P + 16, y + 29, { size: 16, color: C.muted });
  text(g, fmt(rep.file.history), W - P - 16, y + 30, { size: 20, weight: 700, align: "right" });
  y += 56;
  const right = [0.28, 0.41, 0.52].map((x) => P + IN * x);
  for (const { T, list, lay, h } of tables) {
    y += 28;
    text(g, T.title, P, y, { size: 20, weight: 600 });
    y += 16;
    rect(g, P, y, IN, h, 12, null, C.line);
    g.save(); g.beginPath(); g.roundRect(P, y, IN, ROW, [12, 12, 0, 0]); g.fillStyle = C.soft; g.fill(); g.restore();
    text(g, "ชื่อ", P + 16, y + 26, { size: 14, weight: 600, color: C.muted });
    PER.forEach(([, s], i) => text(g, s, right[i], y + 26, { size: 14, weight: 600, color: C.muted, align: "right" }));
    text(g, T.head, DX, y + 26, { size: 14, weight: 600, color: C.muted });
    y += ROW;
    list.forEach((o, j) => {
      g.strokeStyle = C.line; g.beginPath(); g.moveTo(P, y); g.lineTo(W - P, y); g.stroke();
      text(g, o.name, P + 16, y + 26, { weight: 600 });
      PER.forEach(([k, , cls], i) => text(g, fmt(o[k]), right[i], y + 26, { align: "right", weight: o[k] && cls ? 700 : 400, color: !o[k] ? C.muted : cls === "warn" ? C.red : cls === "new" ? C.blue : C.ink }));
      for (const c of lay[j].at) {
        const cy = y + 7 + c.ln * (CH + CG);
        rect(g, DX + c.cx, cy, c.w, CH, 13, C.card, C.line);
        text(g, c.lead, DX + c.cx + 10, cy + 18, { size: 13 });
        text(g, c.n, DX + c.cx + 10 + c.lw, cy + 18, { size: 13, weight: 700, color: C.red });
      }
      y += lay[j].h;
    });
    y += 16;
  }
  text(g, `ไฟล์ ${K.outName(rep.date)}`, P, H - 34, { size: 13, color: C.muted });
  return new Promise((res) => cv.toBlob(res, "image/png"));
}
const downloadImage = () => busy($("#img"), "ทำรูปไม่สำเร็จ", async () => save(await drawDay(report()), K.outName(S.p.today).replace(/\.xlsx$/, ".png")));

/* ── บันทึกทับไฟล์รอบก่อน (แบบหน้า Draft) ─────────────────────── */
function askSave(name) {
  const d = $("#saveAsk");
  $("#saveAskName").textContent = name;
  return new Promise((res) => {
    const done = (v) => { d.close(); res(v); };
    $("#saveAskYes").onclick = () => done(true);
    $("#saveAskNo").onclick = () => done(false);
    d.oncancel = (e) => { e.preventDefault(); done(false); };
    d.showModal();
    $("#saveAskNo").focus(); // ปุ่มที่ปลอดภัยรับโฟกัสก่อน
  });
}
const hhmm = (t = new Date()) => `${pad2(t.getHours())}:${pad2(t.getMinutes())} น.`;
const canWrite = async (h) => !h.queryPermission || (await h.queryPermission({ mode: "readwrite" })) === "granted" || (await h.requestPermission({ mode: "readwrite" })) === "granted";
async function writeOver(h, blob) { // เบราว์เซอร์เขียนไฟล์ชั่วคราวแล้วสลับตอน close ล้มกลางทางไฟล์เดิมไม่เสีย
  const w = await h.createWritable();
  try { await w.write(blob); await w.close(); }
  catch (e) { try { await w.abort(); } catch { /* ไฟล์ชั่วคราวถูกทิ้งเอง */ } throw e; }
}
const lockMsg = (h, e, verb) => (/NoModificationAllowed|InvalidModification|InvalidState/.test(e.name || "")
  ? `${verb} ${h.name} ไม่ได้ ไฟล์อาจเปิดอยู่ใน Excel ปิดไฟล์แล้วกดใหม่ ไฟล์เดิมยังไม่ถูกแก้`
  : `${verb}ไม่สำเร็จ ${e.message || e} ไฟล์เดิมยังไม่ถูกแก้ ดาวน์โหลดแทนได้`);
const say = (t) => { $("#saveNote").textContent = t; $("#saveNote").hidden = false; };
const NO_RIGHT = "ยังไม่ได้อนุญาตให้แก้ไฟล์ ไฟล์เดิมยังไม่ถูกแก้ ดาวน์โหลดแทนได้";
async function saveOver() {
  const h = S.handles["#dropPrev"];
  if (!h || !(await askSave(h.name))) return;
  $("#save").disabled = true;
  try {
    if (!(await canWrite(h))) { say(NO_RIGHT); return; }
    const old = await (await h.getFile()).arrayBuffer(); // อ่านตอนกด ไม่ใช่ตอนแนบ ไฟล์ที่ถูกแก้ระหว่างนั้นก็ย้อนได้ตรง
    await writeOver(h, await buildFile(S.p, S.res, (k, n) => { $("#saveText").textContent = `กำลังเขียนไฟล์ ${Math.round((100 * k) / n)}%`; }));
    S.backup = { h, old };
    say(`บันทึกทับ ${h.name} แล้ว ${hhmm()}`);
  } catch (e) { say(lockMsg(h, e, "เขียนทับ")); } finally { renderDownload(); $("#save").disabled = false; }
}
async function undoSave() {
  const b = S.backup;
  if (!b) return;
  $("#undoSave").disabled = true;
  try {
    if (!(await canWrite(b.h))) { say(NO_RIGHT); return; }
    await writeOver(b.h, new Blob([b.old]));
    S.backup = null;
    say(`ย้อนกลับ ${b.h.name} เป็นไฟล์ก่อนบันทึกทับแล้ว ${hhmm()}`);
  } catch (e) { say(lockMsg(b.h, e, "ย้อนกลับ")); } finally { renderDownload(); $("#undoSave").disabled = false; }
}

/* ── เริ่ม ─────────────────────────────────────────────── */
const takeTask = (kind, key) => async (f) => {
  S[key] = null;
  if (key === "completed") S.doneBad = true; // จนกว่าจะอ่านผ่าน
  lockDone();
  const [t] = await readSheets(f);
  if (findCol(t.header, COL.assign) >= 0 || findCol(t.header, COL.status) >= 0)
    throw new Error(`ไฟล์ช่อง ${FILES[kind]} มีคอลัมน์ Assign หรือ Status CPA น่าจะเป็นไฟล์รอบก่อน ช่องนี้ต้องเป็นไฟล์ที่โหลดจาก SMT`);
  const swap = findCol(t.header, COL.reason) < 0 || !K.swapped(kind, t.header, t.rows) ? null
    : kind === "review" ? `มีคำ completed with remark น่าจะใส่ไฟล์สลับช่องกับ ${FILES.completed}` : `ไม่มีคำ completed with remark เลย น่าจะใส่ไฟล์สลับช่องกับ ${FILES.review}`;
  checkAll(f.name, [[kind, t]], swap);
  S[key] = t;
  if (key === "completed") S.doneBad = false;
  return t.rows.length;
};
setupDrop("#dropReview", takeTask("review", "task"));
setupDrop("#dropDone", takeTask("completed", "completed"));
setupDrop("#dropPrev", async (f) => {
  S.src = null;
  const { prev, closed, history, wrong } = K.pickSources(await readSheets(f));
  if (wrong) throw new Error(`${f.name} เป็นไฟล์ของหน้า CPA Draft Contract ช่องนี้ต้องเป็นไฟล์ completedContract`);
  checkAll(f.name, [["prev", prev], ["prev", closed], ["history", history]]);
  S.src = { prev, closed, history };
  return [prev, closed, history].reduce((a, s) => a + (s ? s.rows.length : 0), 0);
});
const addName = () => {
  const v = $("#newName").value.trim(), extra = loadExtra();
  if (!v) return;
  if (!extra.includes(v)) saveExtra([...extra, v]);
  if (S.sel) S.sel.add(v);
  $("#newName").value = "";
  if (S.p) { renderPeople(); redraw(); }
};
$("#addName").addEventListener("click", addName);
$("#newName").addEventListener("keydown", (e) => { if (e.key === "Enter") addName(); });
for (const id of Object.keys(CLEAR)) $(id + " .off").addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); removeFile(id); });
for (const B of BOXES) {
  const box = $(`#${B.id}Box`);
  box.querySelector("summary").addEventListener("click", () => { S.open[B.id] = !box.open; }); // คนกดเอง จำไว้
  box.addEventListener("toggle", () => { if (box.open && !$(`#${B.id}`).children.length && S.p) renderTable(B); });
}
$("#dl").addEventListener("click", download);
$("#save").addEventListener("click", saveOver);
$("#undoSave").addEventListener("click", undoSave);
$("#tpl").addEventListener("click", downloadTemplate);
$("#newDl").addEventListener("click", downloadNew);
$("#img").addEventListener("click", downloadImage);
lockDone();
document.documentElement.dataset.ready = "1";
