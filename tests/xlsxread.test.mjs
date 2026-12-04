// ตัวอ่าน .xlsx แบบทยอย (src/xlsxread.js) ต้องได้ค่าเหมือน SheetJS ทุกช่อง (ฟ้าเขียน 05/12/2026)
// เทียบกับ SheetJS อ่านแบบ cellDates แล้วผ่าน fixExcelDateSkew (ทางเดิมของหน้า CPA) บนไฟล์หลายที่มา
//   (SheetJS เขียน , openpyxl เขียน , Excel จริงบันทึก , ตัวเขียนทยอยของเรา) ; พิมพ์แค่ตำแหน่งช่องที่ต่าง ไม่พิมพ์ค่า
// node tests/xlsxread.test.mjs [ไฟล์หรือโฟลเดอร์เพิ่ม ...]   XR_MUTANT=date ทำตัวอ่านพลาดวันที่ให้เห็นแดง
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as R from "../src/xlsxread.js";
import * as W from "../src/xlsxstream.js";
import { fixExcelDateSkew } from "../src/xlsxutil.js";
const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const XLSX = require(path.join(ROOT, "vendor/xlsx.full.min.js"));
globalThis.XLSX = XLSX;

let pass = 0; const F = [];
const ck = (name, ok, why = "") => { if (ok) pass++; else F.push(name); console.log(`  ${ok ? "✅" : "❌"} ${name}${ok ? "" : "  " + why}`); };
const norm = (v) => (v instanceof Date ? `D${v.getTime()}` : v === undefined ? null : v);

async function compare(file) {
  const bytes = fs.readFileSync(file);
  const wb = fixExcelDateSkew(XLSX.read(bytes, { type: "buffer", cellDates: true }));
  let mine = await R.readWorkbook(new Blob([bytes]));
  if (process.env.XR_MUTANT === "date") mine = mine.map((s) => ({ ...s, rows: s.rows.map((r) => ({ ...r, v: r.v.map((x) => (x instanceof Date ? new Date(x.getTime() + 86400000) : x)) })) }));
  const diffs = []; let cells = 0;
  const names = wb.SheetNames;
  if (JSON.stringify(names) !== JSON.stringify(mine.map((s) => s.name))) diffs.push(`ชื่อชีตต่าง ${names.length} กับ ${mine.length}`);
  for (const s of mine) {
    const ws = wb.Sheets[s.name]; if (!ws || !ws["!ref"]) { if (s.rows.length) diffs.push(`${s.name}: SheetJS ว่างแต่ตัวใหม่มี ${s.rows.length} แถว`); continue; }
    const first = XLSX.utils.decode_range(ws["!ref"]).s.r + 1, c0 = XLSX.utils.decode_range(ws["!ref"]).s.c;
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true });
    const want = new Map();
    aoa.forEach((r, i) => { const row = []; for (let c = 0; c < c0; c++) row.push(null); row.push(...(r || []).map(norm)); while (row.length && (row[row.length - 1] == null)) row.pop(); if (row.length) want.set(first + i, row); });
    const got = new Map(s.rows.map((x) => { const row = x.v.map(norm); while (row.length && row[row.length - 1] == null) row.pop(); return [x.r, row]; }).filter(([, r]) => r.length));
    for (const r of new Set([...want.keys(), ...got.keys()])) {
      const a = want.get(r) || [], b = got.get(r) || [];
      for (let c = 0; c < Math.max(a.length, b.length); c++) {
        cells++;
        const x = a[c] ?? null, y = b[c] ?? null;
        // ‼️ SheetJS อ่านวันที่ที่มีวินาทีจริงเพี้ยน 4 วินาที (ฐาน 1899 เวลาไทย +06:42:04 , fixExcelDateSkew แก้ได้แค่ที่ใกล้เส้นนาที)
        //    ตัวใหม่อ่านตรงค่าในไฟล์ ห่างกันพอดี 4 วินาทีและตัวใหม่ลงวินาทีเดิมของไฟล์ ถือว่าตัวใหม่ถูก
        const skew4 = typeof x === "string" && typeof y === "string" && x[0] === "D" && y[0] === "D" && +y.slice(1) - +x.slice(1) === 4000;
        const same = x === y || skew4 || (x === "" && y == null) || (x == null && y === "");
        if (!same && diffs.length < 6) diffs.push(`${s.name}!${W.colLetter(c)}${r} ชนิด ${typeof x}/${typeof y}${process.env.XR_SHOW ? ` ${JSON.stringify(x)} / ${JSON.stringify(y)}` : ""}`);
        else if (!same) diffs.push("…");
      }
    }
  }
  ck(`${path.basename(file)} ${cells.toLocaleString()} ช่องตรง SheetJS`, diffs.length === 0, diffs.slice(0, 6).join("; "));
}

const files = [];
const add = (p) => { if (!fs.existsSync(p)) return; if (fs.statSync(p).isDirectory()) for (const f of fs.readdirSync(p)) { if (/\.xlsx$/i.test(f)) files.push(path.join(p, f)); } else files.push(p); };
add(path.join(ROOT, "tests/fixtures"));
for (const a of process.argv.slice(2)) add(path.resolve(a));

console.log("━━ ① ไฟล์จากหลายที่มา ค่าตรง SheetJS ทุกช่อง ━━");
// ตัวเขียนทยอยของเรา (inlineStr วันที่ ตัวเลข จริงเท็จ อักขระพิเศษ) และ SheetJS แบบมี sharedStrings
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "xr_"));
const sample = [["A-1", "กิ๊ก & <ปีม>", new Date(2026, 11, 5), 12.5, true, new Date(2026, 0, 1, 10, 30, 12)], ["A-2", "  ว่างหน้าหลัง  ", null, 0, false, null], ["A-3", "นํ้า", new Date(2000, 1, 29), -3, null, "x"]];
fs.writeFileSync(path.join(tmp, "stream.xlsx"), new Uint8Array(await (await W.writeWorkbook([{ name: "Draft", header: ["a", "b", "c", "d", "e", "f"], rows: sample, table: { name: "t1" } }, { name: "ชีตไทย", header: ["x"], rows: [[1]] }])).arrayBuffer()));
const swb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(swb, XLSX.utils.aoa_to_sheet([["a", "b", "c", "d", "e", "f"], ...sample], { cellDates: true }), "SJ");
fs.writeFileSync(path.join(tmp, "sheetjs_sst.xlsx"), XLSX.write(swb, { type: "buffer", bookType: "xlsx", bookSST: true, cellDates: false }));
add(tmp);
for (const f of files) await compare(f);
ck("ทดสอบครบทุกไฟล์ที่หาเจอ (ประชากรไม่ว่าง)", files.length >= 8, `เจอ ${files.length}`);

console.log("━━ ①ข CSV ได้ค่าเหมือน SheetJS (ช่องว่างกับสตริงว่างนับเท่ากัน) ━━");
const csvCases = {
  fixture: fs.readFileSync(path.join(ROOT, "tests/fixtures/cpa-taskList.csv"), "utf8").replace(/^﻿/, ""),
  tricky: 'a,b,c\r\n"มี,จุลภาค","คำพูด ""ซ้อน""","ขึ้น\nบรรทัด"\r\n,,\r\nไทย นํ้า,  ช่องว่าง  ,2026-12-05\r\n"ท้ายไม่มีขึ้นบรรทัด",x,',
  semicolon: "a;b;c\n1;2;3\n4;;6\n",
  tab: "a\tb\n1\t2\n",
};
for (const [k, text] of Object.entries(csvCases)) {
  const mine = process.env.XR_MUTANT === "csv" ? text.split(/\r?\n/).map((l, i) => ({ r: i + 1, v: l.split(",") })) : await R.parseCsv(text, R.csvSep(text, "csv")); // ของเสีย: แยกบรรทัดกับจุลภาคเฉย ๆ
  const sj = XLSX.utils.sheet_to_json(XLSX.read(text, { type: "string", raw: true }).Sheets.Sheet1, { header: 1, raw: true, defval: null, blankrows: false });
  const a = sj.map((r) => { const x = r.map((v) => (v == null ? "" : String(v))); while (x.length && x[x.length - 1] === "") x.pop(); return x; }).filter((r) => r.length);
  const b = mine.map((o) => { const x = o.v.map((v) => (v == null ? "" : String(v))); while (x.length && x[x.length - 1] === "") x.pop(); return x; }).filter((r) => r.length);
  const same = JSON.stringify(a) === JSON.stringify(b);
  ck(`CSV ${k} ${b.length} แถวตรง SheetJS`, same, same ? "" : `${JSON.stringify(a).slice(0, 200)} / ${JSON.stringify(b).slice(0, 200)}`);
}
ck("CSV เลขแถวตามบรรทัดจริง ช่องที่ขึ้นบรรทัดใหม่ไม่นับเป็นแถว", (await R.parseCsv(csvCases.tricky, 44)).map((o) => o.r).join() === "1,2,3,4,5");

console.log("━━ ② วันที่ ━━");
ck("เลขวัน 46361 เป็น 05/12/2026 เที่ยงคืนเวลาท้องถิ่น", R.serialDate(46361).getTime() === new Date(2026, 11, 5).getTime());
ck("เลขวันมีเวลา 10:30:12 ไม่เพี้ยนวินาที", R.serialDate(46023 + (10 * 3600 + 30 * 60 + 12) / 86400).getTime() === new Date(2026, 0, 1, 10, 30, 12).getTime());
ck("รูปแบบ dd/mm/yyyy เป็นวันที่ , 0.00 กับ \"d\"0 ไม่ใช่", [R.isDateFormat("dd/mm/yyyy"), R.isDateFormat("0.00"), R.isDateFormat('"d"0'), R.isDateFormat("[h]:mm"), R.isDateFormat("[Red]0")].join() === "true,false,false,true,false");

console.log(`${F.length ? "❌" : "✅"} ผ่าน ${pass} ตก ${F.length}`);
process.exit(F.length ? 1 : 0);
