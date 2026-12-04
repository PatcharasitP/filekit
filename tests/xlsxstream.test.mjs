// ตัวเขียน .xlsx แบบทยอย (src/xlsxstream.js) อ่านกลับด้วย SheetJS แล้วเทียบค่าทุกช่อง (ฟ้าเขียน 05/12/2026)
// node tests/xlsxstream.test.mjs [แถวใหญ่]   XS_MUTANT=crc ทำไฟล์เพี้ยนให้เห็นแดง
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as W from "../src/xlsxstream.js";
const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const XLSX = require(join(ROOT, "vendor/xlsx.full.min.js"));
const JSZip = require(join(ROOT, "vendor/jszip.min.js"));

let pass = 0; const F = [];
const ck = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (ok) pass++; else F.push(name); console.log(`  ${ok ? "✅" : "❌"} ${name}${ok ? "" : `\n      ได้    : ${JSON.stringify(got)?.slice(0, 300)}\n      ควรได้ : ${JSON.stringify(want)?.slice(0, 300)}`}`); };

const H = ["Contract Code", "ชื่อ", "วันที่", "จำนวน", "ใช่ไหม", "เวลา"];
const rows = [
  ["A-1", "กิ๊ก & <ปีม> \"q\"", new Date(2026, 11, 5), 12.5, true, new Date(2026, 0, 1, 10, 30, 12)],
  ["A-2", "  มีช่องว่างหน้าหลัง  ", new Date(2026, 0, 1), 0, false, null],
  ["A-3", "อักขระควบคุม\u0001ตัด", null, -3, null, ""],
  ["A-4", "นํ้า น้ำ ๑๒๓", new Date(1899, 11, 31), 1e15, null, null],
];
const blob = await W.writeWorkbook([
  { name: "Draft", header: H, rows, cols: [20, 20, 12, 10, 8, 20], table: { name: "tblDraft" }, freeze: true, validations: [{ col: 1, type: "list", list: ["Done", "Cancel"], title: "Status", error: "เลือกจากรายการ" }, { col: 2, type: "date", title: "วันที่", error: "กรอกวันที่" }], headStyles: [W.S.need, W.S.opt, W.S.opt, W.S.opt, W.S.opt, W.S.opt] },
  { name: "Summary Draft", header: ["Assign", "จำนวน"], rows: [["กิ๊ก", 2], [new Date(2026, 11, 1), 2], ["รวม", 2]], boldRows: [0, 2] },
  { name: "History", header: ["Contract Code", "Moved Out Round"], rows: [["H-1", 1]], autofilter: true },
]);
const buf = new Uint8Array(await blob.arrayBuffer());
if (process.env.XS_MUTANT === "crc") { const at = buf.length - 200; buf[at] ^= 0xFF; }

console.log("━━ ① อ่านกลับด้วย SheetJS ค่าตรงทุกช่อง ━━");
let wb = null;
try { wb = XLSX.read(buf, { type: "array", cellDates: true, cellNF: true }); } catch (e) { ck("SheetJS เปิดไฟล์ได้", e.message, "เปิดได้"); }
if (wb) {
  const raw = XLSX.read(buf, { type: "array" });
  ck("ชื่อชีตครบตามลำดับ", wb.SheetNames, ["Draft", "Summary Draft", "History"]);
  const a = XLSX.utils.sheet_to_json(wb.Sheets.Draft, { header: 1, defval: null, raw: true });
  ck("หัวตรง", a[0], H);
  ck("ข้อความไทยกับอักขระพิเศษตรง (ตัดอักขระควบคุม คงช่องว่างหน้าหลัง)", a.slice(1).map((r) => r[1]), ["กิ๊ก & <ปีม> \"q\"", "  มีช่องว่างหน้าหลัง  ", "อักขระควบคุมตัด", "นํ้า น้ำ ๑๒๓"]);
  ck("ตัวเลขและค่าจริงเท็จตรง", a.slice(1).map((r) => [r[3], r[4]]), [[12.5, true], [0, false], [-3, null], [1e15, null]]);
  ck("วันที่เป็นเซลล์วันที่ รูป dd/mm/yyyy เลขวัน 46361 คือ 05/12/2026", [wb.Sheets.Draft.C2.t, wb.Sheets.Draft.C2.z, raw.Sheets.Draft.C2.v], ["d", "dd/mm/yyyy", 46361]);
  ck("วันที่มีเวลา เก็บเวลาไว้ วินาทีไม่เพี้ยน", [wb.Sheets.Draft.F2.z, Math.round((raw.Sheets.Draft.F2.v % 1) * 86400)], ["dd/mm/yyyy hh:mm:ss", 10 * 3600 + 30 * 60 + 12]);
  ck("วันที่ก่อน 1 มี.ค. 1900 เขียนเป็นข้อความวันที่", wb.Sheets.Draft.C5.v, new Date(1899, 11, 31).toISOString().slice(0, 10));
  ck("ช่องว่างไม่มีเซลล์", [wb.Sheets.Draft.C4, wb.Sheets.Draft.F4].map((x) => x === undefined), [true, true]);
  ck("ชีตเล็กครบ", XLSX.utils.sheet_to_json(wb.Sheets["Summary Draft"], { header: 1, raw: true }).length, 4);

  console.log("━━ ② โครงไฟล์ ━━");
  const zip = await JSZip.loadAsync(buf);
  const sx = await zip.file("xl/worksheets/sheet1.xml").async("string");
  const tx = await zip.file("xl/tables/table1.xml").async("string");
  ck("Table ชื่อ tblDraft ครอบทุกแถว ไม่สลับสี", [/name="tblDraft"[^>]*ref="A1:F5"/.test(tx), /showRowStripes="0"/.test(tx)], [true, true]);
  ck("dropdown กับช่องวันที่อยู่ก่อน pageMargins ตาม schema", sx.indexOf("<dataValidations") > 0 && sx.indexOf("<dataValidations") < sx.indexOf("<pageMargins"), true);
  ck("หัวคอลัมน์บังคับกับไม่บังคับใช้สไตล์ต่างกัน", [/<c r="A1" s="5"/.test(sx), /<c r="B1" s="6"/.test(sx)], [true, true]);
  ck("ตรึงแถวหัว", /state="frozen"/.test(sx), true);
  const s2 = await zip.file("xl/worksheets/sheet2.xml").async("string");
  ck("แถวตัวหนาของชีตสรุป", [/<row r="2"><c r="A2" s="4"/.test(s2), /<row r="4"><c r="A4" s="4"/.test(s2)], [true, true]);
  ck("ชีต History มีตัวกรอง", /<autoFilter ref="A1:B2"\/>/.test(await zip.file("xl/worksheets/sheet3.xml").async("string")), true);
}

console.log("━━ ③ เพดาน Excel ━━");
let msg = "";
try { await W.writeWorkbook([{ name: "X", header: ["a"], rows: { length: W.MAX_ROWS } }]); } catch (e) { msg = e.message; }
ck("แถวข้อมูล 1,048,576 บวกหัว เกินเพดาน ฟ้องชัด ไม่เขียนไฟล์เสีย", /เกินเพดาน Excel/.test(msg), true);

const BIG = +(process.argv[2] || 0);
if (BIG) {
  console.log(`━━ ④ ${BIG.toLocaleString()} แถว 26 คอลัมน์ ━━`);
  const hh = Array.from({ length: 26 }, (_, i) => `Col ${i + 1}`);
  const big = Array.from({ length: BIG }, (_, k) => hh.map((_, c) => (c === 0 ? `ZZX${k}` : c % 5 === 1 ? new Date(2026, k % 12, 1 + (k % 28)) : c % 5 === 2 ? k * 1.5 : c % 5 === 3 ? null : `ข้อความ ${c}`)));
  const t0 = Date.now(), m0 = process.memoryUsage().rss;
  const b = await W.writeWorkbook([{ name: "History", header: hh, rows: big, table: { name: "tblHistory" } }]);
  console.log(`  เขียน ${((Date.now() - t0) / 1000).toFixed(1)} วิ ขนาด ${(b.size / 1048576).toFixed(1)} MB หน่วยความจำเพิ่ม ${((process.memoryUsage().rss - m0) / 1048576).toFixed(0)} MB`);
  if (process.env.XS_OUT) (await import("node:fs")).writeFileSync(process.env.XS_OUT, new Uint8Array(await b.arrayBuffer()));
  ck("เขียนเสร็จ ได้ไฟล์", b.size > 0, true);
}
console.log(`${F.length ? "❌" : "✅"} ผ่าน ${pass} ตก ${F.length}`);
process.exit(F.length ? 1 : 0);
