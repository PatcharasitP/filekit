// ── ตัวอ่าน .xlsx แบบทยอย สำหรับไฟล์หลักแสนถึงล้านแถว (ฟ้าเขียน 05/12/2026) ─────────────
// ทำไมไม่ใช้ SheetJS: วัดที่หน้า CPA History 200,000 แถว แนบไฟล์ 22 วิ หน่วยความจำ 1.3 GB
//   SheetJS อ่านทั้งเล่มเป็นออบเจกต์รายช่องก่อน แล้วค่อยแปลงเป็นตาราง ส่งข้ามจาก worker อีกรอบ (หน้าค้าง 2.9 วิ)
//   ล้านแถวตัววัดค้างจนหมดเวลา (.claude/evidence/2026-12-05-cpa-scale/profile_200k.log , clone_bench.log)
// ตัวนี้อ่านสารบัญ zip จากท้ายไฟล์ คลายเฉพาะส่วนที่ต้องใช้ด้วย DecompressionStream ของเบราว์เซอร์
// แล้วแปลง XML ของชีตเป็นแถวทีละก้อน ได้แถวตรง ๆ ไม่ผ่านออบเจกต์รายช่อง ; คืนการควบคุมให้หน้าเว็บทุกก้อน
// ค่าที่ได้ตั้งใจให้ตรงกับ SheetJS sheet_to_json({ header: 1, raw: true }) อ่านแบบ cellDates แล้วผ่าน fixExcelDateSkew
//   ข้อความ = สตริงเดิม , ตัวเลข = number , จริงเท็จ = boolean , ช่องที่รูปแบบเป็นวันที่ = Date เวลาท้องถิ่นตามที่ตาเห็น
// ไม่รองรับ: ZIP64 (ไฟล์เกิน 4 GB) , ไฟล์เข้ารหัส , .xls แบบเก่า (ผู้เรียกต้องกลับไปใช้ SheetJS)

const dec = new TextDecoder();
const yieldNow = () => new Promise((r) => setTimeout(r, 0));

/* ── zip ── */
async function bytesOf(blob, from, to) { return new Uint8Array(await blob.slice(from, to).arrayBuffer()); }
async function zipIndex(blob) {
  const tailLen = Math.min(blob.size, 65557);
  const tail = await bytesOf(blob, blob.size - tailLen, blob.size);
  let at = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 5 && tail[i + 3] === 6) { at = i; break; }
  if (at < 0) throw new Error("ไม่ใช่ไฟล์ .xlsx (ไม่พบสารบัญ zip)");
  const ev = new DataView(tail.buffer, tail.byteOffset + at);
  const count = ev.getUint16(10, true), cdSize = ev.getUint32(12, true), cdOff = ev.getUint32(16, true);
  if (cdOff === 0xFFFFFFFF || count === 0xFFFF) throw new Error("ไฟล์ใหญ่แบบ ZIP64 ยังไม่รองรับ");
  const cd = await bytesOf(blob, cdOff, cdOff + cdSize), v = new DataView(cd.buffer);
  const out = new Map();
  for (let p = 0, k = 0; k < count && p + 46 <= cd.length; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const flags = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(cd.subarray(p + 46, p + 46 + nl));
    if (flags & 1) throw new Error("ไฟล์นี้ตั้งรหัสผ่าน เปิดใน Excel แล้วเอารหัสออกก่อน");
    out.set(name.replace(/\\/g, "/"), { method, csize, size, off });
    p += 46 + nl + xl + cl;
  }
  return out;
}
const findPart = (idx, path) => idx.get(path) || [...idx.entries()].find(([k]) => k.toLowerCase() === path.toLowerCase())?.[1];
async function partStream(blob, e) {
  const lh = await bytesOf(blob, e.off, e.off + 30), v = new DataView(lh.buffer);
  const start = e.off + 30 + v.getUint16(26, true) + v.getUint16(28, true);
  const raw = blob.slice(start, start + e.csize).stream();
  if (e.method === 0) return raw;
  if (e.method !== 8) throw new Error(`ไฟล์บีบแบบที่ไม่รองรับ (method ${e.method})`);
  return raw.pipeThrough(new DecompressionStream("deflate-raw"));
}
async function partText(blob, idx, path) {
  const e = findPart(idx, path);
  if (!e) return null;
  return new Response(await partStream(blob, e)).text();
}
/** อ่านส่วนเป็นข้อความทีละก้อน (สตริง) */
async function* partChunks(blob, e) {
  const r = (await partStream(blob, e)).pipeThrough(new TextDecoderStream()).getReader();
  for (;;) { const { value, done } = await r.read(); if (done) return; yield value; }
}

/* ── XML เล็ก ๆ ── */
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export const unxml = (s) => (s.indexOf("&") < 0 ? s : s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, k) => (k[0] === "#" ? String.fromCodePoint(k[1] === "x" ? parseInt(k.slice(2), 16) : +k.slice(1)) : ENT[k])));
// _x000D_ แบบที่ Excel เขียนอักขระควบคุม SheetJS แปลงกลับเป็นอักขระจริง
const unx = (s) => (s.indexOf("_x") < 0 ? s : s.replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16))));
const ATTR = new Map(); // ตัวค้นหาของแต่ละชื่อแอตทริบิวต์สร้างครั้งเดียว (ล้านแถวเรียกหลายสิบล้านครั้ง)
const attr = (s, name) => {
  let re = ATTR.get(name);
  if (!re) { re = new RegExp(`(?:^|\\s)${name}="([^"]*)"`); ATTR.set(name, re); }
  const m = re.exec(s); return m ? m[1] : null;
};
/** ข้อความของ <si> หรือ <is>: ต่อทุก <t> ยกเว้นคำอ่านใน <rPh> */
function richText(x) {
  const y = x.indexOf("<rPh") < 0 ? x : x.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
  let s = "";
  for (const m of y.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)) s += m[1] || "";
  return unx(unxml(s));
}

/* ── รูปแบบวันที่ ── */
const DATE_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
export function isDateFormat(code) {
  const s = String(code).replace(/"[^"]*"/g, "").replace(/\\./g, "").replace(/\[(?!h\]|m\]|s\])[^\]]*\]/gi, "").replace(/_.|\*./g, "");
  return /[dmyhs]/i.test(s.replace(/General/gi, ""));
}
async function dateStyles(blob, idx) {
  const x = await partText(blob, idx, "xl/styles.xml");
  if (!x) return new Set();
  const fmts = new Map();
  for (const m of x.matchAll(/<numFmt\b([^>]*)\/?>/g)) fmts.set(+attr(m[1], "numFmtId"), unxml(attr(m[1], "formatCode") || ""));
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(x);
  const out = new Set();
  if (!xfs) return out;
  let i = 0;
  for (const m of xfs[1].matchAll(/<xf\b([^>]*?)(?:\/>|>)/g)) {
    const id = +(attr(m[1], "numFmtId") || 0);
    if (DATE_IDS.has(id) || (fmts.has(id) && isDateFormat(fmts.get(id)))) out.add(i);
    i++;
  }
  return out;
}
const EPOCH = Date.UTC(1899, 11, 30), EPOCH1904 = Date.UTC(1904, 0, 1);
/** เลขวันของ Excel เป็น Date เวลาท้องถิ่นตามที่ตาเห็น ปัดเป็นวินาที (ไม่ผ่านฐาน 1899 ของเครื่อง ไม่เพี้ยน 4 วินาที) */
export function serialDate(n, d1904) {
  let ms = Math.round(n * 86400) * 1000 + (d1904 ? EPOCH1904 : EPOCH);
  if (!d1904 && n < 60) ms += 86400000; // Excel นับ 29 ก.พ. 1900 ที่ไม่มีจริง วันก่อนนั้นเลื่อนหนึ่งวัน
  // ไฟล์ที่ SheetJS เขียนโดยไม่ผ่าน fixDatesForWrite มีวันที่เกินเส้นนาทีไม่กี่วินาที ปัดเข้าเส้นนาทีแบบ fixExcelDateSkew (ห่างไม่เกิน 6 วิ)
  const off = ((ms % 60000) + 60000) % 60000;
  if (off && off <= 6000) ms -= off; else if (off && 60000 - off <= 6000) ms += 60000 - off;
  const u = new Date(ms);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds());
}
/* ค่าที่ซ้ำใช้ตัวเดียวกันทั้งไฟล์ : ล้านแถวมีวันที่จริงไม่กี่ร้อยวัน เดิมสร้าง Date ใหม่ทุกช่อง (หลายล้านชิ้น)
   Date ที่ได้จึงเป็นตัวเดียวกันหลายช่อง ‼️ ห้ามเรียก set ใด ๆ บนค่านี้ (tests/xlsxread_mem.test.mjs เฝ้าอยู่) */
export const memo = (make, cap = 65536) => { const m = new Map(); return (k) => { let v = m.get(k); if (v === undefined) { v = make(k); if (m.size < cap) m.set(k, v); } return v; }; };
/* ตัดจากข้อความก้อนใหญ่ได้สตริงที่ยังเกาะก้อนนั้นไว้ (V8 sliced string ตั้งแต่ 13 ตัวอักษร) ต้องคัดลอกให้ขาด ก้อนใหญ่จึงคืนแรม */
const own = (s) => (s.length < 13 ? s : JSON.parse(JSON.stringify(s)));
const colNo = (ref) => { let n = 0, i = 0; for (; i < ref.length; i++) { const c = ref.charCodeAt(i); if (c < 65 || c > 90) break; n = n * 26 + c - 64; } return n - 1; };

/**
 * อ่านสมุดงาน คืน [{ name, hidden, rows: [{ r: เลขแถว Excel, v: [ค่า] }] }] ตามลำดับชีต
 * แถวที่ไม่มีช่องไหนเลยไม่อยู่ในผล (ผู้เรียกดูเลขแถวจาก r) ; opts.sheets = ชื่อชีตที่ต้องการ (ไม่ใส่ = ทุกชีต)
 * opts.errorText = true: ช่อง error คืนข้อความ เช่น "#N/A" แทนค่าว่าง (หน้า Review Completed ห้ามให้ค่าหายเงียบ 29/12/2026)
 * onProgress(อ่านแล้วกี่ไบต์ของชีต, ทั้งหมด)
 */
export async function readWorkbook(blob, { sheets: want, onProgress, errorText = false } = {}) {
  const idx = await zipIndex(blob);
  const wbx = await partText(blob, idx, "xl/workbook.xml");
  if (!wbx) throw new Error("ไม่พบสมุดงานในไฟล์ (xl/workbook.xml)");
  const d1904 = /<workbookPr\b[^>]*date1904="(1|true)"/.test(wbx);
  const relx = (await partText(blob, idx, "xl/_rels/workbook.xml.rels")) || "";
  const rel = new Map([...relx.matchAll(/<Relationship\b([^>]*)\/?>/g)].map((m) => [attr(m[1], "Id"), attr(m[1], "Target")]));
  const list = [...wbx.matchAll(/<sheet\b([^>]*)\/?>/g)].map((m) => {
    const t = rel.get(attr(m[1], "r:id")) || "";
    const path = t.startsWith("/") ? t.slice(1) : `xl/${t.replace(/^\.\//, "")}`;
    return { name: unxml(attr(m[1], "name") || ""), hidden: /^(hidden|veryHidden)$/.test(attr(m[1], "state") || ""), path };
  });
  const sstx = await partText(blob, idx, "xl/sharedStrings.xml");
  const sst = sstx ? [...sstx.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => (m[1] ? richText(m[1]) : "")) : [];
  const dates = await dateStyles(blob, idx);
  /* ‼️ ข้อความที่ตัดจากก้อน XML ยังเกาะก้อนใหญ่ไว้ (V8 sliced string) ก้อนจึงไม่ถูกคืนหน่วยความจำ
     ค่าซ้ำ (ชื่อคน สถานะ ผู้รับเหมา) ใช้สตริงเดียวกัน และคัดลอกแยกจากก้อนตอนเจอครั้งแรก (วัด 05/12/2026 ใน evidence cpa-scale) */
  const dateOf = memo((n) => serialDate(n, d1904));
  const pool = new Map();
  const keep = (s) => {
    const hit = pool.get(s);
    if (hit !== undefined) return hit;
    const own = JSON.parse(JSON.stringify(s));
    if (pool.size < 300000) pool.set(own, own);
    return own;
  };
  const total = list.reduce((n, s) => n + (findPart(idx, s.path)?.size || 0), 0);
  let seen = 0;
  const out = [];
  for (const sh of list) {
    if (want && !want.includes(sh.name)) continue;
    const e = findPart(idx, sh.path);
    const rows = [];
    if (e) {
      let buf = "", lastR = 0;
      const eat = (rowXml) => {
        const open = rowXml.indexOf(">");
        const ra = attr(rowXml.slice(4, open), "r");
        const r = ra ? +ra : lastR + 1; lastR = r;
        if (rowXml[open - 1] === "/") return; // <row .../> ไม่มีช่อง
        const v = [];
        let c = 0;
        const body = rowXml.slice(open + 1);
        for (const m of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const a = m[1], ref = attr(a, "r");
          if (ref) c = colNo(ref);
          const inner = m[2];
          if (inner !== undefined) {
            const t = attr(a, "t");
            let val = null;
            if (t === "inlineStr") { const is = /<is>([\s\S]*?)<\/is>/.exec(inner); val = is ? richText(is[1]) : ""; }
            else {
              const vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(inner); // <v xml:space="preserve"> ก็มี (SheetJS เขียนข้อความมีช่องว่างท้าย)
              if (vm) {
                const raw = vm[1];
                if (t === "s") val = sst[+raw] ?? "";
                else if (t === "e") val = errorText ? unxml(raw) : null; // ช่อง error เช่น #N/A SheetJS อ่านแบบ raw เป็นช่องว่าง ทำให้ตรงกัน
                else if (t === "str") val = unx(unxml(raw));
                else if (t === "b") val = raw === "1" || raw === "true";
                else if (t === "d") { const dd = new Date(raw); val = Number.isNaN(dd.getTime()) ? unxml(raw) : new Date(dd.getUTCFullYear(), dd.getUTCMonth(), dd.getUTCDate(), dd.getUTCHours(), dd.getUTCMinutes(), dd.getUTCSeconds()); }
                else { const n = +raw; const s = attr(a, "s"); val = s && dates.has(+s) && Number.isFinite(n) ? dateOf(n) : n; }
              }
            }
            if (val !== null && val !== "") { while (v.length < c) v.push(null); v[c] = typeof val === "string" ? keep(val) : val; }
            else if (val === "") { while (v.length < c) v.push(null); v[c] = ""; }
          }
          c++;
        }
        if (v.length) rows.push({ r, v });
      };
      let k = 0;
      for await (const chunk of partChunks(blob, e)) {
        buf += chunk; seen += chunk.length;
        let at = 0;
        for (;;) {
          let s = buf.indexOf("<row", at);
          while (s >= 0 && s + 4 < buf.length && !/[\s>/]/.test(buf[s + 4])) s = buf.indexOf("<row", s + 4); // ข้าม <rowBreaks
          if (s < 0) { buf = buf.slice(Math.max(at, buf.length - 4)); break; }
          if (s + 4 >= buf.length) { buf = buf.slice(s); break; }
          const gt = buf.indexOf(">", s);
          if (gt < 0) { buf = buf.slice(s); break; }
          if (buf[gt - 1] === "/") { eat(buf.slice(s, gt + 1)); at = gt + 1; continue; }
          const end = buf.indexOf("</row>", gt);
          if (end < 0) { buf = buf.slice(s); break; }
          eat(buf.slice(s, end)); at = end + 6;
        }
        if (++k % 8 === 0) { onProgress?.(seen, total); await yieldNow(); }
      }
    }
    out.push({ name: sh.name, hidden: sh.hidden, rows });
  }
  onProgress?.(total, total);
  return out;
}

/* ── CSV (ย้ายจากหน้า CPA 05/12/2026 ให้เทสเทียบ SheetJS ได้) ── */
/** CSV ตามแบบ RFC 4180 (ช่องในเครื่องหมายคำพูด , "" แทนคำพูดหนึ่งตัว , ขึ้นบรรทัดในช่องได้) คืนการควบคุมให้หน้าเว็บทุก 50,000 แถว */
export async function parseCsv(text, sep) {
  const out = [];
  let row = [], f = "", i = 0, q = false, r = 1;
  const n = text.length;
  const pools = []; // ต่อคอลัมน์ : คอลัมน์ที่ไม่ซ้ำเลย (รหัสสัญญา) เต็มแล้วเลิกค้น เหลือแค่คัดลอก
  const keep = (s, c) => {
    if (s === "") return s;
    const p = pools[c] || (pools[c] = new Map());
    const hit = p.size < 65536 || p.hits > p.size ? p.get(s) : undefined;
    if (hit !== undefined) { p.hits = (p.hits || 0) + 1; return hit; }
    const v = own(s); if (p.size < 65536) p.set(v, v);
    return v;
  };
  const push = () => { row.push(keep(f, row.length)); f = ""; };
  const end = () => { push(); if (!(row.length === 1 && row[0] === "")) out.push({ r, v: row }); row = []; r++; };
  while (i < n) {
    const ch = text.charCodeAt(i);
    if (q) {
      if (ch === 34) { if (text.charCodeAt(i + 1) === 34) { f += '"'; i += 2; continue; } q = false; i++; continue; }
      const j = text.indexOf('"', i); const stop = j < 0 ? n : j; f += text.slice(i, stop); i = stop; continue;
    }
    if (ch === 34 && f === "") { q = true; i++; continue; }
    if (ch === sep) { push(); i++; continue; }
    if (ch === 10 || ch === 13) { end(); i += ch === 13 && text.charCodeAt(i + 1) === 10 ? 2 : 1; if (r % 50000 === 0) await new Promise((res) => setTimeout(res, 0)); continue; }
    let j = i + 1; while (j < n) { const c = text.charCodeAt(j); if (c === sep || c === 10 || c === 13 || c === 34) break; j++; }
    f += text.slice(i, j); i = j;
  }
  if (f !== "" || row.length) end();
  return out;
}
export const csvSep = (text, ext) => {
  if (ext === "tsv") return 9;
  const line = text.slice(0, Math.max(0, text.indexOf("\n")) || 4096);
  const n = (ch) => line.split(ch).length - 1;
  return n("\t") > n(",") && n("\t") > n(";") ? 9 : n(";") > n(",") ? 59 : 44;
};

