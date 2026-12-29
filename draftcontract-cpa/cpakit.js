// ─────────────────────────────────────────────────────────────
// สมองของหน้า CPA Draft Contract (draftcontract-cpa/) ไม่มีหน้าจอ ไม่แตะ XLSX node ทดสอบตรงได้ (tests/cpakit.test.mjs)
//
// ‼️ ที่มา 03/12/2026 พี่ปอนด์ขอหน้าเฉพาะงานให้ทีม CPA เพราะเครื่องมือ excel-lookup ตัวเต็มตัวเลือกเยอะจนใช้ยาก
//   งานจริง: โหลด taskList.csv จาก SMT (เฉพาะงานที่อยู่ขั้น Draft Contract วันนี้) ชน Contract Code กับไฟล์ Draft Contract
//   ล่าสุดของทีม ดึง Assign , Remark CPA , Date Assign มาเติม งานที่ไม่เจอคืองานใหม่ ให้แบ่งชื่อคนเฉลี่ยแบบสุ่ม
//   ไฟล์ผลมีชีต Draft (taskList + 3 คอลัมน์) กับชีต History (แถวที่เคยอยู่ใน Draft แต่วันนี้หลุดไปขั้นอื่นแล้ว)
//   รอบถัดไปใช้ไฟล์ผลของรอบนี้เป็นไฟล์ Draft Contract ต่อ งานที่วนกลับมาหาเจอใน History ได้ชื่อคนเดิม
// ─────────────────────────────────────────────────────────────
import { normKey, isBlank } from "../src/lookupkit.js";

export const COL = { key: "Contract Code", assign: "Assign", remark: "Remark CPA", dateAssign: "Date Assign", moved: "Moved Out Date", round: "Moved Out Round", status: "Status CPA", submit: "Submit Date CPA" };
// คอลัมน์ที่ดึงจาก draftContract มาต่อท้าย taskList (Status CPA กับ Submit Date CPA เพิ่ม 04/12/2026 ไฟล์จริงมีค่าแล้ว ไม่ดึงมาจะหายรอบถัดไป)
// Remark CPA เอาออกจากทุกไฟล์ (พี่ปอนด์สั่ง 04/12/2026) งานที่ทำแล้วดูจาก Status CPA แทน ; ไฟล์รุ่นเก่าที่ยังมีคอลัมน์นี้อ่านได้แต่ไม่ส่งต่อ
export const CARRY = [COL.assign, COL.dateAssign, COL.status, COL.submit];
export const DROP = [COL.remark];
/* ชื่อเก่าของคอลัมน์ (พี่ปอนด์ 05/12/2026): ไฟล์ของทีมมี Reject reason ซึ่งคือเรื่องเดียวกับ Rejected Reason ของ taskList
   ช่องที่ว่างเติมจากคอลัมน์ชื่อเดียวกันในไฟล์เดิมก่อน แล้วค่อยชื่อเก่า ; ไฟล์ผลมีแต่ชื่อตาม taskList */
export const ALIASES = { "Rejected Reason": ["Reject reason"] };
const aliasOf = (h) => Object.keys(ALIASES).find((t) => ALIASES[t].some((a) => findCol([a], h) >= 0)) || null;
// ตัวเลือก Status CPA กำหนดตายตัว (พี่ปอนด์ 04/12/2026) เพิ่มตัวเลือกแก้ที่นี่ที่เดียว ใช้ทั้ง template และไฟล์ผลประจำวัน
export const STATUS_CPA = ["Cancel", "Done", "Reject", "Remark"]; // พี่ปอนด์ 04/12/2026 , เอา Back to Draft ออก 05/12/2026
export const DRAFT_SHEET = "Draft";
export const HISTORY_SHEET = "History";
// ชีตชื่อเหล่านี้ถือเป็นประวัติ (LOG คือชื่อที่พี่ใช้เรียกตอนคุยงาน เผื่อทีมตั้งเองในไฟล์เก่า)
const HISTORY_NAMES = ["history", "log", "ประวัติ"];

const head = (h) => String(h ?? "").replace(/[ ​-‍﻿]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
export const findCol = (header, name) => header.findIndex((h) => head(h) === head(name));
const isHistory = (s) => HISTORY_NAMES.includes(head(s.name));
const text = (v) => (isBlank(v) ? null : v);

/** sheets = [{ name, header, rows }] คืน { draft, history } ; draft = ชีตชื่อ Draft หรือชีตแรกที่ไม่ใช่ประวัติ */
export function pickSources(sheets) {
  const list = sheets.filter((s) => s && s.header && s.header.length);
  const draft = list.find((s) => head(s.name) === "draft") || list.find((s) => !isHistory(s)) || null;
  const history = list.find((s) => s !== draft && isHistory(s)) || null;
  return { draft, history };
}

function needCol(t, name, label) {
  const i = findCol(t.header, name);
  if (i < 0) throw new Error(`ไม่พบคอลัมน์ "${name}" ในไฟล์ ${label} ตรวจว่าแถวแรกเป็นหัวคอลัมน์`);
  return i;
}

/* แถวต้นทางที่ใช้เมื่อคีย์ซ้ำ: ชีต Draft มาก่อน History ; ในชีตเดียวกันแถวที่มี Assign มาก่อน ; เท่ากันเอาแถวล่างสุด (ใหม่สุด)
   ไฟล์จริง 03/12/2026 คีย์ซ้ำ 93 รหัส มี 1 รหัสที่ Assign สองแถวไม่เหมือนกัน */
function better(a, b) {
  if (!b) return true;
  if (a.rank !== b.rank) return a.rank < b.rank;
  if (a.has !== b.has) return a.has;
  return a.i > b.i;
}

/**
 * task = { header, rows } จาก taskList ; draft , history = { name, header, rows } (history อาจเป็น null)
 * คืนแผนก่อนแบ่งงาน: draftHeader draftRows status toAssign historyHeader historyRows stats names
 */
// assignBlank = แบ่งงานเดิมที่เจอแต่ Assign ว่างด้วย ค่าเริ่มต้นปิด: ประวัติว่างก็คงว่าง ให้คนเลือกชื่อเองรายแถวในเว็บ (พี่เคาะ 03/12/2026)
export function plan({ task, draft, history = null, today, assignBlank = false }) {
  const tk = needCol(task, COL.key, "taskList");
  const srcs = [draft, history].filter(Boolean).map((s, rank) => ({
    s, rank,
    key: needCol(s, COL.key, s === draft ? "Draft Contract (ชีต " + s.name + ")" : "Draft Contract (ชีต " + s.name + ")"),
    a: findCol(s.header, COL.assign), carry: CARRY.map((c) => findCol(s.header, c)),
    // ช่องของ taskList ที่ว่างแล้วเติมจากไฟล์เดิมได้: [ลำดับใน taskList, [คอลัมน์ชื่อเดียวกัน, ชื่อเก่า] ในไฟล์เดิม]
    fill: Object.keys(ALIASES).map((t) => [findCol(task.header, t), [t, ...ALIASES[t]].map((c) => findCol(s.header, c)).filter((j) => j >= 0)])
      .filter(([t, from]) => t >= 0 && from.length),
  }));

  const taskKeys = new Set();
  let blankTaskKeys = 0;
  for (const row of task.rows) {
    const k = normKey(row[tk]);
    if (k == null) blankTaskKeys++; else taskKeys.add(k);
  }

  const best = new Map();
  const seen = new Map();
  let skippedBlankDraft = 0;
  const nameCount = new Map();
  for (const src of srcs) {
    src.s.rows.forEach((row, i) => {
      const k = normKey(row[src.key]);
      const a = src.a >= 0 ? text(row[src.a]) : null;
      if (a != null) { const n = String(a).trim(); nameCount.set(n, (nameCount.get(n) || 0) + 1); }
      if (k == null) { if (src.rank === 0 && row.some((v) => !isBlank(v))) skippedBlankDraft++; return; }
      if (src.rank === 0) seen.set(k, (seen.get(k) || 0) + 1);
      if (!taskKeys.has(k)) return; // จับคู่เฉพาะรหัสที่อยู่ใน taskList (History ล้านแถวไม่ต้องเก็บคู่ทุกรหัส 05/12/2026)
      const cand = { src, row, i, rank: src.rank, has: a != null };
      if (better(cand, best.get(k))) best.set(k, cand);
    });
  }
  const dupKeys = [...seen.values()].filter((n) => n > 1).length;

  const draftHeader = [...task.header, ...CARRY];
  const base = task.header.length;
  const ix = { assign: base, dateAssign: base + 1, status: base + 2 };
  const status = [];
  const toAssign = [];
  let returned = 0; // รหัสที่เคยออกไปอยู่ History แล้ววันนี้กลับมาอยู่ใน taskList = ถูก Reject กลับมา
  const draftRows = task.rows.map((row, i) => {
    const out = [...row];
    while (out.length < task.header.length) out.push(null);
    const k = normKey(row[tk]);
    const hit = k == null ? null : best.get(k);
    if (!hit) {
      status.push("new"); toAssign.push(i);
      return [...out, ...CARRY.map(() => null)];
    }
    const g = (c) => (c >= 0 ? text(hit.row[c]) : null);
    for (const [t, from] of hit.src.fill) if (isBlank(out[t])) for (const j of from) { const v = text(hit.row[j]); if (v != null) { out[t] = v; break; } }
    const a = g(hit.src.a);
    if (hit.src.rank === 1) returned++;
    if (a == null) { status.push("noassign"); if (assignBlank) toAssign.push(i); }
    else status.push("found");
    return [...out, ...hit.src.carry.map(g)];
  });

  /* History เป็นบันทึกสะสม (พี่ปอนด์ถาม 03/12/2026 งานถูก Reject วนกลับมาได้หลายรอบ)
     ① แถวของ History เดิมเก็บครบทุกแถว แม้รหัสนั้นกลับมาอยู่ใน taskList แล้วก็ไม่ลบ
     ② แถวของ Draft เดิมที่วันนี้ไม่อยู่ใน taskList ต่อท้ายพร้อม Moved Out Date = วันนี้
     ③ Moved Out Round = ครั้งที่เท่าไรที่รหัสนี้ออกจาก Draft นับตามลำดับใน History ; 2 ขึ้นไป = เคยถูก Reject กลับมาแล้วออกอีก */
  /* ‼️ 05/12/2026 พี่ปอนด์: History ต้องตาม taskList ห้ามตั้งชื่อคอลัมน์เอง คอลัมน์ชุดเดียวกับชีต Draft ของไฟล์ผล + Moved Out Date + Moved Out Round
     รุ่นเดิมรวมหัวทุกชีต คอลัมน์เก่าอย่าง Reject reason โผล่ในไฟล์ผล ; คอลัมน์ที่ไม่ใช้ขึ้นแถบเหลืองแทน */
  const historyHeader = [];
  const addHead = (h) => { if (findCol(historyHeader, h) < 0) historyHeader.push(h); };
  const ordered = [...srcs].sort((x, y) => y.rank - x.rank); // History เดิมก่อน แล้ว Draft เดิม เรียงตามเวลา
  const dropped = (h) => findCol(DROP, h) >= 0;
  draftHeader.filter((h) => !dropped(h)).forEach(addHead);
  addHead(COL.moved);
  addHead(COL.round);
  // เรียงแบบ Template ตั้งแต่ตรงนี้ ให้ตรงกับไฟล์ที่เขียนออกไป วันถัดไป History เดิมหัวตรงกันพอดี ใช้แถวเดิมได้ไม่ต้องคัดลอก (ล้านแถว)
  const tOrder = templateOrder(historyHeader);
  historyHeader.splice(0, historyHeader.length, ...tOrder.map((i) => historyHeader[i]));
  const movedCol = findCol(historyHeader, COL.moved), roundCol = findCol(historyHeader, COL.round), hKey = findCol(historyHeader, COL.key), hStatus = findCol(historyHeader, COL.status);
  const historyRows = [];
  let moved = 0, keptHistory = 0;
  for (const src of ordered) {
    const map = src.s.header.map((h) => findCol(historyHeader, h));
    // ชื่อเก่าเติมช่องชื่อใหม่ที่ว่าง (ไฟล์ที่มีแต่ชื่อเก่าก็ได้ค่ามาครบ)
    const alias = src.s.header.map((h, c) => [c, map[c] < 0 && aliasOf(h) ? findCol(historyHeader, aliasOf(h)) : -1]).filter(([, j]) => j >= 0);
    // History เดิมที่คอลัมน์เรียงตรงกันอยู่แล้ว ใช้แถวเดิมเลย ไม่สร้างสำเนา (ล้านแถวคือหลายร้อย MB 05/12/2026)
    // แก้แค่ช่อง Moved Out Round ซึ่งคำนวณใหม่ทุกรอบ ; ช่องที่ไม่มีในแถวอ่านได้ undefined ทุกที่ถือเป็นว่าง
    const same = src.rank === 1 && map.every((j, c) => j === c);
    for (const row of src.s.rows) {
      const k = normKey(row[src.key]);
      if (k == null) continue;
      if (src.rank === 0 && taskKeys.has(k)) continue;
      if (same) { historyRows.push(row); keptHistory++; continue; }
      const out = new Array(historyHeader.length).fill(null);
      map.forEach((j, c) => { if (j >= 0) out[j] = row[c] ?? null; });
      for (const [c, j] of alias) if (isBlank(out[j]) && !isBlank(row[c])) out[j] = row[c];
      if (src.rank === 0) {
        out[movedCol] = today; moved++;
        // หลุดจากกล่องแล้วเปลี่ยนเฉพาะ Remark เป็น Done อย่างอื่นคงเดิม รวมช่องว่าง (พี่ปอนด์สั่ง 30/12/2026)
        if (hStatus >= 0 && String(out[hStatus] ?? "").trim().toLowerCase() === "remark") out[hStatus] = "Done";
      } else keptHistory++;
      historyRows.push(out);
    }
  }
  /* ‼️ 05/12/2026 พี่ปอนด์เคาะ หลังเจอไฟล์ตั้งต้นของทีมมีรหัสซ้ำ 93 รหัส (51 ซ้ำทุกช่อง) ไม่อยู่ใน taskList
     ย้ายไป History ทั้งคู่วันเดียวกัน แล้วขึ้นรอบ 1 กับ 2 เหมือนออกไปสองรอบ
     ① แถวรหัสเดียวกันที่ทุกช่องเหมือนกัน (ไม่นับ Moved Out Round) เหลือแถวแรกแถวเดียว
     ② Moved Out Round นับตามวันที่ย้ายออก วันเดียวกัน = รอบเดียวกัน ; กลับเข้ามาแล้วออกอีกวัน = แถวใหม่รอบถัดไป
     เทียบทุกช่องเฉพาะรหัสที่มีมากกว่าหนึ่งแถว History ล้านแถวที่ไม่ซ้ำไม่ต้องสร้างลายเซ็นทุกแถว */
  const nKey = new Map();
  for (const r of historyRows) { const k = normKey(r[hKey]); nKey.set(k, (nKey.get(k) || 0) + 1); }
  const cellSig = (v) => (v instanceof Date ? "d" + v.getTime() : isBlank(v) ? "" : typeof v + ":" + String(v));
  const rowSig = (r) => historyHeader.map((_, c) => (c === roundCol ? "" : cellSig(r[c]))).join("\u0001");
  const sigs = new Map();
  let w = 0, dupHistory = 0;
  for (const r of historyRows) {
    const k = normKey(r[hKey]);
    if (nKey.get(k) > 1) {
      const s = rowSig(r);
      let set = sigs.get(k);
      if (!set) sigs.set(k, (set = new Set()));
      if (set.has(s)) { dupHistory++; continue; }
      set.add(s);
    }
    historyRows[w++] = r;
  }
  historyRows.length = w;
  const p2 = (n) => String(n).padStart(2, "0");
  const dayKey = (v) => (v instanceof Date ? `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())}` : isBlank(v) ? "" : String(v).trim());
  const rounds = new Map(); // รหัส -> วันที่ย้ายออก (สตริงเดียวเมื่อออกรอบเดียว ประหยัดหน่วยความจำ) หรือรายการวันตามลำดับที่เจอ
  for (const r of historyRows) {
    const k = normKey(r[hKey]), d = dayKey(r[movedCol]);
    const s = rounds.get(k);
    let n = 1;
    if (s === undefined) rounds.set(k, d);
    else if (typeof s === "string") { if (s !== d) { rounds.set(k, [s, d]); n = 2; } }
    else { let i = s.indexOf(d); if (i < 0) { s.push(d); i = s.length - 1; } n = i + 1; }
    r[roundCol] = n;
  }

  const names = [...nameCount].map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "th"));
  const count = (s) => status.filter((x) => x === s).length;
  return {
    draftHeader, draftRows, status, toAssign, historyHeader, historyRows, names, today, ix,
    stats: { task: task.rows.length, found: count("found"), noassign: count("noassign"), new: count("new"),
      moved, keptHistory, returned, dupKeys, blankTaskKeys, skippedBlankDraft, dupHistory },
  };
}

/** สุ่มแบบกำหนด seed ได้ (mulberry32) กดสุ่มใหม่ = seed ใหม่ ; seed เดิมได้ผลเดิม */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** แบ่งแถว toAssign ให้คนเฉลี่ยห่างกันไม่เกิน 1 สุ่มทั้งลำดับแถวและลำดับคน คืน { rows, perPerson, byRow } ไม่แก้ plan เดิม */
export function assign(p, people, seed) {
  const names = [];
  for (const n of people || []) { const t = String(n ?? "").trim(); if (t && !names.includes(t)) names.push(t); }
  const rows = p.draftRows.map((r) => [...r]);
  const perPerson = {};
  const byRow = {};
  if (!names.length || !p.toAssign.length) return { rows, perPerson, byRow };
  const rand = rng(seed);
  const who = shuffle(names, rand);
  // วนชื่อต่อเนื่องจากงานใหม่ไปงานเก่า: แต่ละกลุ่มได้คนละเท่า ๆ กัน และรวมกันก็ห่างไม่เกิน 1 (พี่ปอนด์ 04/12/2026 งานเก่ามี 5 คน 5 ก็คนละ 1)
  const order = [...shuffle(p.toAssign.filter((i) => p.status[i] === "new"), rand), ...shuffle(p.toAssign.filter((i) => p.status[i] !== "new"), rand)];
  const { ix } = p;
  order.forEach((ri, n) => {
    const name = who[n % who.length];
    rows[ri][ix.assign] = name;
    rows[ri][ix.dateAssign] = p.today; // Status CPA ไม่แตะ งานเก่าที่มีสถานะอยู่แล้วต้องไม่หาย (งานใหม่ว่างอยู่แล้ว)
    perPerson[name] = (perPerson[name] || 0) + 1;
    byRow[ri] = name;
  });
  return { rows, perPerson, byRow };
}

/** แก้ชื่อคนรายแถวจากหน้าเว็บ overrides = { ลำดับแถว: ชื่อ หรือ "" } ชื่อ = ได้ Assign และ Date Assign วันนี้ Status CPA ไม่แตะ ;
 *  "" = ว่างทั้ง Assign และ Date Assign ; คืนผลใหม่ ไม่แก้ผลเดิม */
export function override(p, res, overrides) {
  const rows = res.rows.map((r) => [...r]);
  const { ix } = p;
  for (const [k, v] of Object.entries(overrides || {})) {
    const ri = Number(k);
    if (!rows[ri]) continue;
    const name = String(v ?? "").trim();
    if (rows[ri][ix.assign] === (name || null)) continue;
    rows[ri][ix.assign] = name || null;
    rows[ri][ix.dateAssign] = name ? p.today : null;
  }
  const perPerson = {};
  const touched = new Set([...p.toAssign, ...Object.keys(overrides || {}).map(Number)]);
  for (const ri of touched) { const n = rows[ri] && rows[ri][ix.assign]; if (n) perPerson[n] = (perPerson[n] || 0) + 1; }
  return { rows, perPerson };
}

/* ชีต Summary (พี่ปอนด์ขอ 03/12/2026 วาดในกระดาษ): งานที่ Status CPA ยังว่าง = ยังไม่ทำ แยกตามคนรับ แล้วแยกตาม Submit Date to Draft
   (เดิมดู Remark CPA ว่าง พี่ปอนด์สั่งเอา Remark CPA ออก 04/12/2026) */
export const SUMMARY_DATE = "Submit Date to Draft";
export const PENDING_HEAD = "ยังไม่ทำ (Status CPA ว่าง)";
const NO_DATE = "(ไม่มีวันที่)";
const NO_ONE = "(ยังไม่มีคนรับ)";
export function summary(p, rows) {
  return tally(p.draftHeader, rows, SUMMARY_DATE, false, `ไม่พบคอลัมน์ "${SUMMARY_DATE}" ใน taskList จึงทำชีต ${SUMMARY_SHEETS.pending} ไม่ได้`);
}
/* ชีตสรุปที่สองจาก History (พี่ปอนด์ 05/12/2026): งานที่ทำแล้ว = Status CPA มีค่า แยกคนแล้วแยกตาม Submit Date CPA */
export const DONE_HEAD = "ทำแล้ว (Status CPA มีค่า)";
// ‼️ 05/12/2026 พี่ปอนด์ขอชื่อติดกันไม่เว้นวรรค ทั้ง Template และไฟล์ผล
export const SUMMARY_SHEETS = { pending: "SummaryDraft", done: "SummaryHistory" }; // ชื่อชีตที่บอกว่าสรุปอะไร (พี่ปอนด์ให้ฟ้าตั้ง 05/12/2026)
export function summaryDone(p) {
  return tally(p.historyHeader, p.historyRows, COL.submit, true, `ไม่พบคอลัมน์ "${COL.submit}" ใน History จึงทำชีต ${SUMMARY_SHEETS.done} ไม่ได้`);
}
export function tally(H, rows, dateName, done, missMsg) { // หน้า Completed ใช้ด้วย
  const dc = findCol(H, dateName);
  if (dc < 0) throw new Error(missMsg);
  const ac = findCol(H, COL.assign), rc = findCol(H, COL.status);
  if (done && rc < 0) throw new Error(missMsg);
  const by = new Map();
  for (const r of rows) {
    if (rc >= 0 && isBlank(r[rc]) === done) continue; // ค้าง = เอาแถวที่ว่าง , ทำแล้ว = เอาแถวที่มีค่า
    const who = ac >= 0 && !isBlank(r[ac]) ? String(r[ac]).trim() : NO_ONE;
    const v = r[dc];
    const day = v instanceof Date && !Number.isNaN(v.getTime()) ? new Date(v.getFullYear(), v.getMonth(), v.getDate()) : (isBlank(v) ? null : v);
    const key = day instanceof Date ? "d" + day.getTime() : day == null ? "~" : "s" + String(day);
    if (!by.has(who)) by.set(who, new Map());
    const m = by.get(who);
    const cur = m.get(key) || { day, n: 0 };
    cur.n++;
    m.set(key, cur);
  }
  const people = [...by].map(([who, m]) => ({ who, m, n: [...m.values()].reduce((a, x) => a + x.n, 0) }))
    .sort((a, b) => (a.who === NO_ONE) - (b.who === NO_ONE) || b.n - a.n || a.who.localeCompare(b.who, "th"));
  const out = [], boldRows = [];
  let total = 0;
  for (const p1 of people) {
    boldRows.push(out.length);
    out.push([p1.who, p1.n]);
    total += p1.n;
    const days = [...p1.m.values()].sort((a, b) => {
      const ka = a.day instanceof Date ? 0 : a.day == null ? 2 : 1, kb = b.day instanceof Date ? 0 : b.day == null ? 2 : 1;
      return ka - kb || (ka === 0 ? a.day - b.day : String(a.day ?? "").localeCompare(String(b.day ?? "")));
    });
    for (const x of days) out.push([x.day == null ? NO_DATE : x.day, x.n]);
  }
  boldRows.push(out.length);
  out.push(["รวม", total]);
  return { header: ["Assign / " + dateName, done ? DONE_HEAD : PENDING_HEAD], rows: out, boldRows };
}

/* ตรวจไฟล์ก่อนชน (พี่ปอนด์ 04/12/2026 แบบ PV Desk): ผิดแม้แถวเดียว ตีกลับทั้งไฟล์ ไม่ชน ไม่ให้โหลดผล
   ตรวจเฉพาะจุดที่ทำให้ผลผิดจริง ไฟล์จริงของทีมมีข้อความในช่องวันที่ เช่น Backlog ใน Date Assign จึงไม่บังคับช่องที่ระบบแค่ส่งต่อ
   col = ชื่อคอลัมน์ , haveCol = ต้องมีคอลัมน์ , need = ต้องมีค่า , unique = ห้ามซ้ำ , date = เป็นวันที่หรือว่าง , note = กติกาที่เขียนในชีตกติกา */
// กติกาไฟล์ (พี่ปอนด์ 04/12/2026): บังคับกรอกแค่ Contract Code , draftContract ต้องมีคอลัมน์ Assign Date Assign (ค่าว่างได้)
// type กับ ex ใช้ทำชีต How to fill แบบ Template ของ PV Desk (Column, Required, Type, Example) ข้อความในชีตเป็นอังกฤษตามแบบนั้น
const DATE_T = "Date (dd/mm/yyyy)";
// คอลัมน์ของ taskList ที่โหลดจาก SMT ตามลำดับในไฟล์จริง (เทียบหัวไฟล์จริง 04/12/2026) ใช้ทำ Template ให้หน้าตาเหมือนไฟล์ผล
export const TASK_COLUMNS = ["Contract Code", "Location Id", "Old Location Id", "Start Date", "End Date", "Created Date", "Subcontractor",
  "Mentor", "ContractDocument", "Head DQM Date", "Remark", "Cancelled Reason", "Submit Date from SAR to Waiting Review Legal SMT",
  "Submit Date to Draft", "Submit Date from SAR to Waiting Review Completed Contract", "Rejected Date", "Rejected By", "Rejected Reason"];
// Head DQM Date ในไฟล์จริงมีค่าที่ไม่ใช่วันที่ปนเยอะ จึงไม่บอกเป็น Date
const TASK_DATES = new Set(["Start Date", "End Date", "Created Date", "Submit Date from SAR to Waiting Review Legal SMT", "Submit Date to Draft",
  "Submit Date from SAR to Waiting Review Completed Contract", "Rejected Date"]);
export const RULES = {
  task: [
    { col: COL.key, haveCol: true, need: true, unique: true, type: "Text", ex: "ABC0001-2026-C001-001" },
    { col: SUMMARY_DATE, date: true, type: DATE_T, ex: "02/12/2026" }, // ใช้ทำชีต Summary ไม่มีคอลัมน์นี้ไฟล์ผลไม่มีชีต Summary
  ],
  draft: [
    { col: COL.key, haveCol: true, need: true, type: "Text", ex: "ABC0001-2026-C001-001" },
    { col: COL.assign, haveCol: true, type: "Text", ex: "Name" },
    { col: COL.dateAssign, haveCol: true, type: DATE_T, ex: "02/12/2026" },
    // พี่ปอนด์ 04/12/2026: Status CPA กับ Submit Date CPA กรอกคู่กันเสมอ มีช่องเดียวตีกลับ , Submit Date CPA ต้องเป็นวันที่
    { col: COL.status, pair: COL.submit, type: `List (${STATUS_CPA.join(", ")}), fill with ${COL.submit}`, ex: "Done" },
    { col: COL.submit, date: true, dateMsg: `${COL.submit} ต้องเป็นวันที่ (dd/mm/yyyy) หรือเว้นว่าง`, type: `${DATE_T}, fill with ${COL.status}`, ex: "03/12/2026" },
  ],
};

/** checkFile(kind, header, rows, rowNos) คืน { missing: [ชื่อคอลัมน์ที่ขาด], errors: [{row, col, value, msg}], byRow: Map(แถว Excel -> ข้อความ) }
 *  rowNos = เลขแถวใน Excel ของแต่ละแถว (แถวว่างทั้งแถวถูกตัดไปตอนอ่าน) ไม่ส่งมา = ลำดับ + 2 */
export function checkFile(kind, header, rows, rowNos = null) {
  const rules = RULES[kind] || [];
  const missing = rules.filter((r) => r.haveCol && findCol(header, r.col) < 0).map((r) => r.col);
  // คอลัมน์คู่ (Status CPA กับ Submit Date CPA) มีคอลัมน์หนึ่งต้องมีอีกคอลัมน์ ไม่งั้นค่าที่อยู่ในคอลัมน์ชื่อไม่ตรงหายเงียบ (พี่ปอนด์เจอ 04/12/2026)
  for (const r of rules.filter((x) => x.pair)) {
    const a = findCol(header, r.col) >= 0, b = findCol(header, r.pair) >= 0;
    if (a && !b) missing.push(r.pair);
    if (b && !a) missing.push(r.col);
  }
  const errors = [];
  if (!missing.length) {
    for (const r of rules) {
      const c = findCol(header, r.col);
      if (c < 0) continue;
      const first = new Map();
      rows.forEach((row, i) => {
        const at = rowNos ? rowNos[i] : i + 2;
        const v = row[c];
        if (isBlank(v)) { if (r.need) errors.push({ row: at, col: r.col, value: "", msg: `${r.col} ว่าง ต้องมีค่า` }); return; }
        if (r.unique) {
          const k = normKey(v);
          if (first.has(k)) errors.push({ row: at, col: r.col, value: String(v), msg: `${r.col} ซ้ำกับแถว ${first.get(k)}` });
          else first.set(k, at);
        }
        if (r.date && !(v instanceof Date && !Number.isNaN(v.getTime())))
          errors.push({ row: at, col: r.col, value: String(v), msg: r.dateMsg || `${r.col} ต้องเป็นวันที่ เช่น 2026-12-02 หรือเว้นว่าง` });
      });
    }
    for (const r of rules.filter((x) => x.pair)) {
      const a = findCol(header, r.col), b = findCol(header, r.pair);
      if (a < 0 || b < 0) continue; // ไฟล์รุ่นเก่าไม่มีสองคอลัมน์นี้ ไม่ตรวจคู่
      rows.forEach((row, i) => {
        if (isBlank(row[a]) === isBlank(row[b])) return;
        const at = rowNos ? rowNos[i] : i + 2;
        errors.push({ row: at, col: isBlank(row[a]) ? r.col : r.pair, value: "", msg: `${r.col} กับ ${r.pair} ต้องกรอกทั้งคู่ หรือเว้นว่างทั้งคู่` });
      });
    }
  }
  errors.sort((a, b) => a.row - b.row);
  const byRow = new Map();
  for (const e of errors) byRow.set(e.row, byRow.has(e.row) ? `${byRow.get(e.row)}, ${e.msg}` : e.msg);
  return { missing, errors, byRow };
}

/** ชีต How to fill ของ template และไฟล์ Error แบบ PV Desk: Column , Required (Yes = ต้องกรอก) , Type , Example
 *  ส่ง header มา = ไล่ทุกคอลัมน์ตามหัวนั้น (template) คอลัมน์ที่ไม่มีกติกาเป็น No และเดาชนิดจากชื่อ */
/* คำอธิบายสองคอลัมน์ท้ายชีต History ต่อท้ายชีต How to fill ของไฟล์ผลและ Template
   พี่ปอนด์ 05/12/2026 สับสนว่าเลข 1 กับ 2 คืออะไร ; ภาษาอังกฤษตามแบบชีต PV Desk */
export const HISTORY_HELP = [
  [COL.moved, "No", "Date (dd/mm/yyyy). History sheet only, the web fills it: the day this row left Draft", "04/12/2026"],
  [COL.round, "No", "Number. History sheet only, the web fills it: 1 = first time this code left Draft. " +
    "2 = it came back in taskList and left again on a later day. Rows that left on the same day share the same round. " +
    "Rows identical in every column are kept once", 1],
];
export function rulesSheet(kind, header = null) {
  const rules = RULES[kind] || [];
  const row = (r) => [r.col, r.need ? "Yes" : "No", r.type, r.ex ?? null];
  if (!header) return [["Column", "Required", "Type", "Example"], ...rules.map(row)];
  return [["Column", "Required", "Type", "Example"], ...header.map((h) => {
    const r = [...RULES.draft, ...RULES.task].find((x) => x.col === h);
    return r ? row(r) : [h, "No", TASK_DATES.has(h) ? DATE_T : "Text", null];
  })];
}

const pad2 = (n) => String(n).padStart(2, "0");
/** ชื่อไฟล์ผล ห้ามมี / ในชื่อไฟล์ จึงใช้ขีดแทน */
export const outName = (d) => `draftContract ${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}.xlsx`;

/* ข้อมูลรูปสรุปของวัน (พี่ปอนด์ขอ 04/12/2026 เก็บรูปวันที่ชนไฟล์) ตัวเลขชุดเดียวกับการ์ดบนหน้าเว็บ
   people = คนที่มีชื่อใน Assign ของไฟล์ผล: งานใหม่วันนี้ , งานทั้งหมด , ยังไม่ทำ (Status CPA ว่าง) */
/* names = รายชื่อในขั้นแบ่งงาน (ไม่บังคับ) คนในรายชื่อที่ไม่มีงานเลยขึ้นเป็นแถวศูนย์ท้ายตาราง
   พี่ปอนด์ 04/12/2026 "งานรายคนควรขึ้น 10" รายชื่อ 10 คน แต่คน 0 งานหายจากงานรายคน */
export function dayReport(p, rows, names = []) {
  const { ix } = p;
  const blank = (v) => v == null || String(v).trim() === "";
  const pending = rows.filter((r) => blank(r[ix.status])).length;
  // งานค้างแยกวันส่ง Draft ต่อคน (ฟ้าเสนอ 04/12/2026): หน้าเว็บกดชื่อกางดู รูปบอกแค่ค้างเก่าสุด รายละเอียดเต็มอยู่ใน PivotTable
  const dc = findCol(p.draftHeader, SUMMARY_DATE);
  const dayOf = (v) => (v instanceof Date && !Number.isNaN(v.getTime()) ? new Date(v.getFullYear(), v.getMonth(), v.getDate()) : null);
  const per = new Map();
  rows.forEach((r, i) => {
    if (blank(r[ix.assign])) return;
    const name = String(r[ix.assign]).trim();
    const o = per.get(name) || { name, new: 0, total: 0, pending: 0, byDay: new Map() };
    o.total++;
    if (p.status[i] === "new") o.new++;
    if (blank(r[ix.status])) {
      o.pending++;
      const day = dc >= 0 ? dayOf(r[dc]) : null;
      const k = day ? day.getTime() : Infinity;
      const x = o.byDay.get(k) || { day, n: 0 };
      x.n++;
      o.byDay.set(k, x);
    }
    per.set(name, o);
  });
  for (const n of names) {
    const name = n == null ? "" : String(n).trim();
    if (name && !per.has(name)) per.set(name, { name, new: 0, total: 0, pending: 0, byDay: new Map() });
  }
  for (const o of per.values()) {
    o.days = [...o.byDay].sort((a, b) => a[0] - b[0]).map(([, x]) => x);
    o.oldest = o.days.length && o.days[0].day ? o.days[0].day : null;
    delete o.byDay;
  }
  return {
    date: p.today,
    cards: { task: p.stats.task, new: p.stats.new, old: p.stats.found + p.stats.noassign, done: rows.length - pending, pending },
    history: p.historyRows.length,
    people: [...per.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "th")),
  };
}

/* ลำดับคอลัมน์แบบ Template (พี่ปอนด์ 04/12/2026): Contract Code กับ 5 คอลัมน์ของทีมนำหน้า แล้วต่อคอลัมน์ที่เหลือตามลำดับเดิม
   Moved Out Date กับ Moved Out Round อยู่ท้ายสุดเสมอ ; คืนลำดับเลขคอลัมน์เดิม ใช้ตอนเขียนไฟล์ ตัวอ่านหาคอลัมน์ตามชื่อจึงไม่กระทบ */
/* ลำดับคอลัมน์ของไฟล์ผลและ Template (พี่ปอนด์สั่ง 05/12/2026): หกคอลัมน์นี้นำหน้า ต่อคอลัมน์อื่นตามลำดับเดิม Date Assign ท้ายสุด
   History มี Moved Out Date กับ Moved Out Round ต่อหลัง Date Assign อีกที ; ตัวอ่านหาคอลัมน์ตามชื่อ ลำดับไม่มีผลกับการชน */
export const FRONT_COLUMNS = [COL.key, COL.assign, "Submit Date to Draft", "Rejected Reason", COL.status, COL.submit];
export const TEMPLATE_HEAD = [...FRONT_COLUMNS, ...TASK_COLUMNS.filter((c) => !FRONT_COLUMNS.includes(c)), COL.dateAssign];
export function templateOrder(header) {
  const first = FRONT_COLUMNS.map((c) => findCol(header, c)).filter((i) => i >= 0);
  const last = [COL.dateAssign, COL.moved, COL.round].map((c) => findCol(header, c)).filter((i) => i >= 0);
  const taken = new Set([...first, ...last]);
  return [...first, ...header.map((_, i) => i).filter((i) => !taken.has(i)), ...last];
}
export const reorder = (header, rows, order) => ({ header: order.map((i) => header[i]), rows: rows.map((r) => order.map((i) => (r[i] === undefined ? null : r[i]))) });

/* ปี พ.ศ. ในไฟล์ (พี่ปอนด์สั่ง 04/12/2026): taskList จาก SMT เขียนวันที่เป็น 2569-12-02 ทั้งไฟล์ ทีมกำลังให้ SMT แก้เป็น ค.ศ.
   ปีเกิน 2400 = พ.ศ. ลบ 543 ; ปี ค.ศ. คงเดิม รุ่นหน้าที่เป็น ค.ศ. จึงใช้ได้เลย
   ‼️ ข้อความต้องลบปีก่อนสร้างวันที่ 2567-02-29 ถ้าสร้างเป็นปี 2567 ก่อน JS เลื่อนไป 1 มี.ค. เพราะ ค.ศ. 2567 ไม่ใช่ปีอธิกสุรทิน */
const BE_FROM = 2400, BE = 543;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** ข้อความ yyyy-mm-dd เป็นวันที่เที่ยงคืนเวลาท้องถิ่น ปี พ.ศ. แปลงเป็น ค.ศ. ; ไม่ใช่รูปนี้หรือวันไม่มีจริง = null */
export function isoDate(text) {
  const m = ISO_DAY.exec(String(text ?? "").trim());
  if (!m) return null;
  let y = +m[1];
  const mo = +m[2], dd = +m[3];
  if (y > BE_FROM) y -= BE;
  const v = new Date(y, mo - 1, dd);
  return v.getFullYear() === y && v.getMonth() === mo - 1 && v.getDate() === dd ? v : null;
}
/** วันที่ที่อ่านจาก xlsx ปีเกิน 2400 ลบ 543 เวลาคงเดิม ค่าอื่นคืนตามเดิม */
export function ceDate(v) {
  if (!(v instanceof Date) || Number.isNaN(v.getTime()) || v.getFullYear() <= BE_FROM) return v;
  const out = new Date(v.getTime());
  out.setFullYear(v.getFullYear() - BE, v.getMonth(), v.getDate());
  return out;
}

/** คอลัมน์ของ draftContract ที่ไม่ติดไปชีต Draft ของไฟล์ผล (ไม่อยู่ใน taskList และไม่ใช่คอลัมน์ของทีม) เรียงตามไฟล์ หัวว่างไม่นับ
 *  พี่ปอนด์ 05/12/2026: ไม่ตีกลับ ไม่เอามาชน แต่ขึ้นแถบเหลืองบอก คนใช้จะได้รู้ว่าข้อมูลคอลัมน์นั้นไม่ไปต่อ ไม่ใช่หายเงียบ */
export function unusedColumns(p, header, ...more) {
  const seen = new Set(), out = [];
  for (const h of [header, ...more].flatMap((x) => x || [])) {
    if (isBlank(h) || findCol(p.draftHeader, h) >= 0 || findCol(p.historyHeader || [], h) >= 0) continue;
    if (aliasOf(h) && findCol(p.draftHeader, aliasOf(h)) >= 0) continue;   // ชื่อเก่าที่เอาไปเติมแล้ว ไม่นับว่าไม่ได้ใช้
    const t = String(h).trim();
    if (!seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); }
  }
  return out;
}
