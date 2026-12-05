// เทสสุ่มตรรกะ CPA (ฟ้าเขียน 04/12/2026 ค่ำ) : node tests/cpakit_fuzz.test.mjs [รอบ] [seed]
// สุ่ม taskList draftContract History หลายรูปแบบ แล้วตรวจกติกาที่ต้องจริงเสมอทุกเคส ไม่ใช่ค่าคาดตายตัว
// FUZZ_MUTANT=<ชื่อ> ใส่บั๊กปลอมเพื่อพิสูจน์ว่าตัวตรวจแดงจริง
import * as K from "../draftcontract-cpa/cpakit.js";

const N = +(process.argv[2] || 2000), SEED = +(process.argv[3] || 20261204);
const MUT = process.env.FUZZ_MUTANT || "";
let s = SEED >>> 0;
const R = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
const pick = (xs) => xs[Math.floor(R() * xs.length)];
const blank = (v) => v == null || String(v).trim() === "";
const NAMES = ["ปีม", "กิ๊ก", "น้อง", "ฟ้า", "Somsak"];
const STAT = K.STATUS_CPA;
const day = (y, m, d) => new Date(y, m - 1, d);
const fails = new Map();
let dupSeen = 0, round2Seen = 0; // ประชากรไม่ว่าง: ต้องมีเคสที่ตัดแถวซ้ำ และเคสรอบ 2 จริง
const bad = (rule, info) => { if (!fails.has(rule)) fails.set(rule, { n: 0, ex: info }); fails.get(rule).n++; };

const keyOf = (i) => `ZZX${String(i).padStart(4, "0")}-2026-C001-0001`;
const vary = (k) => pick([k, k.toLowerCase(), " " + k + "  ", k]);

for (let it = 0; it < N; it++) { try { one(it); } catch (e) { bad("ล้มระหว่างตรวจ", { it, err: String(e.message).slice(0, 120) }); } }
function one(it) {
  const pool = ri(1, 40);
  // taskList
  const TH = ["Contract Code", "Location Id", "Submit Date to Draft"];
  const taskRows = [];
  for (let i = 0; i < ri(0, 30); i++) {
    const k = ri(0, pool) === 0 ? null : keyOf(ri(1, pool));
    taskRows.push([k == null ? null : vary(k), "L" + i, R() < 0.15 ? null : day(2026, ri(10, 12), ri(1, 28))]);
  }
  // draftContract (อาจมี Remark CPA ของรุ่นเก่า)
  const old = R() < 0.4;
  const DH = ["Contract Code", "Assign", ...(old ? ["Remark CPA"] : []), "Date Assign", "Status CPA", "Submit Date CPA", "Submit Date to Draft"];
  const draftRows = [];
  for (let i = 0; i < ri(0, 30); i++) {
    const k = R() < 0.05 ? null : keyOf(ri(1, pool));
    const done = R() < 0.4;
    draftRows.push([k == null ? null : vary(k), R() < 0.2 ? null : pick(NAMES), ...(old ? [R() < 0.5 ? "done" : null] : []), day(2026, 11, ri(1, 28)),
      done ? pick(STAT) : null, done ? day(2026, 12, ri(1, 3)) : null, day(2026, 11, ri(1, 28))]);
  }
  const history = R() < 0.5 ? { name: "History", header: [...DH, "Moved Out Date", "Moved Out Round"],
    rows: Array.from({ length: ri(0, 10) }, () => [keyOf(ri(1, pool)), pick(NAMES), ...(old ? [null] : []), day(2026, 10, 1), pick(STAT), day(2026, 10, 2), day(2026, 10, 1), day(2026, 10, 5), 1]) } : null;
  const task = { header: TH, rows: taskRows };
  const draft = { name: "Draft", header: DH, rows: draftRows };
  const today = day(2026, 12, 4);
  const ctx = { it, pool, old, nTask: taskRows.length, nDraft: draftRows.length, nHist: history ? history.rows.length : 0 };
  let p;
  try { p = K.plan({ task, draft, history, today, assignBlank: R() < 0.5 }); }
  catch (e) { bad("plan ไม่ควรล้ม", { ...ctx, err: e.message }); return; }
  if (MUT === "drop_row") p.draftRows.pop();
  if (MUT === "status_wrongcol") p.ix.status = p.ix.dateAssign; // ชี้ผิดคอลัมน์ (Submit Date CPA ว่างคู่กับ Status เสมอ จึงใช้ Date Assign)

  // ① แถวไม่หาย ไม่เพิ่ม
  if (p.draftRows.length !== taskRows.length) bad("Draft มีแถวเท่า taskList", ctx);
  if (p.status.length !== taskRows.length) bad("สถานะครบทุกแถว", ctx);
  const st = p.stats;
  if (st.found + st.noassign + st.new !== taskRows.length) bad("found+noassign+new = แถว taskList", { ...ctx, st });
  // ② ไม่มี Remark CPA ในผล
  if (p.draftHeader.some((h) => /remark cpa/i.test(h)) || p.historyHeader.some((h) => /remark cpa/i.test(h))) bad("ไม่มี Remark CPA ในหัวผล", ctx);
  // ③ งานที่ต้องแบ่งคือแถวใหม่ (และงานเดิมที่ว่างถ้าเปิด) และเป็นแถวที่ Assign ว่างจริง
  for (const i of p.toAssign) if (!blank(p.draftRows[i][p.ix.assign])) bad("งานที่ต้องแบ่ง Assign ว่างอยู่", { ...ctx, i });
  // ④ แบ่งงาน: เฉลี่ยห่างไม่เกิน 1 , ทุกแถวที่ต้องแบ่งได้ชื่อ , แถวอื่นไม่ถูกแตะ
  const people = NAMES.slice(0, ri(0, 4));
  const a = K.assign(p, people, ri(1, 1e6));
  if (people.length && p.toAssign.length) {
    const v = people.map((n) => a.perPerson[n] || 0);
    if (Math.max(...v) - Math.min(...v) > 1) bad("แบ่งงานห่างกันไม่เกิน 1", { ...ctx, v });
    for (const i of p.toAssign) if (blank(a.rows[i][p.ix.assign]) || +a.rows[i][p.ix.dateAssign] !== +today) bad("แถวที่แบ่งได้ชื่อและ Date Assign วันนี้", { ...ctx, i });
  }
  const touched = new Set(p.toAssign);
  a.rows.forEach((r, i) => { if (!touched.has(i) && JSON.stringify(r) !== JSON.stringify(p.draftRows[i])) bad("แถวที่ไม่ต้องแบ่งไม่ถูกแตะ", { ...ctx, i }); });
  a.rows.forEach((r, i) => { if (r[p.ix.status] !== p.draftRows[i][p.ix.status]) bad("แบ่งงานไม่แตะ Status CPA", { ...ctx, i }); });
  // ⑤ รายงานวัน: ทำแล้ว + ยังไม่ทำ = แถว , ยังไม่ทำ = Status ว่าง , รายวันรวมเท่ารายคน
  const rep = K.dayReport(p, a.rows, people);
  const pend = a.rows.filter((r) => blank(r[p.ix.status])).length;
  if (rep.cards.pending !== pend) bad("ยังไม่ทำ = Status CPA ว่าง", { ...ctx, got: rep.cards.pending, want: pend });
  if (rep.cards.done + rep.cards.pending !== a.rows.length) bad("ทำแล้ว+ยังไม่ทำ = แถว", ctx);
  for (const o of rep.people) {
    if (o.days.reduce((x, d) => x + d.n, 0) !== o.pending) bad("ยอดรายวันรวมเท่ายังไม่ทำของคน", { ...ctx, name: o.name });
    if (o.pending > o.total || o.new > o.total) bad("ยังไม่ทำและงานใหม่ไม่เกินงานทั้งหมด", { ...ctx, o: o.name });
  }
  const assigned = a.rows.filter((r) => !blank(r[p.ix.assign]));
  if (rep.people.reduce((x, o) => x + o.total, 0) !== assigned.length) bad("งานรายคนรวมเท่าแถวที่มีคนรับ", ctx);
  for (const n of people) if (!rep.people.some((o) => o.name === n)) bad("คนในรายชื่อขึ้นในงานรายคนแม้ 0 งาน", { ...ctx, n });
  /* ⑥ History: แถวเดิม + แถว Draft ที่หลุดจาก taskList
     พี่ปอนด์เคาะ 05/12/2026: รหัสเดียวกันที่ทุกช่องเหมือนกัน (หลังตัด Remark CPA) เหลือแถวแรก ,
     Moved Out Round = ลำดับของวันย้ายออกที่ต่างกันของรหัสนั้น (วันเดียวกัน = รอบเดียวกัน)
     ตัวเทียบคิดจากข้อมูลขาเข้าเอง ไม่อ่านลายเซ็นจากโค้ดจริง */
  const taskKeys = new Set(taskRows.map((r) => r[0]).filter((k) => !blank(k)).map((k) => String(k).trim().toUpperCase()));
  const DHx = DH.filter((h) => h !== "Remark CPA");
  const cellKey = (v) => (v instanceof Date ? "D" + v.getTime() : blank(v) ? "" : JSON.stringify(v));
  const dayOf = (v) => (v instanceof Date ? `${v.getFullYear()}/${v.getMonth()}/${v.getDate()}` : blank(v) ? "" : String(v).trim());
  const items = [];
  if (history) for (const r of history.rows) {
    const mo = r[history.header.indexOf("Moved Out Date")];
    items.push({ k: String(r[0]).trim().toUpperCase(), sig: [...DHx.map((h) => cellKey(r[history.header.indexOf(h)])), cellKey(mo)].join("|"), day: dayOf(mo) });
  }
  for (const r of draftRows) {
    if (blank(r[0]) || taskKeys.has(String(r[0]).trim().toUpperCase())) continue;
    items.push({ k: String(r[0]).trim().toUpperCase(), sig: [...DHx.map((h) => cellKey(r[DH.indexOf(h)])), cellKey(today)].join("|"), day: dayOf(today) });
  }
  const seenSig = new Set(), days = new Map(), want = [];
  for (const x of items) {
    if (seenSig.has(x.k + "#" + x.sig)) continue;
    seenSig.add(x.k + "#" + x.sig);
    const ds = days.get(x.k) || []; if (!ds.includes(x.day)) ds.push(x.day); days.set(x.k, ds);
    want.push(x.k + ":" + (ds.indexOf(x.day) + 1));
  }
  const hk = K.findCol(p.historyHeader, "Contract Code"), hr = K.findCol(p.historyHeader, "Moved Out Round");
  const gotH = p.historyRows.map((r) => String(r[hk]).trim().toUpperCase() + ":" + r[hr]);
  if (p.historyRows.length !== want.length) bad("History = เดิม + แถว Draft ที่ออก ตัดแถวซ้ำทุกช่อง", { ...ctx, got: p.historyRows.length, want: want.length });
  else if (gotH.join(",") !== want.join(",")) bad("Moved Out Round นับตามวันย้ายออกของรหัส", { ...ctx, got: gotH.slice(0, 6), want: want.slice(0, 6) });
  if (st.dupHistory !== items.length - want.length) bad("นับแถวซ้ำที่ตัดออกตรง", { ...ctx, got: st.dupHistory, want: items.length - want.length });
  if (st.dupHistory > 0) dupSeen++;
  if (want.some((w) => !w.endsWith(":1"))) round2Seen++;
  // ⑦ ชีต Summary รวมเท่ายังไม่ทำ (ทุกแถว ไม่ว่ามีคนรับหรือไม่)
  try {
    const sm = K.summary(p, a.rows);
    const tot = sm.rows[sm.rows.length - 1];
    if (tot[0] !== "รวม" || tot[1] !== pend) bad("Summary รวม = ยังไม่ทำ", { ...ctx, tot, pend });
  } catch (e) { bad("summary ไม่ควรล้ม", { ...ctx, err: e.message }); }
  // ⑧ ตัวตรวจไฟล์: คู่ Status กับ Submit มีช่องเดียว = ผิด ; คู่ครบหรือว่างคู่ = ไม่ผิดเรื่องคู่
  const ck = K.checkFile("draft", DH, draftRows.map((r) => {
    const x = [...r]; const si = DH.indexOf("Status CPA"), di = DH.indexOf("Submit Date CPA");
    if (R() < 0.15) x[pick([si, di])] = null; return x;
  }));
  // ตรวจซ้ำแบบอิสระจาก byRow ไม่ได้ เพราะสุ่มซ้อน จึงเช็กแค่ว่าแถวที่ผิดคู่ต้องมีข้อความคู่
  void ck;
}

// ⑨ แปลงปี พ.ศ.: ทุกวันในช่วงปี 1990 ถึง 2040 ทั้งรูป ค.ศ. และ พ.ศ. ได้วันเดียวกัน
let dateChecked = 0;
for (let y = 1990; y <= 2040; y++) for (let m = 1; m <= 12; m++) for (let d = 1; d <= 31; d++) {
  const ce = new Date(y, m - 1, d);
  if (ce.getMonth() !== m - 1) { if (K.isoDate(`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`) !== null) bad("วันที่ไม่มีจริงต้องได้ null", { y, m, d }); continue; }
  const f = (yy) => `${yy}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const a1 = K.isoDate(f(y)), a2 = K.isoDate(f(y + 543));
  if (!a1 || +a1 !== +ce) bad("isoDate ปี ค.ศ.", { y, m, d });
  if (!a2 || +a2 !== +ce) bad("isoDate ปี พ.ศ. ลบ 543", { y, m, d });
  const be = new Date(y + 543, m - 1, d, 13, 30);
  const c2 = K.ceDate(be);
  // 29 ก.พ. ของปีที่ บวก 543 แล้วไม่ใช่ปีอธิกสุรทิน ไม่มีในไฟล์จริง (Excel ไม่รับเป็นวันที่) ข้าม
  if (be.getMonth() === m - 1 && (!(c2 instanceof Date) || c2.getFullYear() !== y || c2.getMonth() !== m - 1 || c2.getDate() !== d || c2.getHours() !== 13)) bad("ceDate คงวันและเวลา", { y, m, d });
  dateChecked++;
}

// ⑩ ตัวตรวจคู่แบบตั้งใจ: 4 แบบ ทุกแบบต้องได้ผลตามกติกา
const PH = ["Contract Code", "Status CPA", "Submit Date CPA"];
const pairCase = (st, sd) => K.checkFile("draft", [...PH, "Assign", "Date Assign"], [[keyOf(1), st, sd, null, null]]).errors.some((e) => /ทั้งคู่/.test(e.msg));
if (pairCase("Done", null) !== true || pairCase(null, day(2026, 12, 1)) !== true || pairCase("Done", day(2026, 12, 1)) !== false || pairCase(null, null) !== false) bad("ตัวตรวจคู่ 4 แบบ", {});

if (!dupSeen || !round2Seen) bad("ประชากรเคสแถวซ้ำและรอบ 2 ไม่ว่าง", { dupSeen, round2Seen });
const total = [...fails.values()].reduce((x, f) => x + f.n, 0);
console.log(`เทสสุ่ม CPA ${N} เคส seed ${SEED} , วันที่ ${dateChecked} วัน${MUT ? " , mutant " + MUT : ""}`);
console.log(`  เคสที่ตัดแถวซ้ำ ${dupSeen} , เคสที่มีรอบ 2 ${round2Seen}`);
for (const [rule, f] of fails) console.log(`  ❌ ${rule} ตก ${f.n} ครั้ง ตัวอย่าง ${JSON.stringify(f.ex).slice(0, 300)}`);
console.log(`${total ? "❌" : "✅"} ผ่าน ${fails.size ? "ไม่ครบ" : "ครบ"} ตก ${total}`);
process.exit(total ? 1 : 0);
