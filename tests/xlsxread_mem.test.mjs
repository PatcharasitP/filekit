// แรมของตัวอ่านไฟล์ใหญ่ : node tests/xlsxread_mem.test.mjs [โฟลเดอร์ src อื่น]   ใส่ src รุ่น v297 ต้องแดง
import { readFileSync } from "node:fs";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { pathToFileURL, fileURLToPath } from "node:url";
import { resolve, dirname, join } from "node:path";
const HERE = dirname(fileURLToPath(import.meta.url)), SRC = process.argv[2] ? resolve(process.argv[2]) : join(HERE, "../src");
setFlagsFromString("--expose-gc"); global.gc ||= runInNewContext("gc"); // ตัวรันชุดเต็มเรียก node เปล่า
const R = await import(pathToFileURL(join(SRC, "xlsxread.js"))), W = await import(pathToFileURL(join(SRC, "xlsxstream.js")));
let bad = 0; const ck = (n, ok, d = "") => { console.log(ok ? "✅" : "❌", n, d); if (!ok) bad++; };
const heap = async () => { for (let i = 0; i < 3; i++) { global.gc(); await new Promise((r) => setTimeout(r, 20)); } return process.memoryUsage().heapUsed; };

/* CSV : เก็บแค่คอลัมน์เดียวไว้ ข้อความทั้งไฟล์ต้องคืนแรม */
{
  const N = 60000, pad = "ก".repeat(200), line = (i) => `ZZA${String(i).padStart(7, "0")}-2026-LONGCODE,2026-01-${String(1 + (i % 28)).padStart(2, "0")},"ผู้รับเหมา ""รายที่"" ${i % 40}",${pad}${i}`;
  const before = await heap(); let text = "code,day,who,pad\r\n" + Array.from({ length: N }, (_, i) => line(i)).join("\r\n"); const size = Buffer.byteLength(text, "utf16le") / 1048576;
  let rows = await R.parseCsv(text, 44); text = null;
  const same = rows[1].v[2] === 'ผู้รับเหมา "รายที่" 0' && rows[N].v[0] === line(N - 1).split(",")[0] && rows.length === N + 1;
  const codes = rows.map((x) => x.v[0]); rows = null; const held = (await heap() - before) / 1048576;
  ck("CSV ค่าตรงทุกแบบ", same); ck("CSV เก็บรหัสไว้ ข้อความทั้งไฟล์ไม่ค้าง", held < size * 0.4 && codes.length === N + 1, `ไฟล์ ${size.toFixed(0)} MB ค้าง ${held.toFixed(0)} MB`);
}
/* xlsx : วันเดียวกันใช้ Date ตัวเดียวกัน ค่าต้องตรง */
{
  const day = (i) => new Date(2026, 0, 1 + (i % 3)), rows = Array.from({ length: 9 }, (_, i) => [`c${i}`, day(i)]);
  const made = await W.writeWorkbook([{ name: "S", header: ["a", "d"], rows }]), blob = made instanceof Blob ? made : new Blob([made.blob || made]);
  const got = (await R.readWorkbook(blob))[0].rows.slice(1);
  ck("xlsx วันที่ตรงทุกแถว", got.length === 9 && got.every((x, i) => +x.v[1] === +day(i))); ck("xlsx วันเดียวกันเป็นตัวเดียวกัน", got[0].v[1] === got[3].v[1] && got[0].v[1] !== got[1].v[1]);
}
/* ห้ามแก้วันที่ตัวที่ใช้ร่วมกัน : set ได้เฉพาะสามที่ที่สร้าง Date ใหม่เองก่อนแล้ว */
if (!process.argv[2]) {
  const OK = ["reviewkit.js:x.setHours", "cpakit.js:out.setFullYear", "pivot.js:x.setDate"], hit = [];
  for (const f of ["completedcontract-cpa/review.js", "completedcontract-cpa/reviewkit.js", "completedcontract-cpa/reviewbook.js", "draftcontract-cpa/cpa.js", "draftcontract-cpa/cpakit.js", "draftcontract-cpa/pivot.js", "src/xlsxstream.js", "src/xlsxutil.js"])
    for (const m of readFileSync(join(HERE, "..", f), "utf8").matchAll(/(\w+)\.set(?:UTC)?(?:FullYear|Month|Date|Hours|Minutes|Seconds|Milliseconds|Time)\(/g)) hit.push(`${f.split("/").pop()}:${m[0].slice(0, -1)}`);
  ck("ไม่มีที่ใหม่แก้วันที่ในตัวเดิม", hit.length === 3 && hit.every((h) => OK.includes(h)), hit.join(" "));
}
console.log(bad ? `❌ ${bad}` : "✅ ครบ"); process.exit(bad ? 1 : 0);
