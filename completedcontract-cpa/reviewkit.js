// ─────────────────────────────────────────────────────────────
// สมองของหน้า CPA Completed Contract (completedcontract-cpa/) ไม่มีหน้าจอ node ทดสอบตรงได้ (tests/reviewkit.test.mjs)
//
// ที่มา 29/12/2026 พี่ปอนด์ขอหน้าแบบ draftcontract-cpa แต่เป็นงานตรวจสัญญาที่เสร็จแล้ว ไฟล์เข้า 3 ไฟล์:
//   task      = taskList ขั้น Waiting Review Completed Contract วันนี้
//   completed = taskList ขั้น Completed วันนี้ (งานที่จบด้วย completed with remark ออกจาก Review มาอยู่ไฟล์นี้ ข้อความใหม่มีที่นี่ที่เดียว)
//   prev      = ไฟล์รอบก่อนของทีม หรือไฟล์ผลของหน้านี้
// ชีต (พี่ปอนด์ 30/12/2026): อยู่ใน Review = ReviewCompleted , จบแบบมี remark ต้องตามแก้ = CompletedRemark , ออกจาก Review ที่เหลือ = History ชนกับ taskList (Completed) ทุกรอบ
// จับคู่ด้วย Contract Code อย่างเดียว (Location Id เขียนคนละแบบกันระหว่างไฟล์ 42 รหัส)
// ของที่ใช้ร่วมกับหน้า Draft import มาจาก cpakit.js ไม่แก้ไฟล์นั้น ทีมใช้อยู่ทุกวัน
// ─────────────────────────────────────────────────────────────
import { normKey, isBlank } from "../src/lookupkit.js";
import { findCol, assign, override, rng, isoDate, ceDate, TASK_COLUMNS } from "../draftcontract-cpa/cpakit.js";
export { findCol, assign, override, isoDate, ceDate };

const REASON = "Rejected Reason";
export const SUBMIT_IN = "Submit Date from SAR to Waiting Review Completed Contract";
export const COL = { key: "Contract Code", assign: "Assign", reason: REASON, status: "Status CPA", submit: "Submit Date CPA", mail: "Mail Sent Date", dateAssign: "Date Assign", moved: "Moved Out Date", round: "Moved Out Round", job: "Job Type" };
export const JOB = { now: "Current", old: "Old" }; // คอลัมน์ท้ายชีต CompletedRemark: Current = อยู่ใน taskList (Completed) วันนี้ จำนวนแถวเท่าการ์ด , Old = ที่เหลือ (พี่ปอนด์ 30/12/2026)
// ว่าง = ยังไม่ทำ ทุกชีต แบบหน้า Draft (พี่ปอนด์ 30/12/2026 เลิกใช้ No Rejected Reason กับ #Completed with Remark) CWR เหลือไว้อ่านไฟล์เก่า
export const CWR = "#Completed with Remark", DONE = "Done", REAPP = "Re-Approved", REMARK = "Remark";
export const STATUS_CPA = [DONE, REAPP, REMARK], STATUS_REMARK = [DONE];
export const SHEETS = { main: "ReviewCompleted", sumMain: "SummaryReviewCompleted", completed: "CompletedRemark", sumCompleted: "SummaryCompletedRemark", history: "History", sumHistory: "SummaryHistory", help: "How to fill" };

// ชื่อเก่าในไฟล์ของทีม
const OLD_STATUS = { "ค้าง remark": REMARK, "re-app.": REAPP };
const ALIASES = { [COL.mail]: ["Date mail แก้"], [REASON]: ["Reject reason"] };
const TEAM = [COL.assign, COL.status, COL.submit, COL.mail, COL.dateAssign];
const FRONT = [COL.key, COL.assign, SUBMIT_IN, REASON, COL.status, COL.submit, COL.mail];
const DQM = "Head DQM Date"; // ไฟล์จริงเป็นวันที่ปนเลข 0
const DATES = new Set([...TASK_COLUMNS.filter((c) => /Date/.test(c)), COL.submit, COL.mail, ...ALIASES[COL.mail], COL.dateAssign, COL.moved].map((s) => s.toLowerCase()));
const isDateCol = (h) => DATES.has(String(h).trim().toLowerCase());

const low = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const trimText = (v) => (isBlank(v) ? null : typeof v === "string" ? v.trim() : v);
const p2 = (n) => String(n).padStart(2, "0");

/* ── กติกา ─────────────────────────────────────────────── */
const CWR_RE = /complete(d)?\s*with\s*r[ae]mark/i;
const STAMP_RE = /\(\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s+\d{1,2}:\d{2}(:\d{2})?\s*,[^()]*\)/g;
export const isCwr = (v) => CWR_RE.test(String(v ?? ""));
/** ชนิดของ Rejected Reason: none ว่าง , cwr มีคำ completed with remark , stamp มีแต่วันที่กับชื่อคนที่ระบบใส่ (นับเหมือนไม่มี) , text ข้อความจริง */
export function reasonKind(v) {
  if (isBlank(v)) return "none";
  if (isCwr(v)) return "cwr";
  return /[\p{L}\p{N}]/u.test(String(v).replace(/_x000D_/gi, " ").replace(STAMP_RE, " ")) ? "text" : "stamp";
}
/** งานที่ออกจาก Review แล้วอยู่ชีตไหน ตัดสินทั้งรหัส (พี่ปอนด์ 30/12/2026) ; จบแบบมี remark = ชีต CompletedRemark ไม่ย้ายไปไหนอีกนอกจากกลับเข้า Review , ที่เหลือ (จบเรียบร้อย หรือยังไม่จบ) = History
 *  done = ข้อความในไฟล์ taskList (Completed) , kept = เคยอยู่ชีต CompletedRemark , rows = [{ old Status เดิม , reason ข้อความเดิม }] ทุกแถวในรหัส */
export const isFinal = ({ done, kept, rows }) => real(reasonKind(done)) || kept || rows.some((r) => r.old === CWR || isCwr(r.reason));
const real = (kind) => kind === "text" || kind === "cwr";
export function normStatus(v) {
  if (isBlank(v)) return null;
  const s = low(v);
  if (s === "no rejected reason") return null; // ไฟล์ที่เว็บรุ่นก่อน v290 เขียนไว้
  if (s === CWR.toLowerCase()) return CWR; // ไฟล์ทีมและไฟล์ผลก่อน v293
  return OLD_STATUS[s] || STATUS_CPA.find((x) => x.toLowerCase() === s) || String(v).trim();
}

/** สถานะของแถวที่ยังอยู่ใน Review */
// picked = แถวมาจากชีต ReviewCompleted : Done ที่คนเลือกคือตรวจแล้วไม่ติดอะไรแต่ยังคาอยู่ในกล่อง คงไว้จนกว่าจะมี Rejected Reason (พี่ปอนด์ 30/12/2026)
const openStatus = (reason, old, picked) => (old === REAPP ? REAPP : real(reasonKind(reason)) ? REMARK : picked && old === DONE ? DONE : null);
/** แถวที่ไม่อยู่ใน Review แล้ว: old = Status เดิม , reason = ข้อความเดิม , done = ข้อความในไฟล์ Completed (undefined = ไม่อยู่ใน Completed)
 *  คืน { status, reason }
 *  ‼️ ห้ามแก้ข้อความใน Rejected Reason (พี่ปอนด์สั่ง 29/12/2026) แม้มีแต่วันที่กับชื่อหรือสะกดผิด ปรับแค่ Status CPA */
const flat = (v) => String(v ?? "").replace(/_x000D_/gi, " ").replace(/\s+/g, " ").trim();
export function closedStatus({ old, reason, done, closed = false }) {
  const a = reasonKind(reason);
  // #Completed with Remark คือรีบปิดไปก่อน ยังต้องตามแก้ (พี่ปอนด์ 30/12/2026) แก้เสร็จคนเลือก Done เอง SMT ไม่ลบข้อความให้ จึงห้ามทับจนกว่าจะมีข้อความใหม่
  // ข้อความ completed with remark คู่กับ Done เว็บไม่เคยใส่เอง , ข้อความอื่นนับเฉพาะแถวที่อยู่ชีต CompletedRemark อยู่แล้ว
  if (old === DONE && (a === "cwr" || (closed && a === "text")) && (!real(reasonKind(done)) || flat(done) === flat(reason))) return { status: DONE, reason };
  // ข้อความจริงใน Completed แปลว่าจบแบบมี remark แม้ลืมพิมพ์คำหรือพิมพ์ขาด ; ว่าง = ยังไม่ทำ
  if (real(reasonKind(done))) return { status: null, reason: done };
  let status;
  if (old === CWR || (old !== REAPP && a === "cwr")) status = null;
  else status = old === REMARK ? DONE : old ?? null; // หลุดจากกล่องแล้วเปลี่ยนเฉพาะ Remark เป็น Done อย่างอื่นคงเดิม รวมช่องว่าง (พี่ปอนด์สั่ง 30/12/2026)
  return { status, reason };
}

/** สองไฟล์จาก SMT หัวเหมือนกันทุกคอลัมน์ ใส่สลับช่องได้ง่าย: Review ไม่มีคำ completed with remark เลย , Completed มีเสมอ */
export function swapped(kind, header, rows) {
  const c = findCol(header, REASON);
  const has = c >= 0 && rows.some((r) => isCwr(r[c]));
  return kind === "review" ? has : !has;
}

/* ── ค่าในช่อง ─────────────────────────────────────────── */
/** ข้อความ วัน/เดือน/ปี หรือ ปี-เดือน-วัน (มีเวลาต่อท้ายได้) เป็นวันที่ ปี พ.ศ. แปลงเป็น ค.ศ. ; อ่านไม่ได้ = null */
function textDate(s) {
  const m = /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s.trim());
  if (!m || +m[2] > 23 || +m[3] > 59 || +m[4] > 59) return null;
  const x = isoDate(m[1].includes("/") ? m[1].split("/").reverse().map((n) => p2(n)).join("-") : m[1]);
  if (x && m[2]) x.setHours(+m[2], +m[3], +(m[4] || 0));
  return x;
}
/** อ่านช่องวันที่: null = ว่าง , Date หรือ 0 (เฉพาะ Head DQM Date) = ใช้ได้ , undefined = มีค่าแต่ไม่ใช่วันที่ (รวมปี 1900 ที่ Excel ได้มาจากตัวเลขหรือเวลา) */
function readDate(v, zeroOk) {
  if (isBlank(v)) return null;
  if (zeroOk && (v === 0 || (typeof v === "string" && v.trim() === "0") || (v instanceof Date && v.getFullYear() === 1899 && !v.getHours() && !v.getMinutes()))) return 0;
  const x = v instanceof Date ? ceDate(v) : typeof v === "string" ? textDate(v) : null;
  return x && x.getFullYear() > 1900 ? x : undefined;
}
/** ค่าที่คนเห็นใน Excel ใช้ในข้อความแจ้ง และเขียนวันที่ก่อน 01/03/1900 ลงไฟล์ (Excel นับวันช่วงนั้นเพี้ยน) */
export function showValue(v) {
  if (!(v instanceof Date)) return String(v).replace(/\s+/g, " ").trim();
  if (Number.isNaN(v.getTime())) return "วันที่เสีย";
  const hm = v.getHours() || v.getMinutes() ? ` ${p2(v.getHours())}:${p2(v.getMinutes())}` : "";
  return (v.getFullYear() < 1900 ? "00/01/1900" : `${p2(v.getDate())}/${p2(v.getMonth() + 1)}/${v.getFullYear()}`) + hm;
}
const sig = (v) => (v instanceof Date ? "d" + v.getTime() : isBlank(v) ? "" : typeof v + ":" + String(v));
/* จำแถวที่เคยเห็น : รหัสไม่ซ้ำเก็บแค่ตัวแถว สร้างลายเซ็นเฉพาะรหัสที่มีหลายแถว (เดิมเก็บลายเซ็นทุกแถว ล้านแถวหน่วยความจำไม่พอ 02/01/2027)
   skip = คอลัมน์ที่ไม่นับว่าต่าง ; แถวที่ฝากไว้ห้ามแก้ช่องอื่นระหว่างที่ยังใช้ตัวนี้ */
function rowMemory(skip = -1) {
  const by = new Map(), sigOf = (r) => r.map((v, c) => (c === skip ? "" : sig(v))).join("\u0001");
  return (k, row) => { // คืน true = เคยเห็นแถวเหมือนกันของรหัสนี้
    const was = by.get(k);
    if (was === undefined) { by.set(k, row); return false; }
    const set = was instanceof Set ? was : new Set([sigOf(was)]), s = sigOf(row);
    if (set !== was) by.set(k, set);
    if (set.has(s)) return true;
    set.add(s); return false;
  };
}
const dayKey = (v) => (v instanceof Date ? `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())}` : isBlank(v) ? "" : String(v).trim());

/** ตัวแปลงแถวของไฟล์ต้นทางให้เรียงตาม header ปลายทาง ; ชื่อเก่าเติมช่องที่ว่าง , Rejected Reason ตามต้นฉบับทุกตัวอักษร */
function projector(src, header) {
  const from = header.map((h) => {
    const alias = Object.keys(ALIASES).find((k) => low(k) === low(h));
    return [h, ...(alias ? ALIASES[alias] : [])].map((n) => findCol(src, n)).filter((i) => i >= 0);
  });
  const kind = header.map((h) => (low(h) === low(DQM) ? "dqm" : isDateCol(h) ? "date" : h === COL.status ? "status" : h === COL.assign ? "trim" : ""));
  return (row) => header.map((_, c) => {
    let v = null;
    for (const i of from[c]) if (!isBlank(row[i])) { v = row[i]; break; }
    if (v == null) return null;
    if (kind[c] === "date" || kind[c] === "dqm") return readDate(v, kind[c] === "dqm") ?? v; // ช่องที่อ่านไม่ได้ checkFile ปฏิเสธไปก่อนแล้ว
    if (kind[c] === "status") return normStatus(v);
    return kind[c] === "trim" ? trimText(v) : v instanceof Date ? ceDate(v) : v; // วันที่อยู่คอลัมน์ไหนก็เป็น ค.ศ.
  });
}

/* ── ไฟล์เข้า ───────────────────────────────────────────── */
const HISTORY_NAMES = ["history", "log", "ประวัติ"];
/** เลือกชีตงาน ชีต CompletedRemark (ไฟล์ผลก่อน v293 ชื่อ Completed) และชีตประวัติ ; wrong = "draft" เมื่อเป็นไฟล์ผลของหน้า Draft Contract */
export function pickSources(sheets) {
  const list = sheets.filter((s) => s && s.header && s.header.length);
  const keyed = list.filter((s) => findCol(s.header, COL.key) >= 0);
  const named = (n) => keyed.find((s) => low(s.name) === low(n));
  if (!named(SHEETS.main) && named("Draft")) return { prev: null, closed: null, history: null, wrong: "draft" };
  const work = (l) => l.find((s) => !HISTORY_NAMES.includes(low(s.name)));
  const prev = named(SHEETS.main) || named("Complete") || work(keyed) || work(list) || null;
  const closed = named(SHEETS.main) ? named(SHEETS.completed) || named("Completed") || null : null;
  const history = keyed.find((s) => s !== prev && s !== closed && HISTORY_NAMES.includes(low(s.name))) || null;
  return { prev, closed, history, wrong: null };
}

/** ตรวจไฟล์ให้ครบทุกข้อในครั้งเดียว: คอลัมน์ที่ขาด , รหัสว่าง , รหัสซ้ำใน taskList , ช่องวันที่ที่ไม่ใช่วันที่ (พี่ปอนด์สั่งปฏิเสธไฟล์ 29/12/2026)
 *  kind = review completed prev history (history ตรวจวันที่อย่างเดียว) ; issues รวมคอลัมน์กับค่าเดียวกันเป็นรายการเดียว , byRow = ข้อความรายแถวของไฟล์ Error */
export function checkFile(kind, header, rows, rowNos = null) {
  const need = { prev: [COL.key, COL.assign, COL.status, REASON], history: [] }[kind] || [COL.key, REASON];
  const has = (n) => findCol(header, n) >= 0 || (ALIASES[n] || []).some((a) => findCol(header, a) >= 0);
  const missing = need.filter((n) => !has(n));
  const found = new Map(), byRow = new Map(), first = new Map();
  const add = (what, col, value, at) => {
    const k = [what, col, value].join("\u0001");
    if (!found.has(k)) found.set(k, { what, col, value, rows: [] });
    found.get(k).rows.push(at);
    const msg = issueHead({ what, col, value });
    byRow.set(at, byRow.has(at) ? `${byRow.get(at)}, ${msg}` : msg);
  };
  const kc = kind === "history" ? -1 : findCol(header, COL.key);
  const dates = header.map((h, c) => [h, c, low(h) === low(DQM)]).filter(([h]) => isDateCol(h));
  rows.forEach((row, i) => {
    const at = rowNos ? rowNos[i] : i + 2;
    if (kc >= 0) {
      const k = normKey(row[kc]);
      if (k == null) add("blank", COL.key, "", at);
      else if (kind !== "prev") {
        if (!first.has(k)) first.set(k, { at, code: showValue(row[kc]), dup: false });
        else { const f = first.get(k); if (!f.dup) { f.dup = true; add("dup", COL.key, f.code, f.at); } add("dup", COL.key, f.code, at); }
      }
    }
    for (const [h, c, zeroOk] of dates) if (readDate(row[c], zeroOk) === undefined) add("date", h, showValue(row[c]), at);
  });
  return { missing, issues: [...found.values()], byRow };
}
const issueHead = ({ what, col, value }) => (what === "blank" ? `${col} ว่าง` : what === "dup" ? `${col} ซ้ำ: ${value}` : `${col}: ${value}`);
const ROW_MAX = 50;
export const issueText = (x) => `${issueHead(x)} แถว ${x.rows.slice(0, ROW_MAX).join(", ")}${x.rows.length > ROW_MAX ? ` และอีก ${x.rows.length - ROW_MAX} แถว` : ""}`;

/* ── คำนวณ ─────────────────────────────────────────────── */
function buildHeader(taskHeader) {
  const all = [...taskHeader, ...TEAM.filter((c) => findCol(taskHeader, c) < 0)];
  const front = FRONT.filter((c) => findCol(all, c) >= 0);
  return [...front, ...all.filter((h) => findCol(front, h) < 0 && h !== COL.dateAssign), COL.dateAssign];
}

/**
 * task completed prev closed history = { header, rows, rowNos? , name? } ; prev closed history = ชีต ReviewCompleted CompletedRemark History ของไฟล์รอบก่อน
 * (completed closed history ไม่มีได้ ไฟล์ของทีมมีชีตเดียว)
 * คืน draftHeader draftRows (ชีต ReviewCompleted = แถวใน Review วันนี้เท่านั้น) , completedRows (ชีต CompletedRemark ตาม isFinal หัวเดียวกัน) ,
 *     historyHeader historyRows (ออกจาก Review แล้วแต่ยังไม่จบ กับบันทึกของงานที่กลับเข้า Review) , status รายแถวของ draftRows: new found noassign , toAssign ix today ใช้กับ assign และ override ของ cpakit ได้ตรง ๆ ,
 *     conflicts unused stats balance
 */
export function plan({ task, completed = null, prev, closed = null, history = null, today, assignBlank = false }) {
  const H = buildHeader(task.header);
  const at = (n) => H.indexOf(n);
  const ix = { assign: at(COL.assign), dateAssign: at(COL.dateAssign), status: at(COL.status) };
  const iKey = findCol(H, COL.key), iReason = findCol(H, REASON), iStatus = ix.status;
  const teamIx = TEAM.map(at);
  const no = (t, i) => (t.rowNos ? t.rowNos[i] : i + 2);

  const taskOf = projector(task.header, H), tKey = findCol(task.header, COL.key);
  const inTask = new Set(task.rows.map((r) => normKey(r[tKey])).filter((k) => k != null));

  const jobWas = new Map(); // ไม่ใส่ไฟล์ Completed ใช้ Job Type เดิมของไฟล์รอบก่อน
  const jKey = closed ? findCol(closed.header, COL.key) : -1, jJob = closed ? findCol(closed.header, COL.job) : -1; // หาเลขคอลัมน์นอกลูป ในลูปล้านแถวจอค้างหลายวินาที
  if (jJob >= 0) for (const r of closed.rows) jobWas.set(normKey(r[jKey]), trimText(r[jJob]));
  const done = new Map(); // รหัส -> { row, i } ของไฟล์ Completed
  const cKey = completed ? findCol(completed.header, COL.key) : -1;
  const doneOf = completed ? projector(completed.header, H) : null;
  const cReason = completed ? findCol(completed.header, REASON) : -1;
  if (completed) completed.rows.forEach((row, i) => { const k = normKey(row[cKey]); if (k != null) done.set(k, { row, i }); });

  /* ไฟล์รอบก่อน: แถวซ้ำทุกช่องเหลือแถวแรก แล้วแยกเป็นแถวของรหัสใน Review กับแถวที่ออกจาก Review แล้ว */
  let seen = rowMemory(); const names = new Map(), oddStatus = new Map();
  let left = []; const byCode = new Map(), prevCodes = new Set();
  let dup = 0, blankCode = 0;
  // ชีต Completed มาก่อน แถวเก่าคงลำดับเดิม แถวที่เพิ่งออกจาก Review ต่อท้าย ; รหัสอยู่ทั้งสองชีต (คนคัดลอกเอง) ค่าของชีต ReviewCompleted ชนะ
  for (const src of [closed, prev].filter(Boolean)) { const prevOf = projector(src.header, H), pKey = findCol(src.header, COL.key); src.rows.forEach((row, i) => {
    const k = normKey(row[pKey]);
    if (k == null) { blankCode++; return; }
    const out = prevOf(row);
    prevCodes.add(k);
    if (seen(k, out)) { dup++; return; }
    if (out[ix.assign] != null) names.set(String(out[ix.assign]), (names.get(String(out[ix.assign])) || 0) + 1);
    if (out[iStatus] != null && out[iStatus] !== CWR && !STATUS_CPA.includes(out[iStatus])) oddStatus.set(out[iStatus], (oddStatus.get(out[iStatus]) || 0) + 1);
    const x = { out, rowNo: no(src, i), order: src === prev ? i : 1e9 + i, was: src === closed, kept: src === closed && low(src.name) !== "completed" };
    if (inTask.has(k)) { if (!byCode.has(k)) byCode.set(k, []); byCode.get(k).push(x); } else { x.k = k; left.push(x); }
  }); }
  seen = null;

  /* History เดิม: แถวที่ออกไปรอบล่าสุดของแต่ละรหัส (รหัสเดียวหลาย Location มีได้หลายแถว) ใช้คืนค่าที่คนกรอกเมื่อกลับเข้า Review หรือย้ายไปชีต Completed */
  const HH = [...H, COL.moved, COL.round];
  const oldHistory = [], lastHist = new Map(), histCount = new Map();
  if (history) {
    const histOf = projector(history.header, HH), hKey = findCol(history.header, COL.key);
    history.rows.forEach((row, i) => {
      const k = normKey(row[hKey]), out = histOf(row), day = dayKey(out[H.length]), was = lastHist.get(k);
      oldHistory.push(out);
      if (k == null) return; // รหัสว่างจับคู่ไม่ได้ คงแถวไว้ให้คนเห็น
      histCount.set(k, (histCount.get(k) || 0) + 1);
      const x = { out: out.slice(0, H.length), rowNo: no(history, i), order: i };
      if (was && was.day === day) was.list.push(x); else lastHist.set(k, { day, list: [x] }); // แถวเรียงตามเวลาที่ออก
    });
  }

  const conflicts = [], status = [], toAssign = [], rows = [];
  let returned = 0, merged = 0, mergedRows = 0, fromPrev = 0;
  task.rows.forEach((row, i) => {
    const out = taskOf(row), k = normKey(row[tKey]);
    const own = k == null ? null : byCode.get(k);
    const back = !own && k != null && lastHist.has(k) ? lastHist.get(k).list : null;
    const mine = own || back;
    if (back) returned++;
    if (mine) {
      if (own) fromPrev++;
      if (own && own.length > 1) { merged++; mergedRows += own.length - 1; }
      for (const c of teamIx) {
        // รหัสเดียวกันหลายแถว: ช่องที่ไม่ขัดกันรวมกัน ช่องที่ขัดกันใช้แถวบนสุดที่ไม่ว่าง (พี่ปอนด์เลือก 29/12/2026) และแจ้งให้คนดู ห้ามทิ้งเงียบ
        const vals = new Map();
        for (const x of mine) if (x.out[c] != null) { const s = sig(x.out[c]); if (!vals.has(s)) vals.set(s, { v: x.out[c], rows: [], first: x.order }); const e = vals.get(s); e.rows.push(x.rowNo); e.first = Math.min(e.first, x.order); }
        const list = [...vals.values()];
        out[c] = list.length ? list.reduce((a, b) => (b.first < a.first ? b : a)).v : null;
        if (list.length > 1) conflicts.push({ code: String(out[iKey]).trim(), at: rows.length, col: H[c], values: list.map(({ v, rows: at }) => ({ v, rows: at })), used: out[c] });
      }
      }
    out[iStatus] = openStatus(out[iReason], out[iStatus], !!own);
    const kind = !mine ? "new" : out[ix.assign] == null ? "noassign" : "found";
    if (kind === "new" || (kind === "noassign" && assignBlank)) toAssign.push(rows.length);
    status.push(kind);
    rows.push(out);
  });

  /* แถวที่ออกจาก Review แล้ว: ไปชีต Completed หรือ History ตาม isFinal ทั้งรหัสไปชีตเดียวกัน ; รหัสเดียวหลาย Location คงแยกทุกแถว */
  const movedRows = [], completedRows = [], finals = new Set();
  const isNow = (k) => done.has(k) && real(reasonKind(done.get(k).row[cReason]));
  const settle = (list, k) => { // คำนวณสถานะทุกแถวของรหัส แล้วตอบว่าจบหรือยัง
    const c = done.get(k), final = isFinal({ done: c ? c.row[cReason] : undefined, kept: list.some((x) => x.kept), rows: list.map(({ out }) => ({ old: out[iStatus], reason: out[iReason] })) });
    for (const { out, was } of list) { const r = closedStatus({ old: out[iStatus], reason: out[iReason], done: c ? c.row[cReason] : undefined, closed: !!was }); out[iStatus] = r.status; out[iReason] = r.reason; }
    // งาน remark ที่ไม่เจอใน taskList (Completed) แล้ว = เลย 90 วันมาแล้ว เสร็จแน่ (พี่ปอนด์ 30/12/2026) เจอแต่ไม่มีข้อความจริงแล้วก็เสร็จ ; ไม่ได้ใส่ไฟล์ Completed ไม่ตัดสิน
    if (final && completed && !isNow(k)) for (const { out } of list) out[iStatus] ??= DONE;
    // taskList มีแถวเดียวต่อรหัส: งานวันนี้ที่ไฟล์เดิมมีหลายแถวรวมเป็นแถวเดียวแบบเดียวกับ ReviewCompleted (แถวบนสุดที่ไม่ว่างชนะ) แต่ยังมีแถวที่ไม่ทำ = ยังไม่ทำ
    if (final && isNow(k) && list.length > 1) {
      const [top, ...rest] = [...list].sort((a, b) => a.order - b.order), open = list.some((x) => isBlank(x.out[iStatus]));
      for (const x of rest) { x.gone = true; for (const i of teamIx) top.out[i] ??= x.out[i]; }
      if (open) top.out[iStatus] = null;
    }
    return final;
  };
  let leftBy = new Map();
  for (const x of left) { if (!leftBy.has(x.k)) leftBy.set(x.k, []); leftBy.get(x.k).push(x); }
  for (const [k, list] of leftBy) if (settle(list, k)) finals.add(k);
  const kept = rowMemory();
  let joined = 0;
  for (const { out, k, gone } of left) {
    if (gone) { joined++; continue; }
    if (kept(k, out)) { dup++; continue; } // เหมือนกันหลังคำนวณสถานะ ปล่อยไว้รอบถัดไปจำนวนแถวจะเปลี่ยนเอง
    (finals.has(k) ? completedRows : movedRows).push(out);
  }
  const keptPrev = completedRows.length, movedCount = movedRows.length;
  left = leftBy = null; // คืนหน่วยความจำก่อนทำ History

  /* ไล่ History เดิมทุกรอบ (งานผ่านขั้น Head DQM ซึ่งไม่มีไฟล์ให้หน้านี้ จึงหายจากทั้งสองไฟล์ช่วงหนึ่งแล้วค่อยโผล่ใน Completed)
     จบแล้วย้ายแถวที่ออกรอบล่าสุดไปชีต Completed พร้อมค่าที่คนกรอก ; รหัสที่ไฟล์รอบก่อนมีในชีตอื่นตัดสินไปแล้วข้างบน */
  let fromHistory = 0, dupHistory = 0;
  for (const [k, { list }] of lastHist) {
    if (inTask.has(k) || prevCodes.has(k)) continue;
    const rowsOf = list.map((x) => ({ out: [...x.out], order: x.order }));
    if (!settle(rowsOf, k)) continue; // ไม่มี remark แถวใน History คงเดิมทุกช่อง
    finals.add(k); returned++;
    for (const { out, gone } of rowsOf) {
      if (gone) { fromHistory++; continue; } // รวมเข้าแถวบนแล้ว
      if (kept(k, out)) { dupHistory++; continue; }
      completedRows.push(out); fromHistory++;
    }
  }

  /* งานใน taskList Completed ที่ไม่เคยอยู่ในไฟล์ของเรา ดึงเฉพาะที่มีข้อความจริง แม้ไม่มีคำ completed with remark (พี่ปอนด์ 30/12/2026)
     ว่าง หรือมีแต่ (วันเวลา, ชื่อ) มีขีดนำหน้าหรือไม่ก็ตาม คือจบแล้ว ไม่ใช่งาน */
  let added = 0, notAdded = 0;
  for (const [k, { row }] of done) {
    if (inTask.has(k) || prevCodes.has(k) || lastHist.has(k)) continue;
    if (!real(reasonKind(row[cReason]))) { notAdded++; continue; }
    const out = doneOf(row);
    out[iStatus] = null;
    completedRows.push(out); added++;
  }

  /* History: แถวเดิมของรหัสที่ยังไม่จบ แล้วแถวใหม่ต่อท้ายพร้อมวันย้าย ; ซ้ำทุกช่องเหลือแถวเดียว ; รอบ = ลำดับวันที่ย้ายออกของรหัสนั้น (แบบหน้า Draft) */
  const iMoved = H.length, iRound = H.length + 1;
  const historyRows = [], logged = rowMemory(iRound), days = new Map();
  const total = oldHistory.length + movedCount;
  for (let n = 0; n < total; n++) {
    const m = n - oldHistory.length, r = m < 0 ? oldHistory[n] : [...movedRows[m], today, null];
    if (m >= 0) movedRows[m] = null; // ย้ายไปแถวใหม่แล้ว ปล่อยตัวเก่า
    const k = normKey(r[iKey]);
    if (finals.has(k)) continue; // แถวอยู่ชีต CompletedRemark นับใน balance
    if (r[iStatus] === CWR) r[iStatus] = null; // บันทึกเก่าของงานที่กลับเข้า Review
    r[iRound] = null;
    if (logged(k, r)) { dupHistory++; continue; }
    const d = dayKey(r[iMoved]), list = days.get(k) || [];
    if (!list.includes(d)) list.push(d);
    days.set(k, list);
    r[iRound] = list.indexOf(d) + 1;
    historyRows.push(r);
  }

  const used = new Set([...HH, COL.job, ...Object.values(ALIASES).flat()].map(low));
  const unused = [...new Set([prev, closed, history].filter(Boolean).flatMap((s) => s.header).filter((h) => !isBlank(h) && !used.has(low(h))).map((h) => String(h).trim()))];
  /* ห้ามแถวหายเงียบ ไม่ลงตัวให้หยุด
     ไฟล์รอบก่อน (ReviewCompleted + Completed) = แถวใน ReviewCompleted ที่มาจากไฟล์เดิม + แถวที่รวมเข้ารหัสเดียวกัน + Completed + ย้ายเข้า History + ซ้ำทุกช่อง (+ รหัสว่าง ซึ่ง checkFile ตีกลับแล้ว)
     History เดิม + ย้ายเข้า = เหลือ + ย้ายไป Completed + บันทึกรอบเก่าของรหัสที่จบแล้ว + ซ้ำทุกช่อง */
  const older = [...finals].reduce((a, k) => a + (histCount.get(k) || 0) - (prevCodes.has(k) ? 0 : lastHist.get(k).list.length), 0);
  const balance = { in: prev.rows.length + (closed ? closed.rows.length : 0), review: fromPrev, merged: mergedRows + joined, completed: keptPrev, moved: movedCount, dup, blankCode,
    history: { in: history ? history.rows.length : 0, moved: movedCount, kept: historyRows.length, completed: fromHistory, older, dup: dupHistory } };
  const h = balance.history;
  for (const [what, into, out] of [["ไฟล์รอบก่อน", balance.in, fromPrev + mergedRows + joined + keptPrev + movedCount + dup + blankCode], ["ชีต History", h.in + h.moved, h.kept + h.completed + h.older + h.dup]])
    if (into !== out) throw new Error(`จำนวนแถวไม่สมดุล ${what} ${into} แถว แต่นับปลายทางได้ ${out} แถว แจ้งคนดูแลหน้าเว็บ`);
  const count = (s) => status.filter((x) => x === s).length;
  /* งานใน taskList (Completed) วันนี้ที่ยังต้องตามแก้และยังไม่มีชื่อ แบ่งแบบเดียวกับงานใหม่ (พี่ปอนด์ 30/12/2026) = แถว (ไม่มีชื่อ) ในงานรายคน
     หนึ่งรหัสหลายแถวเป็นงานเดียว at = ทุกแถวของรหัส , row = แถวใน Excel ของไฟล์ taskList (Completed) */
  const jobs = new Map();
  completedRows.forEach((r, i) => { const k = normKey(r[iKey]); if (!done.has(k)) return; const at = jobs.get(k); if (at) at.push(i); else jobs.set(k, [i]); });
  const loose = [];
  for (const [k, at] of jobs) {
    const c = done.get(k);
    if (isNow(k) && at.every((i) => completedRows[i][ix.assign] == null) && at.some((i) => isBlank(completedRows[i][iStatus]))) loose.push({ at, row: no(completed, c.i) });
  }
  loose.sort((a, b) => a.row - b.row);
  let doneAt = null; // งานใน taskList (Completed) วันนี้ กับวันที่เข้า Review
  if (completed) { doneAt = new Map(); const cIn = findCol(completed.header, SUBMIT_IN); for (const [k, { row }] of done) if (isNow(k)) doneAt.set(k, row[cIn] ?? null); }
  return {
    loose,
    jobType: completedRows.map((r) => { const k = normKey(r[iKey]); return completed ? (isNow(k) ? JOB.now : JOB.old) : jobWas.get(k) ?? null; }), // คู่กับ completedRows ทีละแถว
    draftHeader: H, draftRows: rows, completedRows, balance, status, toAssign, ix, today, historyHeader: HH, historyRows, conflicts, unused,
    oddStatus: [...oddStatus],
    names: [...names].map(([name, n]) => ({ name, count: n })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "th")),
    doneAt,
    stats: { task: task.rows.length, new: count("new"), found: count("found"), noassign: count("noassign"), completed: completedRows.length,
      moved: movedCount, added, notAdded, returned, dup, dupHistory, merged },
  };
}

/* ── แบ่งงานของชีต Completed ─────────────────────────────── */
/** แบ่ง p.loose ให้คนชุดเดียวกับงานใหม่ ; คนที่ได้งานใหม่น้อยกว่าได้เศษก่อน สองกล่องรวมกันจึงห่างไม่เกิน 1 ; res = ผลแบ่งงานใหม่ของ assign
 *  picks = { ลำดับใน p.loose: ชื่อ หรือ "" } ที่คนเลือกเอง ; คืน { who: ชื่อรายงาน , completedRows: ชุดใหม่ ไม่แก้ของเดิม } */
export function shareLoose(p, res, people, seed, picks = {}) {
  const n = p.loose.length, sub = { draftRows: p.loose.map(() => [null, null]), toAssign: p.loose.map((_, j) => j), status: p.loose.map(() => "new"), ix: { assign: 0, dateAssign: 1 }, today: p.today };
  const got = assign(sub, people, seed + 1), rand = rng(seed + 2), luck = new Map(), first = (o) => (a) => (o[a] || 0);
  const names = n ? [...new Set((people || []).map((x) => String(x ?? "").trim()).filter(Boolean))] : [];
  for (const x of names) luck.set(x, rand());
  const by = (f, dir) => [...names].sort((a, b) => dir * (f(a) - f(b)) || luck.get(a) - luck.get(b));
  const less = by(first(res.perPerson), 1), swap = new Map(by(first(got.perPerson), -1).map((x, k) => [x, less[k]]));
  const who = got.rows.map(([a], j) => (j in picks ? String(picks[j] ?? "").trim() || null : a == null ? null : swap.get(a)));
  const completedRows = p.completedRows.map((r) => r);
  p.loose.forEach(({ at }, j) => { if (who[j]) for (const i of at) { const r = [...completedRows[i]]; r[p.ix.assign] = who[j]; r[p.ix.dateAssign] = p.today; completedRows[i] = r; } });
  return { who, completedRows };
}

/* ── ตัวเลขสรุป ─────────────────────────────────────────── */
/** ตัวเลขชุดเดียวของการ์ด ตารางรายคน และรูป: open = ชีต ReviewCompleted , closed = ชีต Completed ; names = ชื่อที่ต้องขึ้นแม้ไม่มีงาน */
/* งานรายคน: คนละแถว วันที่เฉพาะงานที่ยังไม่ทำ เก่าก่อน ; month = รวมเป็นรายเดือน ใช้กับ Completed ที่ย้อนหลังหลายวัน */
export const NO_NAME = "(ไม่มีชื่อ)";
function roster(month) {
  const per = new Map();
  const person = (name) => { if (!per.has(name)) per.set(name, { name, new: 0, open: 0, done: 0, pending: 0, by: new Map() }); return per.get(name); };
  const add = (name, fresh, left, at) => {
    const o = person(name);
    o.open++; if (fresh) o.new++;
    o[left ? "pending" : "done"]++;
    if (!left) return;
    const day = at instanceof Date && !Number.isNaN(at.getTime()) ? new Date(at.getFullYear(), at.getMonth(), month ? 1 : at.getDate()) : null;
    const k = day ? day.getTime() : Infinity, x = o.by.get(k) || { day, n: 0 };
    x.n++; o.by.set(k, x);
  };
  const list = () => [...per.values()].map(({ by, ...o }) => ({ ...o, days: [...by].sort((a, b) => a[0] - b[0]).map(([, x]) => x) }))
    .sort((a, b) => (a.name === NO_NAME) - (b.name === NO_NAME) || b.open - a.open || a.name.localeCompare(b.name, "th"));
  return { person, add, list };
}

export function report(p, rows, names = [], completedRows = p.completedRows) { // completedRows = หลังแบ่งงานแล้ว
  const { ix } = p, iKey = findCol(p.draftHeader, COL.key), iIn = findCol(p.draftHeader, SUBMIT_IN);
  // การ์ดแถวแรก แบบหน้า Draft: ทำแล้ว = Status CPA มีค่า , ยังไม่ทำ = ว่าง
  const open = { total: rows.length, new: 0, old: 0, done: 0, pending: 0, [REMARK]: 0, [DONE]: 0, [REAPP]: 0 }, team = roster(false);
  rows.forEach((r, i) => {
    const st = r[ix.status], left = isBlank(st), fresh = p.status[i] === "new";
    open[left ? "pending" : "done"]++;
    if (!left) open[st] = (open[st] || 0) + 1;
    open[fresh ? "new" : "old"]++;
    if (!isBlank(r[ix.assign])) team.add(String(r[ix.assign]).trim(), fresh, left, r[iIn]);
  });
  for (const n of names) if (!isBlank(n)) team.person(String(n).trim());
  /* การ์ดแถวสอง: เฉพาะงานที่ Rejected Reason มีข้อความจริงในไฟล์ taskList (Completed) วันนี้ (พี่ปอนด์ 30/12/2026) ที่เหลือในไฟล์คือเสร็จแล้ว ไม่ใช่งาน
     ไม่ใส่ไฟล์ = ไม่มีแถวนี้ ; รหัสเดียวหลายแถวนับเป็นหนึ่ง ชื่อเอาแถวบนสุด ; วันที่ใช้ของ SMT เพราะไฟล์ทีมเว้นว่างเกือบหมด */
  let closed = null, closedPeople = [];
  if (p.doneAt) {
    const jobs = new Map(), firstNew = completedRows.length - p.stats.added, crew = roster(true);
    completedRows.forEach((r, i) => {
      const k = normKey(r[iKey]), left = isBlank(r[ix.status]), x = jobs.get(k);
      if (!p.doneAt.has(k)) return;
      if (x) { x.left ||= left; x.name ??= isBlank(r[ix.assign]) ? null : String(r[ix.assign]).trim(); } else jobs.set(k, { left, fresh: i >= firstNew, name: isBlank(r[ix.assign]) ? null : String(r[ix.assign]).trim() });
    });
    closed = { total: jobs.size, new: 0, old: 0, done: 0, pending: 0 };
    for (const [k, x] of jobs) { closed[x.fresh ? "new" : "old"]++; closed[x.left ? "pending" : "done"]++; crew.add(x.name ?? NO_NAME, x.fresh, x.left, p.doneAt.get(k)); }
    closedPeople = crew.list();
  }
  return { date: p.today, open, closed, closedPeople, file: { moved: p.stats.moved, history: p.historyRows.length }, people: team.list() };
}

export const outName = (d) => `completedContract ${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()}.xlsx`;
export const newName = (d) => outName(d).replace(" ", " NewJobs ");
export const TEMPLATE_HEAD = buildHeader(TASK_COLUMNS);

/* ชีต How to fill แบบเดียวกับหน้า Draft: Column , Required , Type , Example */
const DATE_T = "Date (dd/mm/yyyy)";
const HELP = {
  [COL.key]: ["Yes", "Text", "ABC0001-2026-C001-001"],
  [COL.assign]: ["No", "Text", "Name"],
  [REASON]: ["No", "Text, the web copies it from taskList. Name and date without any text counts as no reason", null],
  [DQM]: ["No", `${DATE_T} or 0`, "02/12/2026"],
  [COL.status]: ["No", `List (${STATUS_CPA.join(", ")}). The web fills it. Blank = not done. Choose ${REAPP} or ${DONE} by hand and the web keeps it. A new Rejected Reason turns ${DONE} back. The ${SHEETS.completed} sheet has only ${DONE} or blank: choose ${DONE} when the remark is fixed. The web fills ${DONE} when the code is no longer in taskList (Completed)`, REAPP],
  [COL.submit]: ["No", `${DATE_T}, filled by hand`, "03/12/2026"],
  [COL.mail]: ["No", `${DATE_T}, filled by hand`, "03/12/2026"],
  [COL.dateAssign]: ["No", `${DATE_T}, the web fills it`, "02/12/2026"],
  [COL.job]: ["No", `List (${JOB.now}, ${JOB.old}). ${SHEETS.completed} sheet only, the web fills it: ${JOB.now} = still in taskList (Completed) with a real ${REASON}, ${JOB.old} = no longer there`, JOB.now],
  [COL.moved]: ["No", `${DATE_T}. History sheet only, the web fills it: the day this row left ${SHEETS.main}. The row moves to the ${SHEETS.completed} sheet once its code is in taskList (Completed) with a real ${REASON}`, "04/12/2026"],
  [COL.round]: ["No", "Number. History sheet only, the web fills it: 1 = first time this code left, 2 = it came back in taskList and left again on a later day", 1],
};
export const helpRows = (header) => header.map((h) => [h, ...(HELP[h] || ["No", isDateCol(h) ? DATE_T : "Text", null])]);
