# หน้า CPA Draft Contract (draftcontract-cpa/) ตรวจด้วยเบราว์เซอร์จริง: ใส่ไฟล์สมมติ เลือกคน แก้ชื่อรายแถว โหลดไฟล์ผลแล้วเปิดด้วย openpyxl
#
# ‼️ คำตอบนับเองจากเคสที่ใส่ตั้งใจใน tools/build_cpa_samples.py (ไม่ได้อ่านจากหน้าเว็บมาเป็นคำตอบ)
#    taskList 12 แถว: เจอมีคนรับ 6 (A001..A006) , เจอแต่ Assign ว่าง 2 (B001 B002) , ใหม่ 4 (L001 N001..N003)
#    draftContract ชีต Draft: D001..D003 ไม่อยู่ใน taskList ต้องไปชีต History ; A004 ซ้ำสองแถว แถวหลังมีชื่อ "กิ๊ก"
# ถ้าผิดจะรู้ได้ยังไง: ทุกข้อเทียบค่าที่รู้คำตอบ ทั้งบนจอและในไฟล์ที่โหลด ; รอบสองใช้ไฟล์ผลรอบแรกเป็นไฟล์เดิม
#
# รัน: tests/run.sh browser_cpa
import datetime
import re
import os
import csv
import pathlib
import sys
import tempfile

import openpyxl
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import fkui  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIX = ROOT / "tests" / "fixtures"
# ใส่ไฟล์ด้วยชื่อเดียวกับไฟล์จริงของทีม (taskList.csv , draftContract.xlsx) หน้าจอและภาพจะได้ตรงกับที่คนใช้เห็น
import shutil  # noqa: E402
_REAL = pathlib.Path(tempfile.mkdtemp(prefix="cpa_real_names_"))
TASK = _REAL / "taskList.csv"
DRAFT = _REAL / "draftContract.xlsx"
TASKX = _REAL / "taskList.xlsx"
shutil.copy(FIX / "cpa-taskList.csv", TASK)
shutil.copy(FIX / "cpa-draftContract.xlsx", DRAFT)
shutil.copy(FIX / "cpa-taskList.xlsx", TASKX)
TMP = pathlib.Path(tempfile.mkdtemp(prefix="filekit_cpa_"))
SHOTS = pathlib.Path(os.environ.get("CPA_SHOTS", TMP))
SHOTS.mkdir(parents=True, exist_ok=True)
URL = fkui.BASE + "/draftcontract-cpa/"  # ลิงก์มีคำ draftcontract ตามที่พี่ปอนด์ขอ 04/12/2026 ; ฐาน URL มาจาก FK_BASE (fkui.BASE อ่านให้)
TODAY = datetime.date.today()
OUTNAME = f"draftContract {TODAY:%d-%m-%Y}.xlsx"

passed, failed = 0, []


FRONT6 = ["Contract Code", "Assign", "Submit Date to Draft", "Rejected Reason", "Status CPA", "Submit Date CPA"]
def tpl_order(task_cols):
    """ลำดับคอลัมน์ที่พี่ปอนด์สั่ง 05/12/2026: หกคอลัมน์นำหน้า ต่อคอลัมน์ที่เหลือของ taskList ตามลำดับเดิม Date Assign ท้ายสุด"""
    return FRONT6 + [c for c in task_cols if c not in FRONT6] + ["Date Assign"]

def ck(name, got, want):
    global passed
    ok = got == want
    print(("  ✅ " if ok else "  ❌ ") + name + ("" if ok else f"\n      ได้    : {got!r}\n      ควรได้ : {want!r}"))
    if ok:
        passed += 1
    else:
        failed.append(name)


def code(p, n):
    return f"ZZX{p}{n:03d}-2026-C001-0001"


def chips(page):
    return [t.strip() for t in page.locator("#chips .chip .n").all_inner_texts()]


def put(page, box, path):
    page.set_input_files(f"{box} input", str(path))
    page.wait_for_function(f"() => document.querySelector('{box}').classList.contains('done') || document.querySelector('{box}').classList.contains('bad')", timeout=15000)


def download(page):
    with page.expect_download(timeout=20000) as d:
        page.click("#dl")
    dl = d.value
    out = TMP / dl.suggested_filename
    dl.save_as(out)
    return dl.suggested_filename, out


def rows_of(ws):
    head = [c.value for c in ws[1]]
    return head, [[c.value for c in r] for r in ws.iter_rows(min_row=2)]


with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(accept_downloads=True, viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    errs = []
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(URL)
    page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)

    print("\n━━ ⓪ ลิงก์เดิม /cpa/ พาไปหน้าใหม่ ━━")
    page.goto(fkui.BASE + "/cpa/")
    try:
        page.wait_for_url("**/draftcontract-cpa/", timeout=8000)
    except Exception:
        pass
    ck("เปิดลิงก์เดิมแล้วไปหน้า draftcontract-cpa", page.url.rstrip("/").endswith("/draftcontract-cpa"), True)
    page.goto(URL)
    page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    ck("ลิงก์ Template มีไอคอนและเส้นใต้ ให้รู้ว่ากดได้ (พี่ปอนด์ 04/12/2026)", (page.locator("#tpl svg").count(), page.eval_on_selector("#tpl", "e => getComputedStyle(e).textDecorationLine")), (1, "underline"))

    print("\n━━ ① ใส่ไฟล์สลับช่องต้องฟ้อง ━━")
    put(page, "#dropTask", DRAFT)
    put(page, "#dropDraft", DRAFT)
    ck("ฟ้องว่าใส่สลับช่อง", "สลับช่อง" in page.inner_text("#err"), True)
    ck("ยังไม่โชว์ผล", page.is_visible("#s2"), False)
    ck("ไม่มีป้ายอธิบายเหนือรายชื่อ (พี่ปอนด์สั่งเอาออก 04/12/2026)", page.locator("#s3 > .gl").count(), 0)
    ck("หัวขั้น 02 สรุป 03 แบ่งงาน ไม่มีคำอธิบายใต้หัว (พี่ปอนด์ 04/12/2026)", (page.inner_text("#s2 h2"), page.inner_text("#s3 h2"), page.locator("#s3 > p.note").count()), ("สรุป", "แบ่งงาน", 0))
    ck("หัวช่องใส่ไฟล์เป็นชื่อไฟล์จริง (พี่ปอนด์ 03/12/2026)", page.locator(".drop .t").all_inner_texts(), ["taskList.csv", "draftContract.xlsx"])

    print("\n━━ ② ใส่ถูกช่อง ━━")
    put(page, "#dropTask", TASK)
    page.wait_for_selector("#s2:not([hidden])", timeout=10000)
    ck("ข้อความผิดหายไป", page.is_visible("#err"), False)
    ck("ป้ายสรุปตามคำพี่ แถวใน taskList งานเก่า งานใหม่ งานที่ยังไม่ทำ แถวใน History", page.locator("#chips .chip .l").all_inner_texts(), ["แถวใน taskList", "งานใหม่", "งานเก่า", "ทำแล้ว", "งานที่ยังไม่ทำ", "แถวใน History"])
    def _size(path):
        n = os.path.getsize(path)
        return f"{max(1, int(n / 1024 + 0.5))} KB" if n < 1048576 else f"{n / 1048576:.1f} MB"
    def _rows(path):   # นับเองจากไฟล์ ไม่ใช้ตัวเลขบนหน้า: แถวที่มีรหัสสัญญา ทุกชีตที่หน้าใช้ (Draft กับ History)
        if path.suffix == ".csv":
            return len(list(csv.reader(path.open(encoding="utf-8-sig")))) - 1
        return sum(1 for w in openpyxl.load_workbook(path).worksheets if w.title in ("Draft", "History") for r in w.iter_rows(min_row=2, values_only=True) if any("-C0" in str(v) for v in r))
    _want = [f"แนบแล้ว {_rows(p)} แถว, {_size(p)}" for p in (TASK, DRAFT)]
    print("      นับจากไฟล์", _want)
    ck("แนบแล้วบอกจำนวนแถวกับขนาดไฟล์ใต้ช่อง แบบหน้า Completed (พี่ปอนด์ 02/01/2027) ไม่ซ้ำชื่อไฟล์ (พี่ปอนด์ 04/12/2026)", [page.inner_text("#dropTask [data-file]") if page.is_visible("#dropTask [data-file]") else None, page.inner_text("#dropDraft [data-file]") if page.is_visible("#dropDraft [data-file]") else None], _want)
    ck("ไม่มีบรรทัดท้ายหน้า (พี่ปอนด์สั่งเอาออก 04/12/2026)", page.locator("footer").count(), 0)
    ck("หัวช่องใส่ไฟล์ไม่มีเครื่องหมายถูกต่อท้าย (พี่ปอนด์ 04/12/2026)", page.evaluate("() => [...document.querySelectorAll('.drop .t')].map(e => getComputedStyle(e, '::after').content)"), ["none", "none"])
    ck("ขั้นสรุปมี 3 กลุ่ม งาน ประวัติ และงานรายคน (พี่ปอนด์ 04/12/2026)", page.locator("#chips .group > .gl, #chips .group > details > summary > .gl").all_inner_texts(), ["งาน", "ประวัติ", "งานรายคน"])
    ck("ตัวเลขสรุป: 12 แถว งานเก่า 8 (6 มีคน + 2 ว่าง) ทำแล้ว 1 (Status CPA มีแค่ A002) ใหม่ 4 ยังไม่ทำ 11 History 3 (ประวัติเหลือการ์ดเดียว พี่สั่ง 04/12/2026)", chips(page), ["12", "4", "8", "1", "11", "3"])
    ck("การ์ดไม่มีบรรทัดเล็กใต้ตัวเลข (พี่สั่งแยกเป็นการ์ด)", page.locator("#chips .chip .s").count(), 0)
    ck("ไม่มีกล่องรายละเอียด และไฟล์ปกติไม่มีคำเตือนสีแดง (พี่ปอนด์ 04/12/2026)", (page.locator("details:not(.per)").count(), page.locator("#notes p.warn").count()), (0, 0))
    # พี่ปอนด์ 05/12/2026 คอลัมน์ที่ไม่ได้ใช้ขึ้นแถบเหลือง ไม่ตีกลับ ไม่หายเงียบ
    ck("แถบเหลืองบอกคอลัมน์ draftContract ที่ไม่ติดไปไฟล์ผล", page.inner_text("#s4 #unused").strip() if page.locator("#s4 #unused:visible").count() else None, "คอลัมน์ที่ไม่ได้ใช้: Task status, Remark CPA")
    ck("แถบอยู่ขั้นโหลดไฟล์ เหลืองเรียบไม่มีขอบ (พี่ปอนด์ 05/12/2026)", page.eval_on_selector("#s4 #unused", "e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).borderTopStyle]") if page.locator("#s4 #unused").count() else None, ["rgb(255, 250, 230)", "none"])
    names = page.locator("#people label").all_inner_texts()
    ck("รายชื่อจาก Assign เรียงตามจำนวน", [re.split(r"\d", n)[0].strip() for n in names], ["กิ๊ก", "ปีม", "น้อง"])
    ck("ค่าเริ่มต้นติ๊กทุกคน (พี่ปอนด์ 04/12/2026)", sorted(page.locator("#people input:checked").evaluate_all("els => els.map(e => e.value)")), sorted(["กิ๊ก", "ปีม", "น้อง"]))
    ck("บรรทัดแบ่งงานพูดถึงงานใหม่ 4 อย่างเดียว งานเก่าที่ Assign ว่างเติมในไฟล์เงียบ ๆ (พี่ปอนด์ 04/12/2026)", page.inner_text("#share em"), "งานใหม่ 4 งาน แบ่งเป็น")
    ck("ตัวเลขในบรรทัดแบ่งงานรวมได้ 4 เท่างานใหม่", sum(int(x) for x in re.findall(r"(\d+) งาน", page.inner_text("#share"))[1:]), 4)
    ck("ตารางโชว์เฉพาะงานใหม่ 4 (งานเก่าที่ Assign ว่างไม่โชว์ พี่สั่ง 04/12/2026)", page.locator("#tbl tbody tr").count(), 4)
    ck("ข้างชื่อรวมงานเดิมกับงานที่แบ่ง กิ๊ก 2+2 ปีม 3+2 น้อง 1+2 รวม 12", page.locator("#people .c").all_inner_texts(), ["4 งาน", "5 งาน", "3 งาน"])

    print("\n━━ ③ เอาน้องออก เหลือ 2 คน แบ่งเท่ากัน ━━")
    page.uncheck("#people input[value='น้อง']")

    ck("เอาน้องออก บรรทัดแบ่งงานไม่มีน้อง", "น้อง" in page.inner_text("#share"), False)
    ck("ไม่มีปุ่มสุ่มใหม่ (พี่ปอนด์สั่งเอาออก 03/12/2026)", page.locator("#share button").count(), 0)
    ck("ข้างชื่อรวมงานที่เพิ่งแบ่งแล้ว กิ๊ก 2+3 ปีม 3+3 น้อง 1 รวม 12 เท่าแถวใน taskList", page.locator("#people .c").all_inner_texts(), ["5 งาน", "6 งาน", "1 งาน"])

    print("\n━━ ④ แก้ชื่อรายแถว: งานใหม่ N003 ให้ น้อง ━━")
    rows_txt = page.locator("#tbl tbody tr").all_inner_texts()
    n3 = next(i for i, t in enumerate(rows_txt) if code("N", 3) in t)
    before = [page.locator("#tbl tbody tr").nth(i).locator("select").input_value() for i in range(page.locator("#tbl tbody tr").count())]
    ck("ก่อนเลือก น้องไม่ได้ติ๊ก", page.is_checked("#people input[value='น้อง']"), False)
    page.locator("#tbl tbody tr").nth(n3).locator("select").select_option("น้อง")
    ck("เลือกน้องในตารางเอง น้องถูกติ๊กให้ตาม (พี่ปอนด์ 04/12/2026)", page.is_checked("#people input[value='น้อง']"), True)
    after = [page.locator("#tbl tbody tr").nth(i).locator("select").input_value() for i in range(page.locator("#tbl tbody tr").count())]
    ck("แถวอื่นไม่ถูกสุ่มใหม่ เปลี่ยนแค่แถวที่เลือก", [b for i, b in enumerate(before) if i != n3], [x for i, x in enumerate(after) if i != n3])
    ck("ชื่อน้องขึ้นในสรุป 1 งาน", "น้อง 1 งาน" in page.inner_text("#share"), True)
    ck("ข้างชื่อน้องเพิ่มเป็น 2 งาน", page.locator("#people .c[data-n='น้อง']").inner_text(), "2 งาน")
    pick = {}
    for i, t in enumerate(page.locator("#tbl tbody tr").all_inner_texts()):
        c = next(x for x in t.split() if x.startswith("ZZX"))
        pick[c] = page.locator("#tbl tbody tr").nth(i).locator("select").input_value()
    ck("ปุ่มโหลดชื่อไฟล์วันนี้", page.inner_text("#dl"), "ดาวน์โหลดไฟล์ " + OUTNAME)
    ck("ไม่มีคำอธิบายใต้ปุ่มโหลด (พี่ปอนด์ 04/12/2026) ยกเว้นแถบคอลัมน์ที่ไม่ได้ใช้ (พี่ปอนด์ย้ายมา 05/12/2026)", page.locator("#s4 p:not(#unused)").count(), 0)
    page.screenshot(path=str(SHOTS / "cpa_round1.png"), full_page=True)

    name, out = download(page)
    ck("ชื่อไฟล์ที่โหลด", name, OUTNAME)
    print("\n━━ ④ข ตารางงานรายคนบนหน้าเว็บ ชุดเดียวกับรูป (พี่ปอนด์ 04/12/2026) ━━")
    ck("งานรายคนพับไว้ก่อน ตารางยังไม่โชว์ (พี่ปอนด์ 04/12/2026)", (page.locator("#s2 details.per").count(), page.evaluate("() => !!document.querySelector('#s2 details.per')?.open"), page.is_visible("#s2 table.per")), (1, False, False))
    ck("หัวที่พับบอกจำนวนคน", " ".join(page.inner_text("#s2 details.per > summary").split()), "งานรายคน 3 คน")
    if page.locator("#s2 details.per > summary").count():
        page.click("#s2 details.per > summary")
    ck("กดหัวแล้วกางเห็นตาราง", page.is_visible("#s2 table.per"), True)
    ck("ตัวเลขข้างชื่อไม่เป็นก้อนพื้นทึบ (พี่ปอนด์ 04/12/2026)", page.eval_on_selector("#people .person .c", "e => getComputedStyle(e).backgroundColor").replace(" ", "") in ("rgba(0,0,0,0)", "transparent"), True)
    _sel = page.locator("#tbl tbody tr").first.locator("select")
    _sel.select_option(_sel.input_value())  # เปลี่ยนชื่อในตาราง ทำให้สรุปวาดใหม่
    page.locator("#people input").first.click(); page.locator("#people input").first.click()
    ck("ติ๊กชื่อหรือเปลี่ยนคนแล้วยังกางอยู่ ไม่พับกลับเอง", page.is_visible("#s2 table.per"), True)
    ck("มีตารางงานรายคนในขั้นสรุป", page.locator("#s2 table.per").count(), 1)
    if page.locator("#s2 table.per").count():
        ck("หัวตาราง", page.locator("#s2 table.per th").all_inner_texts(), ["ชื่อ", "งานใหม่", "งานทั้งหมด", "ยังไม่ทำ", "วันที่เข้า Draft"])
        prow = [r.split("\t") for r in page.locator("#s2 table.per tbody tr:not(.day)").all_inner_texts()]
        # พี่ปอนด์ 04/12/2026 "ไม่ต้องมีรวมก็ได้ เพราะ CARD โชว์อยู่แล้ว" ยอดรายคนบวกกันต้องเท่าการ์ดแทน
        ck("ไม่มีแถวรวม", [r[0] for r in prow if r[0].strip() == "รวม"], [])
        ck("ยอดรายคนบวกกันเท่าการ์ด งานใหม่ แถวใน taskList ยังไม่ทำ", [sum(int(r[c]) for r in prow) for c in (1, 2, 3)], [int(page.locator(f"#chips .chip{k} .n").first.inner_text()) for k in (".new", "", ".warn")])
    print("\n━━ ④ค ยังไม่ทำแยกวันส่ง Draft ต่อท้ายเป็นคอลัมน์สุดท้าย (พี่ปอนด์เลือก 04/12/2026) ━━")
    # รอบแรกกดชื่อกางเป็นแถวย่อย พี่ว่างง รอบสองเป็นแถบใต้แถว พี่ว่ายังไม่ตอบโจทย์ แล้วเลือกเองว่าให้ต่อท้ายเป็นคอลัมน์สุดท้าย ไม่ต้องกด
    ck("ไม่มีปุ่มกาง ไม่มีแถวย่อย", (page.locator("#s2 table.per button.who").count(), page.locator("#s2 table.per tr.day").count()), (0, 0))
    _cells = page.locator("#s2 table.per tbody tr").evaluate_all("trs => trs.map(t => [t.cells[3].innerText.trim(), [...t.cells[4].querySelectorAll('.dchip')].map(c => c.innerText.replace(/\\s+/g, ' ').trim())])")
    ck("ทุกแถวมีคอลัมน์ที่ 5", page.locator("#s2 table.per tbody tr").evaluate_all("trs => trs.every(t => t.cells.length === 5)"), True)
    ck("ป้ายวันเป็น dd/mm/yyyy พร้อมจำนวนงาน", all(re.fullmatch(r"(\d\d/\d\d/\d{4}|ไม่มีวันที่เข้า Draft) \d+ งาน", t) for _, cs in _cells for t in cs) and any(cs for _, cs in _cells), True)
    ck("ยอดป้ายวันของแต่ละคนรวมเท่ายังไม่ทำของคนนั้น", all(sum(int(t.split()[-2]) for t in cs) == int(n) for n, cs in _cells), True)
    ck("คนที่ไม่มีงานค้าง คอลัมน์สุดท้ายว่าง", all((int(n) == 0) == (len(cs) == 0) for n, cs in _cells), True)
    ck("มีปุ่มโหลดรูปสรุป (พี่ปอนด์ 04/12/2026)", page.locator("#img").count(), 1)
    ck("ป้ายปุ่มรูปตามแบบปุ่มไฟล์ (พี่ปอนด์ 04/12/2026)", " ".join(page.inner_text("#img").split()), "ดาวน์โหลดรูป " + OUTNAME.replace(".xlsx", ".png"))
    if page.locator("#img").count():
        # จดทุกข้อความที่วาดลงรูป (fillText) เพื่อตรวจหัวคอลัมน์ในรูปโดยไม่ต้องอ่านพิกเซล
        page.evaluate("""() => { window.__ct = []; const f = CanvasRenderingContext2D.prototype.fillText;
            CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__ct.push(String(t)); return f.call(this, t, ...a); }; }""")
        with page.expect_download(timeout=20000) as d:
            page.click("#img")
        _ct = page.evaluate("() => window.__ct")
        ck("รูปสรุปมีหัวคอลัมน์รายคน 4 ช่อง ไม่มีค้างเก่าสุด ไม่มีแถวรวม (พี่ปอนด์ 04/12/2026 เอาออก)", ([h for h in ("ชื่อ", "งานใหม่", "งานทั้งหมด", "ยังไม่ทำ") if h in _ct], "ค้างเก่าสุด" in _ct, "รวม" in _ct), (["ชื่อ", "งานใหม่", "งานทั้งหมด", "ยังไม่ทำ"], False, False))
        ck("ชื่อรูปสรุปตามวัน", d.value.suggested_filename, OUTNAME.replace(".xlsx", ".png"))
        png = SHOTS / "cpa_day.png"
        d.value.save_as(png)
        head = png.read_bytes()[:24]
        import struct as _st
        ck("เป็นไฟล์ PNG กว้าง 1920 (คมพอส่งในแชท)", (head[:8] == b"\x89PNG\r\n\x1a\n", _st.unpack(">I", head[16:20])[0]), (True, 1920))
    wb = openpyxl.load_workbook(out)
    ck("ชีต มี How to fill ท้ายสุดแบบ Template (พี่ปอนด์ 04/12/2026)", wb.sheetnames, ["Draft", "SummaryDraft", "History", "SummaryHistory", "How to fill"])
    if "How to fill" in wb.sheetnames:
        _hf = [(r[0].value, r[1].value) for r in wb["How to fill"].iter_rows(min_row=2)]
        ck("How to fill ของไฟล์ผลมีทุกคอลัมน์ของชีต Draft บังคับแค่ Contract Code", ([c for c, _ in _hf][:-2] == [c.value for c in wb["Draft"][1]], [c for c, y in _hf if y == "Yes"]), (True, ["Contract Code"]))
        # พี่ปอนด์ 05/12/2026 สับสนว่า Moved Out Round 1 กับ 2 คืออะไร ท้ายชีตอธิบายสองคอลัมน์ของ History
        _hx = {r[0].value: str(r[2].value or "") for r in wb["How to fill"].iter_rows(min_row=2)}
        ck("How to fill อธิบาย Moved Out Round ว่าวันเดียวกันรอบเดียวกัน และกลับมาแล้วออกอีกวันเป็นรอบ 2",
           ("same day share the same round" in _hx.get("Moved Out Round", ""), "left again on a later day" in _hx.get("Moved Out Round", ""), "Moved Out Date" in _hx), (True, True, True))
    sm = [[c.value for c in r] for r in wb["SummaryDraft"].iter_rows(min_row=3)]  # PivotTable วางที่ A3 ตัวกรองอยู่แถว 1
    D2 = datetime.datetime(2026, 12, 2)
    # Remark ว่าง: ปีม A001 A003 A006 , กิ๊ก A004 , น้อง A005 + N003 (แก้ชื่อเอง) , B001 B002 L001 N001 N002 ตามที่ตารางบนจอแบ่ง ; Submit Date to Draft ทุกแถว 02/12/2026
    cnt = {"ปีม": 3, "กิ๊ก": 1, "น้อง": 1}
    dh, drows = rows_of(wb["Draft"])
    hidden = {str(r[0]).strip().upper(): r[dh.index("Assign")] for r in drows if str(r[0]).strip().upper() in (code("B", 1), code("B", 2))}
    ck("งานเก่าที่ Assign ว่าง (B001 B002) ไม่โชว์ในตาราง แต่ในไฟล์มีชื่อแล้ว", (sorted(hidden), all(hidden.values()), any(k in pick for k in hidden)), (sorted([code("B", 1), code("B", 2)]), True, False))
    for v in list(pick.values()) + list(hidden.values()):
        cnt[v] += 1
    order = {"กิ๊ก": 0, "น้อง": 1, "ปีม": 2}
    want = [["Assign / Submit Date to Draft", "ยังไม่ทำ (Status CPA ว่าง)"]]
    for nm in sorted(cnt, key=lambda n: (-cnt[n], order[n])):
        want += [[nm, cnt[nm]], [D2, cnt[nm]]]
    want += [["รวม", 11]]
    ck("ชีต Summary นับงานที่ Status CPA ว่าง แยกคนแยกวันส่ง Draft", sm, want)
    # ชีตสรุปที่สองจาก History (พี่ปอนด์ 05/12/2026): ทำแล้ว = Status CPA มีค่า แยกคน แล้วแยก Submit Date CPA
    hh, hr = rows_of(wb["History"])
    ck("ชีต History เรียงเหมือน Draft แต่ท้ายสุดเป็น Date Assign , Moved Out Date , Moved Out Round (พี่ปอนด์ 05/12/2026)", (hh[:len([c for c in FRONT6 if c in hh])], hh[-3:]), ([c for c in FRONT6 if c in hh], ["Date Assign", "Moved Out Date", "Moved Out Round"]))  # History เก่าที่ไม่มีบางคอลัมน์ เรียงเท่าที่มี
    _ha, _hs, _hd = hh.index("Assign"), hh.index("Status CPA"), hh.index("Submit Date CPA")
    _done = {}
    for r in hr:
        if r[_hs] is None or str(r[_hs]).strip() == "": continue
        who = str(r[_ha]).strip() if r[_ha] not in (None, "") else "(ยังไม่มีคนรับ)"
        _done.setdefault(who, {}).setdefault(r[_hd], 0); _done[who][r[_hd]] += 1
    ck("History ของเทสมีงานทำแล้วจริง (ประชากรไม่ว่าง)", sum(sum(v.values()) for v in _done.values()) > 0, True)
    _wd = [["Assign / Submit Date CPA", "ทำแล้ว (Status CPA มีค่า)"]]
    for who in sorted(_done, key=lambda w: (w == "(ยังไม่มีคนรับ)", -sum(_done[w].values()), w)):
        _wd.append([who, sum(_done[who].values())])
        _wd += [[k, v] for k, v in sorted(_done[who].items(), key=lambda kv: (kv[0] is None, kv[0] or 0))]
    _wd.append(["รวม", sum(sum(v.values()) for v in _done.values())])
    ws_dn = wb["SummaryHistory"] if "SummaryHistory" in wb.sheetnames else None
    _got = [[c.value for c in r][:2] for r in ws_dn.iter_rows(min_row=3)] if ws_dn else None
    ck("ชีต SummaryHistory นับงานทำแล้วจาก History แยกคนแยก Submit Date CPA", _got, _wd)
    _pd = ws_dn._pivots if ws_dn else []
    ck("ชีต SummaryHistory เป็น PivotTable จริง 1 ตัว", len(_pd), 1)
    if _pd:
        _pt = _pd[0]; _cf = [f.name for f in _pt.cache.cacheFields]
        ck("SummaryHistory เรียงวันที่จากเก่าไปใหม่ (พี่ปอนด์ 05/12/2026)", _pt.pivotFields[_cf.index("Submit Date CPA")].sortType, "ascending")
        ck("PivotTable ที่สอง แถว Assign แล้ว Submit Date CPA กรอง Status CPA ดึงจาก tblHistory", ([_cf[f.x] for f in _pt.rowFields], [_cf[f.fld] for f in _pt.pageFields], _pt.cache.cacheSource.worksheetSource.name), (["Assign", "Submit Date CPA"], ["Status CPA"], "tblHistory"))
        _si = _pt.cache.cacheFields[_cf.index("Status CPA")].sharedItems
        _hidden = [i.h for i in _pt.pivotFields[_cf.index("Status CPA")].items if i.t in (None, "data")]
        ck("ตัวกรองซ่อนเฉพาะช่องว่าง (ช่องว่างอยู่ท้ายรายการ)", (_hidden[-1], any(_hidden[:-1])), (True, False))
        ck("ตัวกรอง SummaryHistory นับค่าใหม่ที่ทีมเติมทีหลัง (Excel จริงไม่นับ Cancel ที่เติมใหม่ 05/12/2026)", bool(_pt.pivotFields[_cf.index("Status CPA")].includeNewItemsInFilter), True)
    ws_sm = wb["SummaryDraft"]
    ck("แถวบนสุดของ Summary เป็นตัวกรอง Status CPA ว่าง", [ws_sm.cell(row=1, column=1).value, ws_sm.cell(row=1, column=2).value], ["Status CPA", "(blank)"])
    ck("วันที่ใน Summary รูปแบบ dd/mm/yyyy", ws_sm.cell(row=5, column=1).number_format, "dd/mm/yyyy")
    pv = ws_sm._pivots
    ck("ชีต Summary เป็น PivotTable จริง 1 ตัว (พี่ปอนด์ 04/12/2026)", len(pv), 1)
    if pv:
        pt = pv[0]; cf = [f.name for f in pt.cache.cacheFields]
        ck("PivotTable แถว Assign แล้ว Submit Date to Draft กรอง Status CPA นับ Contract Code", ([cf[f.x] for f in pt.rowFields], [cf[f.fld] for f in pt.pageFields], [(cf[d.fld], d.subtotal) for d in pt.dataFields]), (["Assign", "Submit Date to Draft"], ["Status CPA"], [("Contract Code", "count")]))
        import zipfile as _zf2, re as _re2
        _st = _zf2.ZipFile(out).read("xl/styles.xml").decode()
        ck("ไฟล์ผลมีชุดสีเดียวกับ Template หัว Summary ฟ้าเท่ากัน (30/12/2026)", "xl/theme/theme1.xml" in _zf2.ZipFile(out).namelist(), True)
        _fmt = dict((int(i), c) for i, c in _re2.findall(r'<numFmt numFmtId="(\d+)" formatCode="([^"]+)"', _st))
        _di = cf.index("Submit Date to Draft")
        ck("SummaryDraft เรียงวันที่จากเก่าไปใหม่ (พี่ปอนด์ 05/12/2026)", pt.pivotFields[_di].sortType, "ascending")
        ck("วันที่ใน PivotTable รูปแบบ dd/mm/yyyy (กติกาวันที่ของพี่ปอนด์)", (_fmt.get(pt.pivotFields[_di].numFmtId), _fmt.get(pt.cache.cacheFields[_di].numFmtId)), ("dd/mm/yyyy", "dd/mm/yyyy"))
        ck("PivotTable คำนวณใหม่เองตอนเปิดไฟล์ และดึงจาก Table tblDraft", (bool(pt.cache.refreshOnLoad), pt.cache.cacheSource.worksheetSource.name), (True, "tblDraft"))
        _rem = cf.index("Status CPA"); _it = pt.cache.cacheFields[_rem].sharedItems
        _blank_at = _it.count - 1 if _it.containsBlank else None  # รายการช่องว่างอยู่ท้ายสุด
        ck("ตัวกรองติ๊กเฉพาะช่องว่าง", ([item.x for item in pt.pivotFields[_rem].items if item.t in (None, "data") and not item.h], _blank_at is not None), ([_blank_at], True))
    _tb = wb["Draft"].tables
    ck("ชีต Draft เป็น Excel Table ชื่อ tblDraft ครอบทุกแถว", dict(_tb.items()), {"tblDraft": "A1:V13"})
    # พี่ปอนด์ 04/12/2026 "เป็น TABLE แบบคลีน ๆ ไม่ต้องมาสลับสีตรงแถว"
    _ts = wb["Draft"].tables["tblDraft"].tableStyleInfo if "tblDraft" in dict(_tb.items()) else None
    ck("Table ไม่สลับสีแถว", (_ts.showRowStripes, _ts.showColumnStripes) if _ts else None, (False, False))
    head, rows = rows_of(wb["Draft"])
    _tc = next(csv.reader(open(TASK, encoding="utf-8-sig")))
    ck("ชีต Draft เรียงคอลัมน์ตามที่พี่ปอนด์สั่ง 05/12/2026 หกคอลัมน์นำหน้า ต่อ taskList ตามเดิม Date Assign ท้ายสุด", head, tpl_order(_tc))
    A, D, ST = head.index("Assign"), head.index("Date Assign"), head.index("Status CPA")
    by = {str(r[0]).strip().upper(): r for r in rows}
    ck("Draft 12 แถว", len(rows), 12)
    ck("A002 ค่าเดิม Assign Date Assign Status CPA", [by[code("A", 2)][i] for i in (A, D, ST)], ["กิ๊ก", datetime.datetime(2026, 12, 1), "Done"])
    ck("ไม่มีคอลัมน์ Remark CPA ในชีต Draft และ History (พี่ปอนด์สั่งเอาออก 04/12/2026)", ["Remark CPA" in head, "Remark CPA" in [c.value for c in wb["History"][1]]], [False, False])
    ck("A003 คีย์ตัวเล็กเว้นวรรคยังได้ ปีม", by[code("A", 3).upper()][A], "ปีม")
    ck("A004 คีย์ซ้ำได้ กิ๊ก", by[code("A", 4)][A], "กิ๊ก")
    news = [by[code(p, n)] for p, n in [("L", 1), ("N", 1), ("N", 2), ("N", 3)]]
    ck("งานใหม่ในไฟล์ตรงกับตารางบนจอ (มีน้อง 1 จากที่แก้เอง)", {code(p, n): by[code(p, n)][A] for p, n in [("L", 1), ("N", 1), ("N", 2), ("N", 3)]}, pick)
    ck("งานใหม่ Date Assign วันนี้", {r[D] for r in news}, {datetime.datetime(TODAY.year, TODAY.month, TODAY.day)})
    ck("B001 งานเก่าที่ Assign ว่าง ได้ชื่อพร้อม Date Assign วันนี้", (by[code("B", 1)][A] is not None, by[code("B", 1)][D]), (True, datetime.datetime(TODAY.year, TODAY.month, TODAY.day)))
    ck("B002 ได้ชื่อด้วย", by[code("B", 2)][A] is not None, True)
    sd = wb["Draft"].cell(row=2, column=head.index("Start Date") + 1)
    ck("Start Date จาก CSV เป็นวันที่จริงไม่มีเวลา รูปแบบ dd/mm/yyyy", (sd.value, sd.number_format), (datetime.datetime(2026, 3, 1), "dd/mm/yyyy"))
    h1 = wb["Draft"].cell(row=1, column=1)
    RED_H, GREY_H = ("FFFDECEC", "FFA80000"), ("FFF2F2F2", "FF5F5B57")
    def tone1(c):
        return (c.fill.fgColor.rgb if c.fill and c.fill.fill_type else None, c.font.color.rgb if c.font and c.font.color else None)
    ck("หัวชีต Draft สีแบบ Template Contract Code แดง ที่เหลือเทา (พี่ปอนด์ 04/12/2026)", [tone1(c) for c in wb["Draft"][1]], [RED_H] + [GREY_H] * (len(head) - 1))
    ck("ฟอนต์หัวกับเนื้อขนาดเท่ากัน (Summary เคยหนาเล็กกว่า)", (h1.font.sz, wb["Draft"].cell(row=2, column=1).font.sz), (12, 12))
    ck("มีตัวกรองครอบทั้งตาราง (ตัวกรองของ Table)", wb["Draft"].tables["tblDraft"].autoFilter.ref if "tblDraft" in dict(wb["Draft"].tables.items()) else wb["Draft"].auto_filter.ref, "A1:V13")
    hh, hr = rows_of(wb["History"])
    ck("History = D001..D003", sorted(r[0] for r in hr), [code("D", n) for n in (1, 2, 3)])
    # ‼️ 05/12/2026 พี่ปอนด์: History ตาม taskList ห้ามตั้งชื่อคอลัมน์เอง (รุ่นเดิมคงหัวเดิม Reject reason โผล่ในไฟล์ผล)
    _dh = [c.value for c in wb["Draft"][1]]
    ck("History คอลัมน์ชุดเดียวกับชีต Draft ต่อด้วย Moved Out Date , Moved Out Round", (hh[:-2] == _dh, hh[-2], hh[-1]), (True, "Moved Out Date", "Moved Out Round"))
    ck("ไฟล์ผลไม่มีคอลัมน์ชื่อเก่า Reject reason ทั้ง Draft และ History (เติมเข้า Rejected Reason แทน)", [h for h in _dh + hh if str(h).strip().lower() == "reject reason"], [])
    ck("ออกจาก Draft ครั้งแรก รอบ 1 ทุกแถว", [r[-1] for r in hr], [1, 1, 1])
    ck("History ค่า Assign Status CPA เดิม + วันที่ย้ายวันนี้", {(r[hh.index("Assign")], r[hh.index("Status CPA")], r[-2]) for r in hr},
       {("กิ๊ก", "Done", datetime.datetime(TODAY.year, TODAY.month, TODAY.day))})
    ck("หัวชีต History สีแบบเดียวกับ Draft", [tone1(c) for c in wb["History"][1]], [RED_H if c.value == "Contract Code" else GREY_H for c in wb["History"][1]])
    _f = [c for c in FRONT6 if c in hh]; ck("History เรียงคอลัมน์หลักนำหน้าแบบ Draft (ลำดับใหม่ 05/12/2026)", hh[:len(_f)], _f)

    print("\n━━ ⑤ รอบสอง: ใช้ไฟล์ผลรอบแรกเป็นไฟล์เดิม ━━")
    put(page, "#dropDraft", out)
    page.wait_for_function("() => document.querySelector('#chips .chip .n') && document.querySelectorAll('#chips .chip .n')[1].textContent.trim() === '0'", timeout=10000)
    ck("รอบสอง แถว งานเก่า ใหม่ ยังไม่ทำ History Reject", chips(page), ["12", "0", "12", "1", "11", "3"])
    ck("ไม่มีงานใหม่ บรรทัดแบ่งงานเขียนสั้น ๆ (พี่ปอนด์ 04/12/2026 \"วันนี้ไม่มีงานใหม่ แค่นี้พอ\")", page.inner_text("#share").strip(), "วันนี้ไม่มีงานใหม่")
    name2, out2 = download(page)
    wb2 = openpyxl.load_workbook(out2)
    h2, r2 = rows_of(wb2["Draft"])
    by2 = {str(r[0]).strip().upper(): r for r in r2}
    ck("ชื่อคนรอบแรกติดมาครบ", [by2[k][h2.index("Assign")] for k in sorted(by)], [by[k][A] for k in sorted(by)])
    ck("History รอบสองยัง 3 แถว", wb2["History"].max_row - 1, 3)

    print("\n━━ ⑥ เพิ่มคนใหม่ได้ เอาออกได้ เว็บจำไว้รอบหน้า ━━")
    # พี่ปอนด์ 04/12/2026: ชื่อจากไฟล์เป็นประวัติในคอลัมน์ Assign เอาออกไม่ได้ เอาออกได้เฉพาะชื่อที่เพิ่มในเว็บ (เคยลองให้เอาออกได้ทุกคนแล้วงง)
    ck("ชื่อที่มาจากไฟล์ไม่มีปุ่มเอาออก", page.locator("#people .person .x").count(), 0)
    ck("ไม่มีคำว่า null บนจอขั้นแบ่งงาน (พี่ปอนด์เจอ 04/12/2026)", "null" in page.inner_text("#s3"), False)
    page.fill("#newName", "ฟ้า")
    page.press("#newName", "Enter")
    _x = page.locator("#people .person .x")
    ck("ชื่อที่เพิ่มเองมีปุ่ม × คนเดียว", _x.count(), 1)
    if _x.count():
        _x.first.hover()
        _c = page.eval_on_selector("#people .person .x", "e => getComputedStyle(e).color").replace(" ", "")
        ck("ชี้ปุ่ม × แล้วไม่เป็นสีแดง (พี่ปอนด์ 04/12/2026)", _c == "rgb(200,16,46)", False)
        page.mouse.move(0, 0)
    ck("ชื่อใหม่ขึ้นและติ๊กให้แล้ว", page.is_checked("#people input[value='ฟ้า']"), True)
    page.reload()
    page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    put(page, "#dropTask", TASK)
    put(page, "#dropDraft", DRAFT)
    page.wait_for_selector("#s3:not([hidden])", timeout=10000)
    ck("เปิดหน้าใหม่ ยังจำชื่อที่เพิ่ม และกลับไปติ๊กทุกคนตามค่าเริ่มต้น", sorted(page.locator("#people input:checked").evaluate_all("els => els.map(e => e.value)")), sorted(["ปีม", "กิ๊ก", "น้อง", "ฟ้า"]))
    tot = {n: int(page.locator(f"#people .c[data-n='{n}']").inner_text().split()[0]) for n in ("กิ๊ก", "ปีม", "น้อง", "ฟ้า")}
    ck("6 งานที่ต้องแบ่ง 4 คน ฟ้าได้ 1 หรือ 2 งาน รวมทุกคนยัง 12", (tot["ฟ้า"] in (1, 2), sum(tot.values())), (True, 12))
    # พี่ปอนด์ 04/12/2026 "งานรายคนควรขึ้น 10" คนในรายชื่อที่ 0 งานต้องขึ้นในงานรายคนด้วย
    page.fill("#newName", "เมฆ")
    page.press("#newName", "Enter")
    page.uncheck("#people input[value='เมฆ']")
    page.wait_for_timeout(300)
    ck("เมฆไม่ได้ติ๊ก 0 งาน", page.locator("#people .c[data-n='เมฆ']").inner_text(), "0 งาน")
    ck("งานรายคนนับคนเท่ารายชื่อ รวมคน 0 งาน", " ".join(page.inner_text("#s2 details.per > summary").split()), f"งานรายคน {page.locator('#people .person').count()} คน")
    page.click("#people button[aria-label='เอาชื่อ เมฆ ออก']")
    page.click("#people button[aria-label='เอาชื่อ ฟ้า ออก']")
    ck("เอาชื่อที่เพิ่มออกแล้วหาย เหลือชื่อจากไฟล์ ไม่มี null", (page.locator("#people input[value='ฟ้า']").count(), page.locator("#people .person").count(), page.locator("#people button").count(), "null" in page.inner_text("#s3")), (0, 3, 0, False))

    print("\n━━ ⑥ข คนเดียวค้างหลายวัน: เว็บโชว์ 3 วันเก่าสุด กด +N วัน กางครบ รูปมีครบทุกวัน (พี่ปอนด์ 04/12/2026) ━━")
    _many = {"ZZXA001": "2026-11-25", "ZZXA003": "2026-11-26", "ZZXA006": "2026-11-27", "ZZXB001": "2026-11-28", "ZZXB002": "2026-11-29"}
    _rows = list(csv.reader(open(TASK, encoding="utf-8-sig")))
    _si = _rows[0].index("Submit Date to Draft")
    for r in _rows[1:]:
        if r[0][:7].upper() in _many: r[_si] = _many[r[0][:7].upper()]
    TASKM = TMP / "many" / "taskList.csv"; TASKM.parent.mkdir(exist_ok=True)
    with open(TASKM, "w", encoding="utf-8-sig", newline="") as f: csv.writer(f).writerows(_rows)
    _dw = openpyxl.load_workbook(DRAFT); _ws = _dw["Draft"]; _h = [c.value for c in _ws[1]]
    for row in _ws.iter_rows(min_row=2):
        k = str(row[0].value)[:7].upper()
        if k in _many:
            row[_h.index("Submit Date to Draft")].value = _many[k]
            if k in ("ZZXB001", "ZZXB002"): row[_h.index("Assign")].value = "ปีม"
    DRAFTM = TMP / "many" / "draftContract.xlsx"; _dw.save(DRAFTM)
    page.reload()
    page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    put(page, "#dropTask", TASKM)
    put(page, "#dropDraft", DRAFTM)
    page.wait_for_selector("#s3:not([hidden])", timeout=10000)
    page.click("#s2 details.per > summary")
    # จอกว้างโชว์ 6 วันก่อนพับ (พี่ปอนด์ 05/12/2026 หน้ากว้างขึ้น) แล้วข้อถัดไปวัดที่จอแคบ 3 วันแบบเดิม
    _row = page.locator("#s2 table.per tbody tr", has=page.locator("td", has_text="ปีม")).first
    _dn = len(_row.locator(".dchip").all_inner_texts())
    ck("จอกว้างโชว์วันที่เข้า Draft ได้ถึง 6 วันก่อนพับ (ปีมมี 3 วันขึ้นไป)", (_dn > 3 or _row.locator("button.dmore").count() == 0, _dn <= 6), (True, True))
    page.set_viewport_size({"width": 1000, "height": 900}); page.locator("#people input").first.click(); page.locator("#people input").first.click()
    _row = page.locator("#s2 table.per tbody tr", has=page.locator("td", has_text="ปีม")).first
    _n = int(_row.locator("td").nth(3).inner_text())
    _c0 = [" ".join(t.split()) for t in _row.locator(".dchip").all_inner_texts()]
    _more = _row.locator("button.dmore")
    ck("ค้างหลายวันโชว์ 3 วันเก่าสุดก่อน (วันเก่าสุดขึ้นก่อน) แล้วมีปุ่มที่ยังไม่กาง", (_c0[:1], len(_c0), _more.get_attribute("aria-expanded") if _more.count() else None), (["25/11/2026 1 งาน"], 3, "false"))
    ck("ปุ่มบอกจำนวนวันที่ซ่อน", re.fullmatch(r"\+\d+ วัน", " ".join(_more.inner_text().split())) is not None if _more.count() else False, True)
    if _more.count():
        _hid = int(_more.inner_text().split()[0][1:])
        _more.click()
        _row = page.locator("#s2 table.per tbody tr", has=page.locator("td", has_text="ปีม")).first
        _c1 = [" ".join(t.split()) for t in _row.locator(".dchip").all_inner_texts()]
        ck("กด +N วัน แล้วกางครบทุกวัน ยอดรวมเท่ายังไม่ทำ ปุ่มเปลี่ยนเป็นย่อ", (len(_c1), sum(int(t.split()[-2]) for t in _c1), " ".join(_row.locator("button.dmore").inner_text().split())), (3 + _hid, _n, "ย่อ"))
        page.locator("#people input").first.click(); page.locator("#people input").first.click()
        _row = page.locator("#s2 table.per tbody tr", has=page.locator("td", has_text="ปีม")).first
        ck("ติ๊กชื่อแล้วตารางวาดใหม่ ยังกางอยู่", _row.locator(".dchip").count(), 3 + _hid)
        page.evaluate("""() => { window.__ct = []; const f = CanvasRenderingContext2D.prototype.fillText;
            CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__ct.push(String(t)); return f.call(this, t, ...a); }; }""")
        with page.expect_download(timeout=20000) as d:
            page.click("#img")
        d.value.save_as(SHOTS / "cpa_day_many.png")
        _ct = page.evaluate("() => window.__ct")
        ck("รูปมีหัว วันที่เข้า Draft และมีทุกวันของคนที่ค้างหลายวัน", ("วันที่เข้า Draft" in _ct, all(any(t.startswith(c.split()[0]) for t in _ct) for c in _c1)), (True, True))

    print("\n━━ ⑥จ ชื่อที่ไม่มีงานใน Draft ไม่ขึ้น ขึ้นได้ตอนเพิ่มจากเว็บ (พี่ปอนด์ 05/12/2026)")
    # พี่ปอนด์: "ในข้อมูลไม่มี BDT เลย ไม่ควรแสดงขึ้นมา" ชื่อนั้นอยู่แค่ในชีต History รุ่นเดิมนับชื่อจากทุกชีต
    _hw = openpyxl.load_workbook(DRAFT)
    _dws = _hw[_hw.sheetnames[0]]
    _hh = [c.value for c in _dws[1]]
    _hs = _hw.create_sheet("History")
    _hs.append(_hh)
    _hr = [None] * len(_hh); _hr[0] = code("H", 1); _hr[_hh.index("Assign")] = "คนในประวัติ"; _hr[_hh.index("Reject reason")] = "เหตุสมมติจากชื่อเก่า"
    _hs.append(_hr)
    _hs.append(list(_hr))   # History ซ้ำทุกช่อง (ไฟล์จริงของทีมมี 51 แถว พี่ปอนด์เคาะ 05/12/2026 เหลือแถวเดียว)
    DRAFTH = TMP / "histname" / "draftContract.xlsx"; DRAFTH.parent.mkdir(exist_ok=True)
    _hw.save(DRAFTH)
    page.reload()
    page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    put(page, "#dropTask", TASK)
    put(page, "#dropDraft", DRAFTH)
    page.wait_for_selector("#s3:not([hidden])", timeout=10000)
    _pv = page.locator("#people input").evaluate_all("els => els.map(e => e.value)")
    ck("ชื่อที่อยู่แค่ใน History ไม่ขึ้นในขั้นแบ่งงาน", "คนในประวัติ" in _pv, False)
    ck("ชื่อที่มีงานใน Draft ยังขึ้นครบ", sorted(x for x in _pv if x in ("กิ๊ก", "ปีม", "น้อง")), sorted(["กิ๊ก", "ปีม", "น้อง"]))
    ck("ชื่อที่อยู่แค่ใน History ไม่ขึ้นในงานรายคน", "คนในประวัติ" in page.text_content("#chips"), False)
    ck("History ของเทสมีชื่อนั้นจริง (ประชากรไม่ว่าง)", page.inner_text("#chips").count("แถวใน History") == 1 and _hs.max_row == 3, True)
    ck("History ซ้ำทุกช่อง บอกว่าเก็บไว้แถวเดียว ไม่ตัดเงียบ", page.locator("#notes .note", has_text="History มีแถวซ้ำกันทุกช่อง").all_inner_texts(),
       ["History มีแถวซ้ำกันทุกช่อง 1 แถว เก็บไว้แถวเดียว"])
    _fn, _fo = download(page)
    _hw2 = openpyxl.load_workbook(_fo)
    _hh2, _hr2 = rows_of(_hw2["History"])
    ck("History: ค่าในคอลัมน์ชื่อเก่า Reject reason ย้ายมาอยู่ Rejected Reason (พี่ปอนด์ 05/12/2026)",
       ([r[_hh2.index("Rejected Reason")] for r in _hr2 if r[0] == code("H", 1)], "Reject reason" in _hh2), (["เหตุสมมติจากชื่อเก่า"], False))
    ck("ไฟล์ผล History รหัสที่ซ้ำทุกช่องเหลือแถวเดียว รอบ 1", [(r[_hh2.index("Moved Out Round")]) for r in _hr2 if r[0] == code("H", 1)], [1])
    page.fill("#newName", "คนในประวัติ"); page.click("#addName"); page.wait_for_timeout(300)
    _pv2 = page.locator("#people input").evaluate_all("els => els.map(e => e.value)")
    ck("เพิ่มชื่อนั้นจากเว็บ ขึ้นในขั้นแบ่งงานพร้อมปุ่มเอาออก", ("คนในประวัติ" in _pv2, page.locator("#people label:has-text('คนในประวัติ') button.x").count()), (True, 1))
    ck("เพิ่มจากเว็บแล้ว ขึ้นในงานรายคนด้วย", "คนในประวัติ" in page.text_content("#chips"), True)
    page.click("#people label:has-text('คนในประวัติ') button.x"); page.wait_for_timeout(300)
    ck("กดเอาออกแล้วหายอีกครั้ง", "คนในประวัติ" in page.locator("#people input").evaluate_all("els => els.map(e => e.value)"), False)

    print("\n━━ ⑥ฉ บันทึกทับไฟล์ draftContract ที่แนบ (พี่ปอนด์ 05/12/2026) ━━")
    # เทสกดหน้าต่างเลือกไฟล์ของระบบไม่ได้ จึงแทน showOpenFilePicker ด้วยไฟล์ในพื้นที่ของเบราว์เซอร์ (OPFS) ที่มี createWritable จริง
    import base64 as _b64
    _ctx2 = br.new_context(accept_downloads=True, viewport={"width": 1280, "height": 900})
    def _sec6f():
        _ctx2.add_init_script("""(() => {
          window.__pickName = 'draftContract.xlsx'; window.__closeFail = '';
          window.showOpenFilePicker = async () => {
            const root = await navigator.storage.getDirectory();
            const h = await root.getFileHandle(window.__pickName);
            if (window.__closeFail) { const real = h.createWritable.bind(h);
              h.createWritable = async () => { const w = await real(); const c = w.close.bind(w);
                w.close = async () => { await w.abort(); throw new DOMException('locked', window.__closeFail); }; return w; }; }
            return [h]; };
        })()""")
        _pg = _ctx2.new_page()
        _pg.goto(URL); _pg.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
        _src = _b64.b64encode(DRAFT.read_bytes()).decode()
        _pg.evaluate("""async ([b, n]) => { const root = await navigator.storage.getDirectory(); const h = await root.getFileHandle(n, { create: true });
          const w = await h.createWritable(); await w.write(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))); await w.close(); }""", [_src, "draftContract.xlsx"])
        put(_pg, "#dropTask", TASK)
        ck("แนบผ่านช่องเลือกไฟล์เดิม (ไม่มีที่จับไฟล์) ไม่โชว์ปุ่มบันทึกทับ", (_pg.is_visible("#save")), False)
        _pg.click("#dropDraft")
        _pg.wait_for_function("() => document.querySelector('#dropDraft').matches('.done,.bad')", timeout=15000)
        _pg.wait_for_selector("#s4:not([hidden])", timeout=10000)
        ck("เลือกไฟล์ด้วยตัวเลือกที่บันทึกทับได้ ปุ่มบันทึกทับอยู่บนสุดเหนือปุ่มดาวน์โหลด บอกชื่อไฟล์",
           (_pg.is_visible("#save"), " ".join(_pg.inner_text("#save").split()), _pg.evaluate("document.querySelector('#save').compareDocumentPosition(document.querySelector('#dl')) & 4")),
           (True, "บันทึกทับไฟล์ draftContract.xlsx", 4))
        ck("มีปุ่มบันทึกทับแล้ว ปุ่มดาวน์โหลดเป็นปุ่มรอง (พื้นขาว)", _pg.evaluate("getComputedStyle(document.querySelector('#dl')).backgroundColor") in ("rgb(255, 255, 255)",), True)
        ck("ก่อนกดไม่มีข้อความใต้ปุ่ม (พี่ปอนด์ 04/12/2026 ไม่เอาคำอธิบายใต้ปุ่มโหลด)", _pg.is_visible("#saveNote"), False)
        # พี่ปอนด์ 05/12/2026: กดแล้วต้องถามยืนยันก่อน
        # พี่ปอนด์ 05/12/2026: ปุ่มบันทึกทับกับปุ่มดาวน์โหลดต้องมีช่องไฟ
        _gap = _pg.evaluate("document.querySelector('#dl').getBoundingClientRect().top - document.querySelector('#save').getBoundingClientRect().bottom")
        ck("ปุ่มบันทึกทับกับปุ่มดาวน์โหลดมีช่องไฟ 10 px ขึ้นไป", _gap >= 10, True)
        _pg.click("#save"); _pg.wait_for_timeout(300)
        ck("กดบันทึกทับแล้วถามยืนยันพร้อมชื่อไฟล์ ปุ่มยกเลิกรับโฟกัสก่อน", (_pg.is_visible("#saveAsk"), _pg.inner_text("#saveAskName"), _pg.evaluate("document.activeElement.id")), (True, "draftContract.xlsx", "saveAskNo"))
        ck("ข้อความในหน้าต่างยืนยันตามที่พี่ปอนด์ขอ 05/12/2026", " ".join(_pg.inner_text("#saveAsk .msg").split()), "ไฟล์เดิมจะถูกแทนที่ สามารถกดย้อนกลับได้ภายหลัง")
        _pg.click("#saveAskNo"); _pg.wait_for_timeout(500)
        _sz0 = _pg.evaluate("""async (n) => { const root = await navigator.storage.getDirectory(); return (await (await root.getFileHandle(n)).getFile()).size; }""", "draftContract.xlsx")
        ck("กดยกเลิก ไฟล์ไม่ถูกแก้ ไม่มีข้อความ", (_pg.is_visible("#saveAsk"), _sz0, _pg.is_visible("#saveNote")), (False, DRAFT.stat().st_size, False))
        _pg.click("#save"); _pg.wait_for_timeout(300); _pg.keyboard.press("Escape"); _pg.wait_for_timeout(400)
        ck("กด Esc ที่หน้าต่างยืนยัน = ยกเลิก", (_pg.is_visible("#saveAsk"), _pg.is_visible("#saveNote")), (False, False))
        _pg.click("#save"); _pg.click("#saveAskYes")
        _pg.wait_for_function("() => /แล้ว|ไม่ได้|ไม่สำเร็จ/.test(document.querySelector('#saveNote').textContent)", timeout=30000)
        ck("กดแล้วบอกว่าบันทึกทับแล้ว", _pg.inner_text("#saveNote").startswith("บันทึกทับ draftContract.xlsx แล้ว"), True)
        _got = _pg.evaluate("""async (n) => { const root = await navigator.storage.getDirectory(); const f = await (await root.getFileHandle(n)).getFile();
          const u = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }""", "draftContract.xlsx")
        _over = TMP / "over" / "draftContract.xlsx"; _over.parent.mkdir(exist_ok=True); _over.write_bytes(_b64.b64decode(_got))
        _ow = openpyxl.load_workbook(_over)
        _oh, _orows = rows_of(_ow["Draft"])
        ck("ไฟล์ที่ถูกเขียนทับคือไฟล์ผลวันนี้ ห้าชีต ทุกงานมีคนรับ", (_ow.sheetnames, len(_orows), all(r[_oh.index("Assign")] for r in _orows if r[0])),
           (["Draft", "SummaryDraft", "History", "SummaryHistory", "How to fill"], 12, True))
        # พี่ปอนด์ 05/12/2026: ต้องย้อนกลับที่ทับได้
        ck("บันทึกทับแล้วมีปุ่มย้อนกลับ", (_pg.is_visible("#undoSave"), " ".join(_pg.inner_text("#undoSave").split())), (True, "ย้อนกลับไฟล์ก่อนบันทึกทับ draftContract.xlsx"))
        _pg.click("#undoSave")
        _pg.wait_for_function("() => /ย้อนกลับ.*แล้ว|ย้อนกลับไม่/.test(document.querySelector('#saveNote').textContent)", timeout=30000)
        _back = _pg.evaluate("""async (n) => { const root = await navigator.storage.getDirectory(); const f = await (await root.getFileHandle(n)).getFile();
          const u = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }""", "draftContract.xlsx")
        ck("ย้อนกลับแล้วไฟล์บนเครื่องกลับเป็นไฟล์เดิมทุกไบต์ ปุ่มย้อนกลับหายไป", (_b64.b64decode(_back) == DRAFT.read_bytes(), _pg.is_visible("#undoSave")), (True, False))
        # ไฟล์เปิดค้างใน Excel: ปิดตัวเขียนไม่ได้ ต้องบอกให้ปิดไฟล์ และไฟล์เดิมต้องไม่ถูกแก้
        _pg.evaluate("""async ([b, n]) => { const root = await navigator.storage.getDirectory(); const h = await root.getFileHandle(n, { create: true });
          const w = await h.createWritable(); await w.write(Uint8Array.from(atob(b), (c) => c.charCodeAt(0))); await w.close(); window.__closeFail = 'NoModificationAllowedError'; }""", [_src, "draftContract.xlsx"])
        _pg.click("#dropDraft")
        _pg.wait_for_function("() => document.querySelector('#dropDraft').matches('.done,.bad')", timeout=15000)
        _pg.click("#save"); _pg.click("#saveAskYes")
        _pg.wait_for_function("() => /ไม่ได้|ไม่สำเร็จ/.test(document.querySelector('#saveNote').textContent)", timeout=30000)
        ck("ไฟล์เปิดค้างใน Excel บอกให้ปิดไฟล์ และบอกว่าไฟล์เดิมยังไม่ถูกแก้", ("Excel" in _pg.inner_text("#saveNote"), "ไฟล์เดิมยังไม่ถูกแก้" in _pg.inner_text("#saveNote")), (True, True))
        _same = _pg.evaluate("""async (n) => { const root = await navigator.storage.getDirectory(); return (await (await root.getFileHandle(n)).getFile()).size; }""", "draftContract.xlsx")
        ck("ไฟล์เดิมขนาดเท่าเดิม ไม่ถูกเขียนครึ่ง ๆ", _same, DRAFT.stat().st_size)
        ck("ปุ่มบันทึกทับกดได้อีกหลังพลาด", _pg.is_enabled("#save"), True)
        # แนบ CSV ผ่านตัวเลือก: เขียน xlsx ทับ csv ไม่ได้ ไม่โชว์ปุ่ม
        _pg.evaluate("""async () => { const root = await navigator.storage.getDirectory(); const h = await root.getFileHandle('draftContract.csv', { create: true });
          const w = await h.createWritable(); await w.write('Contract Code,Assign\\nZZXA001-2026-C001-0001,ปีม\\n'); await w.close(); window.__pickName = 'draftContract.csv'; window.__closeFail = ''; }""")
        _pg.click("#dropDraft")
        # ‼️ ช่องแนบเป็น .done จากไฟล์ก่อนหน้าอยู่แล้ว ต้องรอจนชื่อไฟล์เป็น CSV ด้วย ไม่งั้นตัวรอผ่านทันที (ตกสลับ 3 ใน 7 รอบ เทสยาว 05/12/2026)
        _pg.wait_for_function("() => { const b = document.querySelector('#dropDraft'); return b.title === 'draftContract.csv' && b.matches('.done,.bad'); }", timeout=15000)
        ck("แนบ CSV ไม่โชว์ปุ่มบันทึกทับ", _pg.is_visible("#save"), False)
    try:
        _sec6f()
    except Exception as _e:   # รุ่นที่ไม่มีตัวเลือกไฟล์แบบใหม่จะค้างรอ ให้นับเป็นข้อไม่ผ่าน ไม่ใช่เทสล้ม
        ck("หมวดบันทึกทับทำได้จนจบ", type(_e).__name__ + ": " + str(_e).splitlines()[0][:120], "จบ")
    _ctx2.close()
    # Add shortcut ที่ตัวไฟล์บน SharePoint ได้ไฟล์ .url ไม่ใช่ Excel (ฟ้ากดเอง 05/12/2026) ต้องบอกคนใช้ตรง ๆ ไม่ใช่บอกว่าขาดคอลัมน์
    _url = TMP / "sc" / "draftContract.xlsx.url"; _url.parent.mkdir(exist_ok=True)
    _url.write_bytes(b"[InternetShortcut]\r\nURL=https://example.sharepoint.com/sites/x/Shared%20Documents/draftContract.xlsx?web=1\r\n")
    page.set_input_files("#dropDraft input", str(_url)); page.wait_for_timeout(1500)
    _ut = page.inner_text("body")
    ck("แนบไฟล์ทางลัด .url บอกว่าเป็นแค่ลิงก์ ให้ Add shortcut ที่โฟลเดอร์ ไม่บอกว่าขาดคอลัมน์",
       ("เป็นแค่ลิงก์" in _ut, "Add shortcut ที่โฟลเดอร์" in _ut, "ไม่พบคอลัมน์" in _ut), (True, True, False))
    page.set_input_files("#dropDraft input", str(DRAFT)); page.wait_for_function("() => document.querySelector('#dropDraft').matches('.done,.bad')", timeout=15000)

    print("\n━━ ⑥ง หน้ากว้างขึ้น และตารางแบ่งงานพับได้เมื่องานเยอะ (พี่ปอนด์ 05/12/2026) ━━")
    page.set_viewport_size({"width": 1280, "height": 900})
    page.reload()
    page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    put(page, "#dropTask", TASK)
    put(page, "#dropDraft", DRAFT)
    page.wait_for_selector("#s3:not([hidden])", timeout=10000)
    _mw = page.evaluate("document.querySelector('main').getBoundingClientRect().width")
    ck("จอ 1280 หน้ากว้างเกือบเต็มจอ (เดิม 880)", _mw >= 1200, True)
    ck("ช่องเพิ่มชื่อคนไม่ยืดตามหน้า (ไม่เกิน 560 px)", page.evaluate("document.querySelector('.add').getBoundingClientRect().width") <= 560, True)
    ck("งาน 4 แถว ตารางแบ่งงานกางไว้ บอกจำนวนงานที่หัวกล่อง", (page.evaluate("document.querySelector('#tblBox').open"), " ".join(page.inner_text("#tblBox > summary").split())), (True, "งานรายสัญญา 4 งาน"))
    page.set_viewport_size({"width": 1920, "height": 1000})
    _mw2 = page.evaluate("document.querySelector('main').getBoundingClientRect().width")
    ck("จอ 1920 หน้ากว้าง 1360 ไม่ชิดขอบจอ", round(_mw2), 1360)
    page.set_viewport_size({"width": 1280, "height": 900})
    # งานใหม่ 25 แถว (เกิน 20) พับไว้ก่อน
    _rows = list(csv.reader(open(TASK, encoding="utf-8-sig")))
    _h = _rows[0]; _sd = _h.index("Submit Date to Draft")
    for n in range(1, 26):
        r = [""] * len(_h); r[0] = code("P", n); r[_sd] = "2026-12-01"; _rows.append(r)
    TASKB = TMP / "big" / "taskList.csv"; TASKB.parent.mkdir(exist_ok=True)
    with open(TASKB, "w", newline="", encoding="utf-8-sig") as f: csv.writer(f).writerows(_rows)
    put(page, "#dropTask", TASKB)
    page.wait_for_function("() => document.querySelector('#tblCnt').textContent.includes('29')", timeout=10000)
    ck("งานใหม่ 29 แถว ตารางแบ่งงานพับไว้ก่อน แต่บรรทัดแบ่งงานรายคนยังเห็น", (page.evaluate("document.querySelector('#tblBox').open"), page.is_visible("#share")), (False, True))
    ck("พับอยู่ยังไม่สร้างแถว (งานหลักแสนจะไม่ค้าง 05/12/2026)", page.locator("#tbl tbody tr").count(), 0)
    page.click("#tblBox > summary")
    # พี่ปอนด์ 05/12/2026: ไม่เอาแถบเลื่อนในกล่อง ตารางยาวลงตามหน้าแบบงานรายคน หัวตารางค้างตอนเลื่อนหน้า
    ck("กดแล้วกาง ไม่มีแถบเลื่อนในกล่อง หัวตารางค้างด้านบน", (page.evaluate("document.querySelector('#tblBox').open"), page.evaluate("getComputedStyle(document.querySelector('#tbl thead th')).position"), page.evaluate("(() => { const w = document.querySelector('.tblwrap'); return w.scrollHeight > w.clientHeight + 1; })()")), (True, "sticky", False))
    ck("หัวกล่องชื่อ งานรายสัญญา เข้าชุดกับ งานรายคน (พี่ปอนด์ 05/12/2026)", page.inner_text("#tblBox > summary .gl"), "งานรายสัญญา")
    ck("หัวคอลัมน์แรกบอกว่าเป็นแถวไหนใน taskList", page.locator("#tbl thead th").first.inner_text(), "Row in taskList")
    ck("ช่องค้นหาทุกคอลัมน์ 4 ช่อง", page.locator("#tbl thead input[type=search]").evaluate_all("els => els.map(e => e.dataset.q)"), ["n", "code", "loc", "who"])
    page.fill("#tbl input[data-q=code]", code("P", 7)); page.wait_for_timeout(200)
    ck("ค้น Contract Code เหลือแถวเดียว โฟกัสยังอยู่ในช่องค้น", (page.locator("#tbl tbody tr select").count(), page.evaluate("document.activeElement?.dataset?.q")), (1, "code"))
    page.fill("#tbl input[data-q=code]", "zzxp0"); page.fill("#tbl input[data-q=n]", "1"); page.wait_for_timeout(200)
    _rn = [int(t.split()[0]) for t in page.locator("#tbl tbody tr").all_inner_texts()]
    ck("ค้นหลายช่องพร้อมกัน ต้องตรงทุกช่อง ตัวพิมพ์เล็กใหญ่ไม่มีผล", (len(_rn) > 0, all("1" in str(n) for n in _rn)), (True, True))
    page.fill("#tbl input[data-q=n]", ""); page.fill("#tbl input[data-q=who]", "ไม่มีชื่อนี้"); page.wait_for_timeout(200)
    ck("ค้นไม่เจอ บอกว่าไม่พบ", page.inner_text("#tbl tbody").strip(), "ไม่พบงานที่ตรงกับคำค้น")
    for _k in ("code", "who"): page.fill(f"#tbl input[data-q={_k}]", "")
    page.wait_for_timeout(200)
    page.locator("#people input").first.click(); page.locator("#people input").first.click()
    ck("ติ๊กชื่อแล้ววาดตารางใหม่ ยังกางอยู่ตามที่กดเอง", page.evaluate("document.querySelector('#tblBox').open"), True)
    ck("กางแล้วสร้างครบ 29 แถว", page.locator("#tbl tbody tr").count(), 29)
    # งานใหม่ 1,205 แถว (เกิน 1,000) โชว์ 1,000 แถวแรก บอกจำนวนที่เหลือ ไฟล์ผลมีครบ
    for n in range(26, 1206):
        r = [""] * len(_h); r[0] = code("Q", n); r[_sd] = "2026-12-01"; _rows.append(r)
    TASKC = TMP / "big2" / "taskList.csv"; TASKC.parent.mkdir(exist_ok=True)   # ‼️ path ใหม่ ใส่ path เดิมซ้ำเบราว์เซอร์ไม่ส่งเหตุการณ์เปลี่ยนไฟล์
    with open(TASKC, "w", newline="", encoding="utf-8-sig") as f: csv.writer(f).writerows(_rows)
    put(page, "#dropTask", TASKC)
    page.wait_for_function("() => document.querySelector('#tblCnt').textContent.includes('1,209')", timeout=20000)
    if not page.evaluate("document.querySelector('#tblBox').open"): page.click("#tblBox > summary")
    page.wait_for_function("() => document.querySelectorAll('#tbl tbody tr').length > 0", timeout=20000)
    ck("งาน 1,209 แถว โชว์ 1,000 แถวแรกกับแถวบอกที่เหลือ 209 งาน", (page.locator("#tbl tbody tr select").count(), " ".join(page.inner_text("#tbl tr.more").split()) if page.locator("#tbl tr.more").count() else None), (1000, "แสดง 1,000 งานแรก อีก 209 งานแบ่งให้แล้วตามจำนวนด้านบน อยู่ในไฟล์ผลครบ"))
    page.fill("#tbl input[data-q=code]", code("Q", 1180)); page.wait_for_timeout(300)
    ck("ค้นเจองานที่อยู่เกิน 1,000 แถวแรก (ค้นจากทุกงาน)", page.locator("#tbl tbody tr select").count(), 1)
    page.fill("#tbl input[data-q=code]", ""); page.wait_for_timeout(300)
    _, _outb = download(page)
    _wb = openpyxl.load_workbook(_outb, read_only=True); _ws = _wb["Draft"]; _hd = [c.value for c in next(_ws.iter_rows(max_row=1))]; _ai = _hd.index("Assign")
    _cnt = sum(1 for r in _ws.iter_rows(min_row=2, values_only=True) if str(r[0]).startswith("ZZXQ") and r[_ai])
    ck("ไฟล์ผลมีงานใหม่ครบ 1,180 แถวของชุด Q และทุกแถวมีคนรับ", _cnt, 1180)

    print("\n━━ ⑥ค taskList ปี พ.ศ. แบบไฟล์จริงจาก SMT (2569-12-02) แปลงเป็น ค.ศ. (พี่ปอนด์สั่ง 04/12/2026) ━━")
    _rb = list(csv.reader(open(TASK, encoding="utf-8-sig")))
    _rb = [_rb[0]] + [[re.sub(r"^(\d{4})-", lambda m: f"{int(m.group(1)) + 543}-", c) for c in r] for r in _rb[1:]]
    _rb[1][_rb[0].index("Start Date")] = "2567-02-29"   # 29 ก.พ. ปี พ.ศ. ต้องได้ 29/02/2024 ไม่ใช่ 1 มี.ค.
    TASKBE = TMP / "be" / "taskList.csv"; TASKBE.parent.mkdir(exist_ok=True)
    with open(TASKBE, "w", encoding="utf-8-sig", newline="") as f: csv.writer(f).writerows(_rb)
    ck("ไฟล์ทดสอบเป็นปี พ.ศ. จริง", _rb[2][_rb[0].index("Submit Date to Draft")][:2], "25")
    page.reload()
    page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    put(page, "#dropTask", TASKBE)
    put(page, "#dropDraft", DRAFT)
    page.wait_for_selector("#s3:not([hidden])", timeout=10000)
    ck("ใส่ taskList ปี พ.ศ. ได้ ไม่ถูกตีกลับ ตัวเลขเท่าไฟล์ ค.ศ.", (page.is_visible("#err"), chips(page)), (False, ["12", "4", "8", "1", "11", "3"]))
    page.click("#s2 details.per > summary")
    _bd = sorted({t.split()[0] for t in page.locator("#s2 table.per .dchip").all_inner_texts()})
    ck("ป้ายวันที่เข้า Draft เป็นปี ค.ศ.", _bd, ["02/12/2026"])
    _, _bo = download(page)
    _bw = openpyxl.load_workbook(_bo)["Draft"]
    _bh = [c.value for c in _bw[1]]
    _bv = {str(r[0].value).strip().upper(): r for r in _bw.iter_rows(min_row=2)}
    ck("ไฟล์ผล Submit Date to Draft เป็น ค.ศ. และ 2567-02-29 เป็น 29/02/2024", ({r[_bh.index("Submit Date to Draft")].value for r in _bv.values()}, _bv[str(_rb[1][0]).strip().upper()][_bh.index("Start Date")].value),
       ({datetime.datetime(2026, 12, 2)}, datetime.datetime(2024, 2, 29)))
    ck("ไม่มีวันที่ปีเกิน 2400 เหลือในชีต Draft", sum(1 for r in _bw.iter_rows(min_row=2) for c in r if isinstance(c.value, datetime.datetime) and c.value.year > 2400), 0)
    put(page, "#dropTask", TASK)

    print("\n━━ ⑦ taskList เป็น .xlsx ก็ได้ผลเดียวกัน ━━")
    put(page, "#dropTask", TASKX)
    put(page, "#dropDraft", DRAFT)
    page.wait_for_function("() => document.querySelectorAll('#chips .chip .n').length === 6", timeout=10000)
    ck("ตัวเลขสรุปเท่ากับ csv", chips(page), ["12", "4", "8", "1", "11", "3"])
    _, outx = download(page)
    wx = openpyxl.load_workbook(outx)["Draft"]
    ck("Start Date จาก xlsx ยังเป็นวันที่ไม่มีเวลา", wx.cell(row=2, column=[c.value for c in wx[1]].index("Start Date") + 1).value, datetime.datetime(2026, 3, 1))

    print("\n━━ ⑦ค template draftContract และ dropdown Status CPA (พี่ปอนด์ 04/12/2026) ━━")
    def dv_of(ws):
        return {str(v.sqref).split(":")[0][0]: (v.type, v.formula1) for v in ws.data_validations.dataValidation}
    ck("มีปุ่มโหลด template", page.locator("#tpl").count(), 1)
    ck("ป้ายปุ่ม Template ตัว T ใหญ่ (พี่ปอนด์ 04/12/2026)", page.inner_text("#tpl"), "ดาวน์โหลดไฟล์ Template draftContract")
    with page.expect_download(timeout=20000) as d:
        page.click("#tpl", timeout=5000) if page.locator("#tpl").count() else page.click("#dl")
    ck("ชื่อไฟล์ template", d.value.suggested_filename, "draftContract Template.xlsx")
    tp = TMP / d.value.suggested_filename
    d.value.save_as(tp)
    tw = openpyxl.load_workbook(tp)
    ck("template มีชีต Draft SummaryHistory How to fill เหมือนไฟล์ผล (พี่ปอนด์ 04/12/2026)", tw.sheetnames, ["Draft", "SummaryDraft", "History", "SummaryHistory", "How to fill"])
    _tp = tw["SummaryHistory"]._pivots[0] if "SummaryHistory" in tw.sheetnames and tw["SummaryHistory"]._pivots else None
    if _tp:
        _tcf = [f.name for f in _tp.cache.cacheFields]; _ti = _tcf.index("Status CPA")
        import zipfile as _zf3, re as _re3
        _cx = _zf3.ZipFile(tp).read("xl/pivotCache/pivotCacheDefinition2.xml").decode()
        _blk = _re3.search(r'<cacheField name="Status CPA"[^>]*>(.*?)</cacheField>', _cx, _re3.S)
        _names = _re3.findall(r'<s v="([^"]*)"', _blk.group(1)) if _blk else []
        _vis = [_names[i.x] for i in _tp.pivotFields[_ti].items if i.t in (None, "data") and not i.h and i.x is not None and i.x < len(_names)]
    ck("template SummaryHistory ตัวกรองมี Status CPA ทุกค่าติ๊กไว้ (Template ว่าง Excel จริงนับแถวว่างด้วย 05/12/2026)", _vis if _tp else None, ["Cancel", "Done", "Reject", "Remark"])
    ck("template ชีต Summary เป็น PivotTable และ Draft เป็น Table", (len(tw["SummaryDraft"]._pivots) if "SummaryDraft" in tw.sheetnames else 0, list(dict(tw["Draft"].tables.items()))), (1, ["tblDraft"]))
    _task_cols = next(csv.reader(open(TASK, encoding="utf-8-sig")))
    TPL_HEAD = tpl_order(_task_cols)   # ลำดับใหม่ พี่ปอนด์ 05/12/2026
    ck("หัวชีต Draft ของ template = 5 คอลัมน์หลักนำหน้า ไม่มี Remark CPA แล้วต่อคอลัมน์ที่เหลือของ taskList (พี่ปอนด์ 04/12/2026)", [c.value for c in tw["Draft"][1]], TPL_HEAD)
    ck("template Status CPA เป็น dropdown Cancel Done Reject Remark (เอา Back to Draft ออก พี่ปอนด์ 05/12/2026) , Submit Date CPA ต้องเป็นวันที่ (พี่ปอนด์ 04/12/2026)", dv_of(tw["Draft"]), {openpyxl.utils.get_column_letter(TPL_HEAD.index("Status CPA") + 1): ("list", '"Cancel,Done,Reject,Remark"'), openpyxl.utils.get_column_letter(TPL_HEAD.index("Submit Date CPA") + 1): ("date", "1")})
    import zipfile as _zf
    _x = _zf.ZipFile(tp).read("xl/worksheets/sheet1.xml").decode()
    ck("ลำดับ XML ที่ Excel บังคับ: dataValidations มาก่อน ignoredErrors (Excel จริงเปิดไม่ได้เมื่อสลับ จับได้ 04/12/2026)", _x.find("<dataValidations") < _x.find("<ignoredErrors") if "<ignoredErrors" in _x else True, True)
    RED, GREY = ("FFFDECEC", "FFA80000"), ("FFF2F2F2", "FF5F5B57")
    def tone(c):
        return (c.fill.fgColor.rgb if c.fill and c.fill.fill_type else None, c.font.color.rgb if c.font and c.font.color else None)
    ck("template หัวแบบ PV Desk บังคับกรอกแดง ไม่บังคับเทา (พี่ปอนด์ 04/12/2026)", [tone(c) for c in tw["Draft"][1]], [RED] + [GREY] * (len(TPL_HEAD) - 1))
    ck("หัวชีต History ของ template = หัว Draft ต่อท้าย Moved Out", [c.value for c in tw["History"][1]], TPL_HEAD + ["Moved Out Date", "Moved Out Round"])
    ck("ชีต How to fill มีทุกคอลัมน์ของ template แล้วต่อด้วยคำอธิบายสองคอลัมน์ของ History", [r[0].value for r in tw["How to fill"].iter_rows(min_row=2)], TPL_HEAD + ["Moved Out Date", "Moved Out Round"])
    ck("ชีต How to fill บอกว่าบังคับกรอกแค่ Contract Code", [r[0].value for r in tw["How to fill"].iter_rows(min_row=2) if r[1].value == "Yes"], ["Contract Code"])
    _, outv = download(page)
    dw = openpyxl.load_workbook(outv)["Draft"]
    hdr = [c.value for c in dw[1]]
    L = openpyxl.utils.get_column_letter
    ck("ไฟล์ผลประจำวัน ชีต Draft มี dropdown Status CPA กับวันที่ Submit Date CPA ด้วย", dv_of(dw), {L(hdr.index("Status CPA") + 1): ("list", '"Cancel,Done,Reject,Remark"'), L(hdr.index("Submit Date CPA") + 1): ("date", "1")})

    print("\n━━ ⑦ง ใช้ Template เปล่าเป็น draftContract รอบแรก ━━")
    put(page, "#dropDraft", tp)
    put(page, "#dropTask", TASK)
    ck("Template เปล่าใช้เป็นไฟล์รอบแรกได้ ไม่ถูกตีกลับ ทุกแถวเป็นงานใหม่", (page.is_visible("#err"), page.is_visible("#s2"), chips(page)[:3]), (False, True, ["12", "12", "0"]))
    put(page, "#dropDraft", DRAFT)

    print("\n━━ ⑦จ ไฟล์ Error ที่แก้แล้วใส่กลับมา คอลัมน์ ERROR ไม่ติดเข้าไฟล์ผล (พี่ปอนด์เจอใน History 04/12/2026) ━━")
    _dw = openpyxl.load_workbook(DRAFT)
    _ds = _dw[_dw.sheetnames[0]]
    _ec = _ds.max_column + 1
    _ds.cell(row=1, column=_ec, value="ERROR")
    _ds.cell(row=3, column=_ec, value="Row 3: แก้แล้ว")
    _rc = [c.value for c in _ds[1]].index("Status CPA") + 1
    _ds.cell(row=4, column=_rc, value="   ")  # Status CPA มีแต่ช่องว่าง หน้าเว็บนับว่ายังไม่ทำ ไฟล์ผลต้องเป็นช่องว่างจริง ไม่งั้น PivotTable นับไม่ตรง (เจอจาก Excel จริง 04/12/2026)
    _ws_code = _ds.cell(row=4, column=1).value
    _draft_err = _REAL / "draftContract_errors.xlsx"
    _dw.save(_draft_err)
    with open(TASK, encoding="utf-8-sig", newline="") as fh:
        _t = list(csv.reader(fh))
    _task_err = _REAL / "taskList_errors.csv"
    with open(_task_err, "w", encoding="utf-8-sig", newline="") as fh:
        csv.writer(fh).writerows([_t[0] + ["ERROR"]] + [r + [""] for r in _t[1:]])
    put(page, "#dropDraft", _draft_err)
    put(page, "#dropTask", _task_err)
    _, _eo = download(page)
    _ew = openpyxl.load_workbook(_eo)
    ck("ไม่มีคอลัมน์ ERROR ในชีต Draft และ History", ["ERROR" in [c.value for c in _ew[s][1]] for s in ("Draft", "History")], [False, False])
    _eh = [c.value for c in _ew["Draft"][1]]
    _er = {str(r[0].value).strip().upper(): r for r in _ew["Draft"].iter_rows(min_row=2)}
    ck("Status CPA ที่มีแต่ช่องว่างเขียนเป็นช่องว่างจริง", _er[str(_ws_code).strip().upper()][_eh.index("Status CPA")].value, None)
    put(page, "#dropTask", TASK)
    put(page, "#dropDraft", DRAFT)

    print("\n━━ ⑦ข ไฟล์ผิดรูปแบบ ตีกลับพร้อมไฟล์บอกจุดผิดแบบ PV Desk (พี่ปอนด์ 04/12/2026) ━━")
    import csv as _csv
    with open(TASK, encoding="utf-8-sig", newline="") as fh:
        src = list(_csv.reader(fh))
    hd, body = src[0], [r[:] for r in src[1:]]
    ci, si = hd.index("Contract Code"), hd.index("Submit Date to Draft")
    body[1][ci] = ""             # แถว Excel 3 รหัสว่าง
    body[3][ci] = body[0][ci]    # แถว 5 รหัสซ้ำกับแถว 2
    body[5][si] = "Backlog"      # แถว 7 วันที่ไม่ใช่วันที่
    badtask = _REAL / "taskList_bad.csv"
    with open(badtask, "w", encoding="utf-8-sig", newline="") as fh:
        _csv.writer(fh).writerows([hd] + body)
    page.reload()
    page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    put(page, "#dropDraft", DRAFT)
    put(page, "#dropTask", badtask)
    err = page.inner_text("#err")
    ck("ช่อง taskList เป็นสีแดง ไม่โชว์ผล", (page.get_attribute("#dropTask", "class").split().count("bad"), page.is_visible("#s2")), (1, False))
    ck("บอกว่าตีกลับ 3 แถว", "3 แถว" in err and "ตีกลับ" in err, True)
    ck("บอกแถวที่ผิดตามเลขแถว Excel", ["Row 3:" in err, "Row 5:" in err, "Row 7:" in err], [True, True, True])
    ck("กล่องตีกลับไม่มีคำว่า null หลุดมา", "null" in err, False)
    ck("ปุ่มใช้คำว่าไฟล์ Error ตามที่พี่ปอนด์เรียก (04/12/2026)", page.inner_text("#errDl"), "ดาวน์โหลดไฟล์ Error")
    with page.expect_download(timeout=20000) as d:
        page.click("#errDl")
    ck("ชื่อไฟล์บอกจุดผิด", d.value.suggested_filename, "taskList_bad_errors.xlsx")
    eo = TMP / d.value.suggested_filename
    d.value.save_as(eo)
    ew = openpyxl.load_workbook(eo)
    ck("ไฟล์ Error มีชีตข้อมูลกับชีต How to fill", ew.sheetnames, ["taskList_bad", "How to fill"])
    es = ew["taskList_bad"]
    ck("หัวเดิมครบ ต่อด้วย ERROR ท้ายสุด", [c.value for c in es[1]], hd + ["ERROR"])
    ck("แถวเท่าไฟล์เดิม", es.max_row, len(body) + 1)
    errcol = [es.cell(row=r, column=len(hd) + 1).value for r in range(2, es.max_row + 1)]
    ck("ERROR อยู่ตรงแถวเดิม แถวที่ถูกว่าง", [(i + 2, v) for i, v in enumerate(errcol) if v], [
        (3, "Row 3: Contract Code ว่าง ต้องมีค่า"), (5, "Row 5: Contract Code ซ้ำกับแถว 2"),
        (7, "Row 7: Submit Date to Draft ต้องเป็นวันที่ เช่น 2026-12-02 หรือเว้นว่าง")])
    ck("ค่าในแถวที่ถูกยังเหมือนเดิม", es.cell(row=2, column=ci + 1).value, body[0][ci])
    eh = list(es[1])
    ck("ไฟล์ Error หัวคอลัมน์บังคับแดง ที่เหลือเทา ERROR แดง (แบบ PV Desk)", [tone(c) for c in eh], [RED if c.value == "Contract Code" else GREY for c in eh[:-1]] + [RED])
    ck("ช่อง ERROR ของแถวที่ผิดระบายแดง แถวที่ถูกไม่ระบาย", [tone(es.cell(row=r, column=len(hd) + 1))[0] for r in (2, 3, 4, 5, 7)], [None, RED[0], None, RED[0], RED[0]])
    rs = [[c.value for c in r] for r in ew["How to fill"].iter_rows()]
    ck("ชีต How to fill บอกคอลัมน์บังคับ แบบ PV Desk", [r[:3] for r in rs], [["Column", "Required", "Type"], ["Contract Code", "Yes", "Text"], ["Submit Date to Draft", "No", "Date (dd/mm/yyyy)"]])
    put(page, "#dropTask", TASK)
    ck("ใส่ไฟล์ที่ถูกแทน กล่องตีกลับหาย ผลขึ้น", (page.is_visible("#err"), page.is_visible("#s2")), (False, True))
    put(page, "#dropDraft", TASK)
    ck("ช่อง draftContract ใส่ไฟล์ที่ขาดคอลัมน์ ตีกลับบอกชื่อคอลัมน์", ["Assign" in page.inner_text("#err"), "Date Assign" in page.inner_text("#err"), page.is_visible("#s2")], [True, True, False])
    put(page, "#dropDraft", DRAFT)

    print("\n━━ ⑦ฉ Status CPA กับ Submit Date CPA ต้องมีค่าทั้งคู่ วันที่ผิดรูปแบบตีกลับ (พี่ปอนด์ 04/12/2026) ━━")
    _pw = openpyxl.load_workbook(DRAFT)
    _ps = _pw[_pw.sheetnames[0]]
    _ph = [c.value for c in _ps[1]]
    _stc, _sdc = _ph.index("Status CPA") + 1, _ph.index("Submit Date CPA") + 1
    _ps.cell(row=2, column=_stc, value="Done")                         # แถว 2 มีสถานะ ไม่มีวันที่
    _ps.cell(row=4, column=_sdc, value=datetime.datetime(2026, 12, 3))  # แถว 4 มีวันที่ ไม่มีสถานะ
    _ps.cell(row=5, column=_stc, value="Reject"); _ps.cell(row=5, column=_sdc, value="พรุ่งนี้")  # แถว 5 วันที่เป็นข้อความ
    _pair = _REAL / "draftContract_pair.xlsx"
    _pw.save(_pair)
    put(page, "#dropDraft", _pair)
    _pe = page.inner_text("#err")
    ck("ช่อง draftContract แดง ไม่โชว์ผล บอกตีกลับ 3 แถว", (page.get_attribute("#dropDraft", "class").split().count("bad"), page.is_visible("#s2"), "3 แถว" in _pe and "ตีกลับ" in _pe), (1, False, True))
    with page.expect_download(timeout=20000) as d:
        page.click("#errDl")
    _pf = TMP / d.value.suggested_filename
    d.value.save_as(_pf)
    _pfw = openpyxl.load_workbook(_pf)
    _pfs = _pfw[_pfw.sheetnames[0]]
    _pec = [c.value for c in _pfs[1]].index("ERROR") + 1
    ck("ไฟล์ Error บอกจุดผิดตรงแถว", [(r, _pfs.cell(row=r, column=_pec).value) for r in range(2, _pfs.max_row + 1) if _pfs.cell(row=r, column=_pec).value], [
        (2, "Row 2: Status CPA กับ Submit Date CPA ต้องกรอกทั้งคู่ หรือเว้นว่างทั้งคู่"),
        (4, "Row 4: Status CPA กับ Submit Date CPA ต้องกรอกทั้งคู่ หรือเว้นว่างทั้งคู่"),
        (5, "Row 5: Submit Date CPA ต้องเป็นวันที่ (dd/mm/yyyy) หรือเว้นว่าง")])
    # พี่ปอนด์เจอ 04/12/2026 ชนแล้ว Status CPA มา Submit Date CPA ไม่มา : คอลัมน์วันที่ชื่อไม่ตรง เคยผ่านเงียบ ๆ วันที่หาย
    _rw = openpyxl.load_workbook(DRAFT); _rs = _rw[_rw.sheetnames[0]]
    _rs.cell(row=1, column=[c.value for c in _rs[1]].index("Submit Date CPA") + 1, value="Submit Date")
    _ren = _REAL / "draftContract_renamed.xlsx"; _rw.save(_ren)
    put(page, "#dropDraft", _ren)
    ck("คอลัมน์ Submit Date CPA ชื่อไม่ตรง ตีกลับบอกชื่อคอลัมน์ที่ขาด ไม่ปล่อยวันที่หายเงียบ", (page.get_attribute("#dropDraft", "class").split().count("bad"), "Submit Date CPA" in page.inner_text("#err"), page.is_visible("#s2")), (1, True, False))
    put(page, "#dropDraft", DRAFT)
    ck("ใส่ไฟล์ที่ถูกแทน ผลขึ้น", (page.is_visible("#err"), page.is_visible("#s2")), (False, True))

    print("\n━━ ⑧ มือถือ 375 px ไม่ล้นแนวนอน ━━")
    page.set_viewport_size({"width": 375, "height": 800})
    ck("ไม่มีแถบเลื่อนแนวนอนทั้งหน้า", page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), True)
    page.screenshot(path=str(SHOTS / "cpa_mobile.png"), full_page=True)

    ck("ไม่มี error ในคอนโซล", errs, [])
    br.close()

print(f"\n{'✅' if not failed else '❌'} ผ่าน {passed} ตก {len(failed)}  (ภาพ {SHOTS})")
sys.exit(1 if failed else 0)
