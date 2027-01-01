# หน้า CPA Completed Contract (completedcontract-cpa/) ตรวจด้วยเบราว์เซอร์จริง: ใส่ 3 ไฟล์ แบ่งงาน โหลดไฟล์ผล 6 ชีต แล้วเปิดด้วย openpyxl
#
# ข้อมูลสมมติทั้งหมด สร้างในไฟล์นี้ คำตอบนับด้วยมือ:
#   Review 7 แถว: A1 A2 (ไฟล์เดิมมีสองแถว Assign ขัดกัน) A3 (ไม่มีชื่อ) A4 (Re-App.) A5 (reason มีแต่วันที่กับชื่อ) N1 N2 (ใหม่)
#   Completed 6 แถว: P1 (CWR ใหม่ ของเดิมเป็น ค้าง Remark) P2 (วันที่กับชื่อ) H1 (ว่าง) D1 (CWR ไม่มีในไฟล์เดิม) D2 (ว่าง ไม่มีในไฟล์เดิม) D3 (มีข้อความ ไม่มีในไฟล์เดิม)
#   ไฟล์รอบก่อน ชีต Complete หัวแถว 2: 12 แถว ซ้ำทุกช่อง 1
# ถ้าผิดจะรู้ได้ยังไง: ทุกข้อเทียบค่าที่รู้คำตอบ ทั้งบนจอและในไฟล์ ; รอบสองใส่ไฟล์ผลกลับเข้าไป
# รัน: tests/run.sh browser_cpareview
import csv
import datetime as dt
import os
import pathlib
import re
import sys
import tempfile
import zipfile

import openpyxl
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import fkui  # noqa: E402

TMP = pathlib.Path(tempfile.mkdtemp(prefix="filekit_cpareview_"))
SHOTS = pathlib.Path(os.environ.get("CPA_SHOTS", TMP))
SHOTS.mkdir(parents=True, exist_ok=True)
URL = fkui.BASE + "/completedcontract-cpa/"  # ฐาน URL มาจาก FK_BASE (fkui.BASE อ่านให้)
IN = "Submit Date from SAR to Waiting Review Completed Contract"
HEAD = ["Contract Code", "Location Id", "Old Location Id", "Start Date", "End Date", "Created Date", "Subcontractor", "Mentor", "ContractDocument", "Head DQM Date", "Remark",
        "Cancelled Reason", "Submit Date from SAR to Waiting Review Legal SMT", "Submit Date to Draft", IN, "Rejected Date", "Rejected By", "Rejected Reason"]
CWR, NONE = "#Completed with Remark", None
STAMP = "\t(28/12/26 09:24:17, Some One)"
NEWC = "แก้แล้ว #complete with Ramark (28/12/26 09:00:00, Some One)"
code = lambda c: f"ZZX{c}-2026-C001-0001"
passed, failed = 0, []


def ck(name, got, want):
    global passed
    ok = got == want
    print(("  ✅ " if ok else "  ❌ ") + name + ("" if ok else f"\n      ได้    : {got!r}\n      ควรได้ : {want!r}"))
    if ok:
        passed += 1
    else:
        failed.append(name)


def task(c, reason="", loc="L1"):
    return [code(c), loc, "", "2569-03-01", "2571-02-29", "2569-01-15", "SubA", "Mentor One", "Draft", "0", "", "", "2569-11-20", "2569-12-02", "2569-12-10", "", "", reason]


def old(c, reason, who, st, sub=None, mail=None, loc="L1", start=dt.datetime(2569, 3, 1)):
    r = task(c, reason, loc)
    return [None if v == "" else v for v in r[:3]] + [start, dt.datetime(2569, 5, 1), None, "SubA", "Mentor One", "Draft", None, None, None, None, None, dt.datetime(2569, 12, 1), None, None, reason, who, st, sub, mail]


def write_csv(path, rows):
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        csv.writer(f, quoting=csv.QUOTE_ALL).writerows([HEAD] + rows)


REVIEW, DONE_F, PREV = TMP / "taskList (Waiting Review Completed Contract).csv", TMP / "taskList (Completed).csv", TMP / "complete.xlsx"
write_csv(REVIEW, [task("A1", "ขาดเอกสาร\r\nบรรทัดสอง"), task("A2", "ขาดเอกสาร", "SRT1 SNI1"), task("A3", ""), task("A4", "ขาดเอกสาร"), task("A5", STAMP), task("N1", "ใหม่"), task("N2")])
write_csv(DONE_F, [task("P1", NEWC), task("P2", STAMP), task("H1"), task("D1", NEWC), task("D2"), task("D3", "ข้อความจริง")])
wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Complete"
ws.append([])
ws.cell(2, 1)
for c, h in enumerate(HEAD + ["Assign", "Status CPA", "Submit Date CPA", "Date mail แก้"], 1):
    ws.cell(2, c, h)
PREV_ROWS = [
    old("A1", "เก่า", "หนึ่ง ", "ค้าง Remark", dt.datetime(2026, 12, 5)),
    old("A2", "ขาดเอกสาร", "หนึ่ง", "ค้าง Remark", loc="SRT1 [SNI1]"), old("A2", "ขาดเอกสาร", "สอง", "ค้าง Remark", loc="SRT1 [SNI1]"),
    old("A3", None, None, None), old("A4", "ขาดเอกสาร", "สอง", "Re-App.", mail=dt.datetime(2026, 12, 22)), old("A5", None, "สอง", None),
    old("P1", "ขาดเอกสาร", "หนึ่ง", "ค้าง Remark"), old("P2", "ขาดเอกสาร", "หนึ่ง", "ค้าง Remark", mail=" "),
    old("P3", CWR, "สอง", CWR), old("P3", CWR, "สอง", CWR),
    old("H1", None, "สอง", "Done"), old("H2", None, "สอง", None)]
for r, row in enumerate(PREV_ROWS, 3):
    for c, v in enumerate(row, 1):
        if v is not None:
            ws.cell(r, c, v)
wb.save(PREV)
# สำเนาที่ช่องวันที่ผิดรูปแบบ 5 ช่อง: #N/A เป็นช่อง error จริงของ Excel , ข้อความ , ปี 1900 ; ปี 1968 กับข้อความ 29/02/2571 ไม่ผิด
BAD = TMP / "bad.xlsx"
SC, MC, DQ = HEAD.index("Start Date") + 1, len(HEAD) + 4, HEAD.index("Head DQM Date") + 1
for r, c, v in [(3, SC, "#N/A"), (5, SC, "#N/A"), (7, MC, "22/12/2026รอบ2"), (8, MC, dt.datetime(1900, 1, 28, 9, 36)), (9, DQ, "x"), (10, SC, dt.datetime(1968, 10, 1)), (11, SC, "29/02/2571"), (12, DQ, 0)]:
    ws.cell(r, c, v)
wb.save(BAD)


def put(page, box, path):
    page.set_input_files(f"{box} input", str(path))
    page.wait_for_function(f"() => /done|bad/.test(document.querySelector('{box}').className)", timeout=30000)


def download(page, sel="#dl"):
    with page.expect_download(timeout=30000) as d:
        page.click(sel)
    out = TMP / f"{len(list(TMP.iterdir()))}_{d.value.suggested_filename}"
    d.value.save_as(out)
    return d.value.suggested_filename, out


def rows_of(ws_):
    h = [c.value for c in ws_[1]]
    return h, [dict(zip(h, [c.value for c in r])) for r in ws_.iter_rows(min_row=2)]


def short(v):
    return v[3:].split("-")[0]


def closed(page):
    return page.locator("#chips .group").nth(1).locator(".chip .n").all_inner_texts()


def cards(page):  # การ์ดชุดบน กับแถวเดี่ยว ; ชุด Completed ใช้ closed()
    return dict(zip(page.locator("#chips .group:first-child .chip .l, #chips .solo .chip .l").evaluate_all("e => e.map(x => x.firstChild.textContent)"), page.locator("#chips .group:first-child .chip .n, #chips .solo .chip .n").all_inner_texts()))


with sync_playwright() as pw:
    br = pw.chromium.launch()
    ctx = br.new_context(accept_downloads=True, viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.goto(URL)
    page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    TODAY = dt.date(*page.evaluate("() => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()]; }"))
    page.screenshot(path=str(SHOTS / "00_empty_desktop.png"), full_page=True)

    print("\n━━ ① ใส่ไฟล์ผิดช่อง ━━")
    ck("มีช่องใส่ไฟล์ 3 ช่อง", page.locator(".drop").count(), 3)
    lock = lambda: (page.locator("#dropDone.locked").count() == 1, page.is_disabled("#dropDone input"))
    DROP = """([name, text]) => { const d = new DataTransfer(); d.items.add(new File([text], name)); document.querySelector('#dropDone').dispatchEvent(new DragEvent('drop', {dataTransfer: d, bubbles: true, cancelable: true})); }"""
    ck("ตอนเริ่ม ช่อง Completed ล็อก", lock(), (True, True))
    # คำในช่องไฟล์ตามที่พี่ปอนด์กำหนด 30/12/2026
    HINT = "ลากไฟล์มาวาง หรือกดเพื่อเลือก"
    ck("คำใต้ชื่อหน้า", page.inner_text("header.top p"), "ชนงานวันนี้ (Waiting Review / Completed) กับไฟล์รอบก่อน แล้วแบ่งงานให้ทีม")
    ck("คำในช่องไฟล์ทั้งสามช่อง", [page.inner_text(f"{b} .t").split("\n") + [page.inner_text(f"{b} .h"), page.inner_text(f"{b} .h2")] for b in ("#dropReview", "#dropDone", "#dropPrev")],
       [["taskList.csv", "(Waiting Review Completed)", "ไฟล์ที่โหลดจาก SMT วันนี้", HINT], ["taskList.csv", "(Completed)", "ไม่บังคับ ไฟล์ที่โหลดจาก SMT วันนี้", HINT], ["completedContract.xlsx", "ไฟล์รอบก่อน", HINT]])
    bx = page.locator("#dropDone").bounding_box(); page.mouse.click(bx["x"] + 60, bx["y"] + 90); page.wait_for_timeout(300)  # เมาส์จริง ไม่บังคับผ่านตัวตรวจ
    ck("กดช่องที่ล็อก บอกให้ใส่ Review ก่อน", "ใส่ไฟล์ taskList.csv (Waiting Review Completed) ก่อน" in page.inner_text("#err"), True)
    page.evaluate(DROP, [DONE_F.name, DONE_F.read_text("utf-8-sig")]); page.wait_for_timeout(400)
    ck("ลากไฟล์มาวางตอนล็อก ไม่รับและบอกเหตุผล", ("ใส่ไฟล์ taskList.csv (Waiting Review Completed) ก่อน" in page.inner_text("#err"), page.locator("#dropDone.done").count()), (True, 0))
    put(page, "#dropReview", DONE_F)
    ck("ไฟล์ Completed ในช่อง Review ต้องหยุดและบอกว่าสลับช่อง", ("สลับช่อง" in page.inner_text("#err"), page.is_visible("#s2")), (True, False))
    ck("Review อ่านไม่ผ่าน ยังล็อกอยู่", lock()[0], True)
    put(page, "#dropReview", REVIEW)
    ck("ใส่ Review ผ่านแล้วปลดล็อก", lock(), (False, False))
    page.evaluate(DROP, [DONE_F.name, DONE_F.read_text("utf-8-sig")]); page.wait_for_selector("#dropDone.done", timeout=10000)
    ck("ลากวางหลังปลดล็อกรับไฟล์ และมีปุ่มเอาออก", page.is_visible("#doneOff"), True)
    page.click("#doneOff")
    ck("เอาออกแล้วช่องว่าง", (page.locator("#dropDone.done").count(), page.inner_text("#dropDone [data-file]"), page.is_visible("#doneOff")), (0, "", False))
    # ปุ่มเอาออกทุกช่อง (พี่ปอนด์ 30/12/2026)
    offs = lambda: [page.is_visible(f"{b} .off") for b in ("#dropReview", "#dropDone", "#dropPrev")]
    ck("ปุ่มเอาออกขึ้นเฉพาะช่องที่มีไฟล์", offs(), [True, False, False])
    put(page, "#dropDone", DONE_F); put(page, "#dropPrev", PREV); page.wait_for_selector("#s2:not([hidden])")
    ck("แนบครบ มีปุ่มเอาออกทั้งสามช่อง", offs(), [True, True, True])
    tall = lambda: [round(page.locator(b).bounding_box()["height"], 1) for b in ("#dropReview", "#dropDone", "#dropPrev")]
    full = tall()
    ck("บอกจำนวนแถวของไฟล์ในกล่อง (พี่ปอนด์ 30/12/2026)", [page.inner_text(f"{b} [data-file]").split(",")[0] for b in ("#dropReview", "#dropDone", "#dropPrev")],
       [f"แนบแล้ว {len(list(csv.reader(REVIEW.open(encoding='utf-8-sig')))) - 1} แถว", f"แนบแล้ว {len(list(csv.reader(DONE_F.open(encoding='utf-8-sig')))) - 1} แถว", f"แนบแล้ว {sum(1 for r in openpyxl.load_workbook(PREV).worksheets[0].iter_rows(values_only=True) if r[0] is not None and "-" in str(r[0]))} แถว"])
    ck("กากบาทอยู่แถวเดียวกับ แนบแล้ว ชิดขวาของข้อความ กดได้ถนัด", page.evaluate("""() => [...document.querySelectorAll('.drop')].map((d) => { const f = d.querySelector('[data-file]').getBoundingClientRect(), x = d.querySelector('.off'), r = x.getBoundingClientRect();
      return x.textContent === '×' && !!x.getAttribute('aria-label') && r.left >= f.right && r.left - f.right <= 10 && Math.abs((r.top + r.bottom) / 2 - (f.top + f.bottom) / 2) <= 2 && r.width >= 24 && r.height >= 24; })"""), [True, True, True])
    page.screenshot(path=str(SHOTS / "05_files.png"), clip={"x": 0, "y": 0, "width": 1280, "height": 460})
    page.click("#dropPrev .off")
    ck("เอาไฟล์รอบก่อนออก สรุปกับปุ่มโหลดหาย ช่องอื่นคงอยู่", (page.is_visible("#s2"), page.is_visible("#dl"), offs(), page.inner_text("#dropPrev [data-file]")), (False, False, [True, True, False], ""))
    put(page, "#dropPrev", PREV); page.wait_for_selector("#s2:not([hidden])")
    page.click("#dropReview .off")
    ck("เอา Review ออก ช่อง Completed ล็อกแต่ไฟล์คงอยู่และยังเอาออกได้", (page.is_visible("#s2"), lock(), offs()), (False, (True, True), [False, True, True]))
    put(page, "#dropReview", REVIEW); page.wait_for_selector("#s2:not([hidden])")
    ck("ใส่ Review กลับ คำนวณต่อด้วยไฟล์เดิมทันที", (offs(), page.is_visible("#dl")), ([True, True, True], True))
    page.click("#dropReview .off"); page.click("#dropDone .off")
    ck("Completed ที่ล็อกอยู่เอาออกได้จริง", offs(), [False, False, True])
    page.click("#dropPrev .off"); put(page, "#dropReview", REVIEW)
    ck("กดกากบาทแล้วกล่องสูงเท่าเดิม (พี่ปอนด์ 30/12/2026)", (tall(), page.is_visible("#dropDone .h2"), page.is_visible("#dropReview .h2")), (full, True, False))
    ck("กลับมาเหลือ Review ไฟล์เดียว ไม่มีข้อความผิดค้าง", (offs(), page.is_hidden("#err")), ([True, False, False], True))
    put(page, "#dropDone", REVIEW)
    ck("ไฟล์ Review ในช่อง Completed ต้องหยุด", "ไม่มีคำ completed with remark เลย" in page.inner_text("#err"), True)
    put(page, "#dropReview", PREV)
    ck("ไฟล์รอบก่อนในช่อง Review ต้องหยุด", "น่าจะเป็นไฟล์รอบก่อน" in page.inner_text("#err"), True)
    put(page, "#dropPrev", pathlib.Path(__file__).resolve().parent / "fixtures" / "cpa-draftContract.xlsx")
    ck("ไฟล์ของหน้า Draft ต้องหยุด", "CPA Draft Contract" in page.inner_text("#err"), True)
    dupf = TMP / "dup.csv"
    write_csv(dupf, [task("A1"), task("A1"), task("A2")])
    put(page, "#dropReview", dupf)
    ck("รหัสซ้ำใน taskList ตีกลับพร้อมเลขแถว", f"Contract Code ซ้ำ: {code('A1')} แถว 2, 3" in page.inner_text("#err"), True)
    _, ef = download(page, "#errDl")
    eh, er = rows_of(openpyxl.load_workbook(ef)["Sheet1"])
    ck("ไฟล์ Error บอกจุดผิดที่แถวเดิม", (eh[-1], er[1]["ERROR"], er[2]["ERROR"]), ("ERROR", f"Row 3: Contract Code ซ้ำ: {code('A1')}", None))

    print("\n━━ ①ข ช่องวันที่ผิดรูปแบบ ไม่รับไฟล์ (พี่ปอนด์ 29/12/2026) ━━")
    lines = lambda: (page.inner_text("#err b"), page.locator("#err li").all_inner_texts())
    bad_task = TMP / "badtask.csv"
    write_csv(bad_task, [task("A1"), [*task("A2")[:3], "#N/A", *task("A2")[4:]], [*task("A3", CWR)[:12], "รอ", *task("A3", CWR)[13:]]])
    put(page, "#dropReview", bad_task)
    ck("taskList Review: วันที่ผิดสองช่องกับสลับช่อง บอกครบในครั้งเดียว", lines(), ("badtask.csv ถูกตีกลับ 3 จุด", ["มีคำ completed with remark น่าจะใส่ไฟล์สลับช่องกับ taskList.csv (Completed)", "Start Date: #N/A แถว 3", "Submit Date from SAR to Waiting Review Legal SMT: รอ แถว 4"]))
    put(page, "#dropReview", REVIEW)
    put(page, "#dropDone", bad_task)
    ck("taskList Completed ก็ตรวจ", lines()[1], ["Start Date: #N/A แถว 3", "Submit Date from SAR to Waiting Review Legal SMT: รอ แถว 4"])
    page.click("#doneOff")
    put(page, "#dropPrev", BAD)
    ck("ไฟล์รอบก่อน: ชื่อไฟล์ ชีต คอลัมน์ ค่า เลขแถว รวมค่าเดียวกันบรรทัดเดียว ; 0 ใน Head DQM Date กับปี 1968 กับ 29/02/2571 ไม่ผิด", lines(), ("bad.xlsx ถูกตีกลับ 5 จุด", ["ชีต Complete Start Date: #N/A แถว 3, 5", "ชีต Complete Date mail แก้: 22/12/2026รอบ2 แถว 7", "ชีต Complete Date mail แก้: 28/01/1900 09:36 แถว 8", "ชีต Complete Head DQM Date: x แถว 9"]))
    ck("ไม่คำนวณ ไม่มีปุ่มโหลด", (page.is_visible("#s2"), page.is_visible("#dl"), page.is_visible("#save")), (False, False, False))
    for wd in (1360, 390):
        page.set_viewport_size({"width": wd, "height": 900})
        ck(f"กล่องปฏิเสธไม่ล้นที่ {wd}", page.evaluate("document.documentElement.scrollWidth"), wd)
        page.screenshot(path=str(SHOTS / f"04_reject_{wd}.png"), full_page=True)
    page.set_viewport_size({"width": 1280, "height": 900})
    _, ef = download(page, "#errDl")
    we = openpyxl.load_workbook(ef)
    ck("ไฟล์ Error: ชีตเดิม แถวเดิม บอกจุดผิด", (we.sheetnames, [(r, we["Complete"].cell(r, len(HEAD) + 5).value) for r in range(3, 11)]), (["Complete", "How to fill"], [(3, "Row 3: Start Date: #N/A"), (4, None), (5, "Row 5: Start Date: #N/A"), (6, None), (7, "Row 7: Date mail แก้: 22/12/2026รอบ2"), (8, "Row 8: Date mail แก้: 28/01/1900 09:36"), (9, "Row 9: Head DQM Date: x"), (10, None)]))
    put(page, "#dropPrev", ef)
    ck("ใส่ไฟล์ Error ที่ยังไม่แก้ ได้จุดผิดเท่าเดิม", lines()[1], ["ชีต Complete Start Date: #N/A แถว 3, 5", "ชีต Complete Date mail แก้: 22/12/2026รอบ2 แถว 7", "ชีต Complete Date mail แก้: 28/01/1900 09:36 แถว 8", "ชีต Complete Head DQM Date: x แถว 9"])
    for r, c in [(3, SC), (5, SC), (7, MC), (8, MC), (9, DQ)]:
        we["Complete"].cell(r, c).value = None
    we.save(ef)
    put(page, "#dropPrev", ef)
    ck("แก้ในไฟล์ Error แล้วใส่กลับ รับไฟล์และคำนวณ", (page.is_visible("#err"), page.is_visible("#s2")), (False, True))
    xls = TMP / "old.xls"
    import base64
    xls.write_bytes(base64.b64decode(page.evaluate("([h]) => { const ws = XLSX.utils.aoa_to_sheet([h, ['ZZXA1', 'x']]); ws['C2'] = {t: 'e', v: 42, w: '#N/A'}; ws['!ref'] = 'A1:E2'; const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Complete'); return XLSX.write(wb, {bookType: 'biff8', type: 'base64'}); }", [["Contract Code", "Rejected Reason", "Start Date", "Assign", "Status CPA"]])))
    put(page, "#dropPrev", xls)
    ck("ไฟล์ .xls รุ่นเก่าก็เห็น #N/A", lines(), ("old.xls ถูกตีกลับ 1 จุด", ["ชีต Complete Start Date: #N/A แถว 2"]))

    print("\n━━ ② ไม่ใส่ Completed แล้วค่อยใส่ ━━")
    put(page, "#dropReview", REVIEW)
    put(page, "#dropDone", REVIEW)   # ผิดช่อง ค้างไว้ให้ข้อถัดไปตรวจ
    ck("ยังไม่มีไฟล์รอบก่อน ไม่โชว์สรุป", page.is_visible("#s2"), False)
    put(page, "#dropPrev", PREV)
    ck("ไฟล์ Completed ที่แนบไว้อ่านไม่ผ่าน ไม่คำนวณจนกว่าจะแก้หรือเอาออก", page.is_visible("#s2"), False)
    page.click("#doneOff")
    page.wait_for_selector("#s2:not([hidden])", timeout=10000)
    ck("ไม่ใส่ Completed: ชีต CompletedRemark มีเฉพาะงาน remark ที่เหลือรอที่ History ค่า 0 ไม่โชว์", (page.locator("#chips .gl").all_inner_texts(), cards(page)["แถวใน History"]), (["งาน", "ประวัติ", "งานรายคน"], "4"))
    n1 = openpyxl.load_workbook(download(page, "#newDl")[1])
    ck("ไม่ใส่ Completed ก็โหลดไฟล์งานใหม่ได้", (n1.sheetnames, [short(r[1].value) for r in list(n1.worksheets[0].iter_rows())[1:]]), (["ReviewCompleted"], ["N1", "N2"]))
    _, no_done = download(page)
    ck("โหลดไฟล์ผลได้โดยไม่มี Completed", [(short(r["Contract Code"]), r["Status CPA"]) for r in rows_of(openpyxl.load_workbook(no_done)["CompletedRemark"])[1]], [("P3", NONE)])
    put(page, "#dropPrev", no_done)
    put(page, "#dropDone", DONE_F)
    _, fixed = download(page)
    fw = openpyxl.load_workbook(fixed)
    ck("รอบถัดไปใส่ Completed งาน remark ย้ายจาก History พร้อมชื่อคน , P3 ไม่เจอแล้วเลย 90 วัน = Done , จบเรียบร้อยอยู่ History", ([(short(r["Contract Code"]), r["Status CPA"], r["Assign"]) for r in rows_of(fw["CompletedRemark"])[1][:2]], [short(r["Contract Code"]) for r in rows_of(fw["History"])[1]]), ([("P3", "Done", "สอง"), ("P1", NONE, "หนึ่ง")], ["P2", "H1", "H2"]))
    ck("งาน #Completed with Remark ใหม่ 2 งาน แบ่งคนละงานในไฟล์ผล (พี่ปอนด์ 30/12/2026)", sorted((r["Assign"], r["Status CPA"], r["Date Assign"].date()) for r in rows_of(fw["CompletedRemark"])[1][2:]), sorted([("หนึ่ง", NONE, TODAY), ("สอง", NONE, TODAY)]))
    put(page, "#dropReview", dupf)
    ck("เปลี่ยน Review เป็นไฟล์เสีย ล็อก Completed กลับ ซ่อนสรุป", (lock()[0], page.is_visible("#s2")), (True, False))
    put(page, "#dropReview", REVIEW)
    ck("ใส่ Review ใหม่ผ่าน Completed ที่แนบไว้ยังอยู่", (lock()[0], page.locator("#dropDone.done").count(), page.is_visible("#s2")), (False, 1, True))
    put(page, "#dropPrev", PREV)
    ck("ข้อความผิดหายไป", page.is_visible("#err"), False)
    ck("หัวกลุ่มการ์ด (พี่ปอนด์ 30/12/2026)", page.locator("#chips .group .gl").all_inner_texts(), ["งาน", "งาน #Completed with Remark", "ประวัติ", "งานรายคน", "งานรายคน #Completed with Remark"])
    ck("การ์ดชุดเดียวกับหน้า Draft สีแดงขวาสุดคืองานที่ยังไม่ทำ", (page.locator("#chips .group").first.locator(".chip .l").all_inner_texts()[1:], page.locator("#chips .group").first.locator(".chip").last.get_attribute("class")), (["งานใหม่", "งานเก่า", "ทำแล้ว", "งานที่ยังไม่ทำ"], "chip warn"))
    ck("หัวตารางงานรายคน", page.locator("#perBox th").all_text_contents(), ["ชื่อ", "งานใหม่", "งานทั้งหมด", "ยังไม่ทำ", "วันที่เข้า ReviewCompleted"])
    ck("งานรายคนของ #Completed with Remark หัวเดียวกัน รายเดือน นับหลังแบ่งงานแล้ว (พี่ปอนด์ 30/12/2026)", (page.locator("#perDone th").all_text_contents(), page.locator("#perDone tbody tr").evaluate_all(r"e => e.map(x => [...x.cells].slice(0, 4).map(c => c.textContent).concat(/^((\d\d\/\d{4}|ไม่มีวันที่เข้า ReviewCompleted) \d+ งาน ?)+$/.test(x.cells[4].textContent)))")), (["ชื่อ", "งานใหม่", "งานทั้งหมด", "ยังไม่ทำ", "เดือนที่เข้า ReviewCompleted"], [["หนึ่ง", "1", "2", "2", True], ["สอง", "1", "1", "1", True]]))
    ck("ป้ายวันที่ของแต่ละคนรวมแล้วเท่ายังไม่ทำ", page.evaluate("""() => [...document.querySelectorAll('#perBox tbody tr')].map((r) => { const d = [...r.querySelectorAll('.dchip')]; return d.length > 0 === +r.cells[3].textContent > 0 && d.reduce((a, x) => a + parseInt(x.querySelector('b').textContent), 0) === +r.cells[3].textContent && d.every((x) => /^(\\d\\d\\/\\d\\d\\/\\d{4}|ไม่มีวันที่เข้า ReviewCompleted) \\d+ งาน$/.test(x.textContent)); })"""), [True] * page.locator("#perBox tbody tr").count())
    ck("การ์ด", cards(page), {"แถวใน taskList (Waiting Review Completed)": "7", "งานใหม่": "2", "งานเก่า": "5", "ทำแล้ว": "4", "งานที่ยังไม่ทำ": "3", "แถวใน History": "3"})
    ck("การ์ดชุด Completed แถว ใหม่ เก่า ทำแล้ว ยังไม่ทำ (พี่ปอนด์ 30/12/2026)", (closed(page), page.locator("#chips .group").nth(1).locator(".chip .l").all_inner_texts()), (["3", "2", "1", "0", "3"], ["แถวใน taskList (Completed)", "งานใหม่", "งานเก่า", "ทำแล้ว", "งานที่ยังไม่ทำ"]))
    ck("แถว History เขียนแค่ แถวใน History (พี่ปอนด์ 30/12/2026)", page.locator("#chips .solo .chip .l").all_inner_texts(), ["แถวใน History"])
    ck("ขั้น 02 มีแค่ การ์ดสองชุด History งานรายคน ไม่มีข้อความอธิบาย (พี่ปอนด์ 29/12/2026)", page.evaluate("() => [...document.querySelector('#s2').children].map(e => e.id || e.className).concat([...document.querySelectorAll('#s2 .gl')].map(e => e.textContent))"), ["step", "chips", "งาน", "งาน #Completed with Remark", "ประวัติ", "งานรายคน", "งานรายคน #Completed with Remark"])
    ck("ไม่มีช่องติ๊กแบ่งงานเก่า แบ่งเฉพาะงานใหม่ (พี่ปอนด์ 30/12/2026)", (page.locator("#s3 input[type=checkbox]:not(#people input)").count(), page.inner_text("#share em"), page.inner_text("#tblCnt")), (0, "งานใหม่ 2 งาน แบ่งเป็น", "2 งาน"))
    ck("รายชื่อคน", sorted(page.locator("#people input").evaluate_all("e => e.map(x => x.value)")), ["สอง", "หนึ่ง"])
    page.fill("#newName", "สาม"); page.click("#addName")
    ck("หัวคอลัมน์แรกบอกว่าเป็นแถวไหนใน taskList บรรทัดเดียว", (page.locator("#tbl thead th").first.inner_text(), page.locator("#tbl thead th").first.evaluate("e => e.getBoundingClientRect().height < 42")), ("Row in taskList (Waiting Review Completed)", True))
    ck("ตารางงานรายสัญญา: เฉพาะงานใหม่", [short(t) for t in page.locator("#tbl td.code").all_inner_texts()], ["N1", "N2"])
    page.locator("#tbl tbody tr").nth(0).locator("select").select_option("สาม")
    ck("งาน #Completed with Remark มีบรรทัดแบ่งงานและตารางของตัวเอง (พี่ปอนด์ 30/12/2026)", (page.inner_text("#shareDone em"), page.inner_text("#tblDoneCnt"), page.locator("#tblDone thead tr").first.locator("th").all_inner_texts(), [short(t) for t in page.locator("#tblDone td.code").all_inner_texts()], page.locator("#tblDone tbody tr td:first-child").all_inner_texts()), ("งานใหม่ #Completed with Remark 2 งาน แบ่งเป็น", "2 งาน", ["Row in taskList (Completed)", "Contract Code", "Location Id", "Assign"], ["D1", "D3"], ["5", "7"]))
    d3 = page.locator("#tblDone select").nth(1).input_value()
    page.locator("#tblDone select").nth(0).select_option("สาม")
    ck("เลือกชื่อเองแล้วบรรทัดแบ่งงานกับงานรายคนตามทันที แถวอื่นชื่อเดิม", (d3 != "", page.locator("#tblDone select").nth(1).input_value() == d3, f"สาม {1 + (d3 == 'สาม')} งาน" in page.inner_text("#shareDone"), page.evaluate("n => [...document.querySelectorAll('#perDone tbody tr')].some(r => r.cells[0].textContent === 'สาม' && r.cells[1].textContent === n)", str(1 + (d3 == "สาม"))), page.locator("#perDone").inner_text().count("ไม่มีชื่อ")), (True, True, True, True, 0))
    page.fill("#tblDone thead input[aria-label='ค้นหา Contract Code']", "D3")
    ck("ค้นหาในตาราง Completed ไม่กรองตาราง Review", ([short(t) for t in page.locator("#tblDone td.code").all_inner_texts()], page.locator("#tbl td.code").count()), (["D3"], 2))
    page.fill("#tblDone thead input[aria-label='ค้นหา Contract Code']", "")
    nn, nf = download(page, "#newDl"); nw = openpyxl.load_workbook(nf); nv = {s.title: [[c.value for c in r] for r in s.iter_rows()] for s in nw}
    ck("ไฟล์งานใหม่ ชื่อไฟล์ ชีตเดียว ไม่มีของ #Completed (พี่ปอนด์ 30/12/2026)", (nn, list(nv)), (f"completedContract NewJobs {TODAY:%d-%m-%Y}.xlsx", ["ReviewCompleted"]))
    page.evaluate("document.querySelectorAll('#perBox,#perDone').forEach(e => { e.open = true; })")
    page.screenshot(path=str(SHOTS / "01_full_desktop.png"), full_page=True)
    vis = page.evaluate("() => document.body.innerText + [...document.querySelectorAll('[title],[aria-label],[placeholder]')].map(e => (e.title||'') + (e.getAttribute('aria-label')||'') + (e.placeholder||'')).join(' ')")
    ck("ไม่มีจุดกลาง ขีดยาว และจุลภาคที่มีวรรคหน้าในข้อความบนหน้า", re.findall(r".{0,20}(?:[\u00b7\u2013\u2014]| , ).{0,10}", vis), [])

    print("\n━━ ③ ไฟล์ผล ━━")
    name, out = download(page)
    ck("ชื่อไฟล์", name, f"completedContract {TODAY:%d-%m-%Y}.xlsx")
    w = openpyxl.load_workbook(out)
    ck("7 ชีตตามลำดับ", w.sheetnames, ["ReviewCompleted", "SummaryReviewCompleted", "CompletedRemark", "SummaryCompletedRemark", "History", "SummaryHistory", "How to fill"])
    h, main = rows_of(w["ReviewCompleted"])
    front = ["Contract Code", "Assign", IN, "Rejected Reason", "Status CPA", "Submit Date CPA", "Mail Sent Date"]
    ck("ลำดับคอลัมน์", h, front + [c for c in HEAD if c not in front] + ["Date Assign"])
    ck("ReviewCompleted รหัสกับสถานะ", [(short(r["Contract Code"]), r["Status CPA"]) for r in main], [("A1", "Remark"), ("A2", "Remark"), ("A3", NONE), ("A4", "Re-Approved"), ("A5", NONE), ("N1", "Remark"), ("N2", NONE)])
    full = {r[h.index("Contract Code")].value: [c.value for c in r] for r in w["ReviewCompleted"].iter_rows(min_row=2)}
    ck("ไฟล์งานใหม่ มีทุกคอลัมน์และทุกค่าเท่าชีต ReviewCompleted ของไฟล์เต็ม รวมชื่อที่เลือกเอง นำหน้าด้วยเลขแถว (พี่ปอนด์ 01/01/2027)", (nv["ReviewCompleted"], nv["ReviewCompleted"][1][1 + h.index("Assign")] if len(nv["ReviewCompleted"][1]) > h.index("Assign") + 1 else None), ([["Row in taskList (Waiting Review Completed)", *h], [7, *full[code("N1")]], [8, *full[code("N2")]]], "สาม"))
    m = {short(r["Contract Code"]): r for r in main}
    ck("ข้อความวันที่กับชื่อคงต้นฉบับ", m["A5"]["Rejected Reason"], STAMP)
    ck("ข้อความหลายบรรทัดใช้ของ taskList วันนี้", re.sub(r"_x000D_|\r", "", m["A1"]["Rejected Reason"]), "ขาดเอกสาร\nบรรทัดสอง")
    ck("ค่าที่คนกรอก", (m["A1"]["Assign"], m["A1"]["Submit Date CPA"], m["A4"]["Mail Sent Date"], m["A2"]["Assign"], m["A3"]["Assign"]), ("หนึ่ง", dt.datetime(2026, 12, 5), dt.datetime(2026, 12, 22), "หนึ่ง", None))
    ck("พ.ศ. เป็น ค.ศ.", (m["A1"]["Start Date"], m["A1"]["End Date"]), (dt.datetime(2026, 3, 1), dt.datetime(2028, 2, 29)))
    ck("งานใหม่มีชื่อครบ งานเก่าที่ไม่มีชื่อคงว่าง", [short(r["Contract Code"]) for r in main if r["Assign"] is None], ["A3"])
    ck("Date Assign เฉพาะที่ได้ชื่อวันนี้", [k for k, r in m.items() if r["Date Assign"]], ["N1", "N2"])
    h2, comp = rows_of(w["CompletedRemark"])
    ck("CompletedRemark หัวเดียวกัน ว่าง = ยังไม่ทำ ไม่มีคำ #Completed with Remark ใน Status CPA (พี่ปอนด์ 30/12/2026)", (h2 == h + ["Job Type"], [(short(r["Contract Code"]), r["Status CPA"], r["Assign"]) for r in comp]), (True, [("P1", NONE, "หนึ่ง"), ("P3", "Done", "สอง"), ("D1", NONE, "สาม"), ("D3", NONE, d3)]))
    ck("Job Type ต่อจาก Date Assign กรอง Current ได้เท่าการ์ด (พี่ปอนด์ 30/12/2026)", (h2[-2:], [r["Job Type"] for r in comp], str([r["Job Type"] for r in comp].count("Current")) == closed(page)[0]), (["Date Assign", "Job Type"], ["Current", "Old", "Current", "Current"], True))
    h3, hist = rows_of(w["History"])
    ck("ข้อความจาก Completed ไม่แก้คำสะกด , ข้อความเดิมไม่ถูกวันที่กับชื่อทับ", (comp[0]["Rejected Reason"], hist[0]["Rejected Reason"]), (NEWC, "ขาดเอกสาร"))
    ck("History", (h3[-2:], [(short(r["Contract Code"]), r["Status CPA"], r["Moved Out Date"].date(), r["Moved Out Round"]) for r in hist]), (["Moved Out Date", "Moved Out Round"], [("P2", "Done", TODAY, 1), ("H1", "Done", TODAY, 1), ("H2", NONE, TODAY, 1)]))
    for sh, vals in (("ReviewCompleted", ["Done", "Re-Approved", "Remark"]), ("CompletedRemark", ["Done"])):
        dv = [v for v in w[sh].data_validations.dataValidation if v.type == "list"]
        ck(f"dropdown ในชีต {sh}", [v.formula1 for v in dv], ['"' + ",".join(vals) + '"'])
    z = zipfile.ZipFile(out)
    ck("PivotTable 3 ตัว Table 3 ตัว", (len([n for n in z.namelist() if re.match(r"xl/pivotTables/pivotTable\d", n)]), len([n for n in z.namelist() if n.startswith("xl/tables/")])), (3, 3))
    s1 = [[c.value for c in r] for r in w["SummaryReviewCompleted"].iter_rows()]
    ck("SummaryReviewCompleted แบบ SummaryDraft", (s1[0], s1[2], s1[-1]), (["Status CPA", "(blank)"], ["Assign / Submit Date to ReviewCompleted", "ยังไม่ทำ (Status CPA ว่าง)"], ["รวม", 3]))
    sc = [[c.value for c in r] for r in w["SummaryCompletedRemark"].iter_rows()]
    ck("SummaryCompletedRemark แบบเดียวกัน", (sc[0], sc[2], sc[-1]), (["Status CPA", "(blank)"], ["Assign / Submit Date to ReviewCompleted", "ยังไม่ทำ (Status CPA ว่าง)"], ["รวม", 3]))
    s2 = [[c.value for c in r] for r in w["SummaryHistory"].iter_rows()]
    ck("SummaryHistory แบบเดียวกัน", (s2[0], s2[2], s2[-1]), (["Status CPA", "(Multiple Items)"], ["Assign / Submit Date CPA", "ทำแล้ว (Status CPA มีค่า)"], ["รวม", 2]))

    print("\n━━ ④ รอบถัดไป ━━")
    w["ReviewCompleted"].cell([short(r["Contract Code"]) for r in main].index("A1") + 2, h.index("Status CPA") + 1, "Re-Approved")
    again = TMP / "completedContract.xlsx"
    w.save(again)
    put(page, "#dropPrev", out)
    page.wait_for_selector("#s2:not([hidden])")
    ck("ใส่ไฟล์ผลกลับ ตัวเลขเท่าเดิม ไม่มีงานใหม่ ไม่ย้ายเพิ่ม", (cards(page), closed(page)), ({"แถวใน taskList (Waiting Review Completed)": "7", "งานใหม่": "0", "งานเก่า": "7", "ทำแล้ว": "4", "งานที่ยังไม่ทำ": "3", "แถวใน History": "3"}, ["3", "0", "3", "0", "3"]))
    ck("ไม่มีงานใหม่ ปุ่มไฟล์งานใหม่หาย", page.is_visible("#newDl"), False)
    _, out2 = download(page)
    w2 = openpyxl.load_workbook(out2)
    for sh in ("ReviewCompleted", "CompletedRemark", "History", "SummaryReviewCompleted", "SummaryCompletedRemark", "SummaryHistory"):
        a, b = [[[c.value for c in r] for r in x[sh].iter_rows()] for x in (openpyxl.load_workbook(out), w2)]
        ck(f"รอบสองชีต {sh} เท่าเดิมทุกช่อง", a == b, True)
    put(page, "#dropPrev", again)
    _, out3 = download(page)
    ck("คนแก้ Remark เป็น Re-Approved ในไฟล์ แล้วใส่กลับ ยังเป็น Re-Approved", {short(r["Contract Code"]): r["Status CPA"] for r in rows_of(openpyxl.load_workbook(out3)["ReviewCompleted"])[1]}["A1"], "Re-Approved")

    w["ReviewCompleted"].cell(2, h.index("Date Assign") + 1, "เมื่อวาน"); w["CompletedRemark"].cell(3, h.index("Submit Date CPA") + 1, "#N/A"); w["History"].cell(2, h3.index("Moved Out Date") + 1, "ไม่รู้")
    multi = TMP / "multi.xlsx"; w.save(multi)
    put(page, "#dropPrev", multi)
    ck("ไฟล์ผลของเรา ตรวจครบสามชีต บอกในครั้งเดียว", lines(), ("multi.xlsx ถูกตีกลับ 3 จุด", ["ชีต ReviewCompleted Date Assign: เมื่อวาน แถว 2", "ชีต CompletedRemark Submit Date CPA: #N/A แถว 3", "ชีต History Moved Out Date: ไม่รู้ แถว 2"]))
    ck("ไฟล์ Error มีครบทุกชีต แก้แล้วข้อมูลชีตอื่นไม่หาย", openpyxl.load_workbook(download(page, "#errDl")[1]).sheetnames, ["ReviewCompleted", "CompletedRemark", "History", "How to fill"])

    print("\n━━ ⑤ Template รูป มือถือ บันทึกทับ ━━")
    tn, tp = download(page, "#tpl")
    tw = openpyxl.load_workbook(tp)
    ck("Template ชีตและหัวเหมือนไฟล์ผล", (tn, tw.sheetnames == w.sheetnames, [c.value for c in tw["ReviewCompleted"][1]] == h), ("completedContract Template.xlsx", True, True))
    ck("Template dropdown Status CPA ของ CompletedRemark มีแค่ Done ที่เหลือเว้นว่าง (พี่ปอนด์ 30/12/2026)", [[v.formula1 for v in tw[x].data_validations.dataValidation if v.type == "list"] for x in ("ReviewCompleted", "CompletedRemark")], [['"Done,Re-Approved,Remark"'], ['"Done"']])
    put(page, "#dropPrev", tp)
    ck("ใช้ Template เปล่าเป็นไฟล์รอบก่อนได้", (page.is_visible("#err"), cards(page)["งานใหม่"], closed(page)[0]), (False, "7", "3"))
    put(page, "#dropPrev", PREV)
    iname, ip = download(page, "#img")
    ck("รูปสรุป", (iname, ip.read_bytes()[:4]), (f"completedContract {TODAY:%d-%m-%Y}.png", b"\x89PNG"))
    (SHOTS / "03_image.png").write_bytes(ip.read_bytes())
    page.set_viewport_size({"width": 390, "height": 844})
    page.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
    page.wait_for_timeout(300)
    ck("มือถือ 390 ไม่เลื่อนข้าง", page.evaluate("document.documentElement.scrollWidth"), 390)
    page.screenshot(path=str(SHOTS / "02_full_390.png"), full_page=True)
    ck("ไม่มี error ในคอนโซล", errs, [])

    # บันทึกทับ: ใช้ไฟล์ในพื้นที่ของเบราว์เซอร์ (OPFS) แทนหน้าต่างเลือกไฟล์ของระบบ แบบ browser_cpa
    import base64
    c2 = br.new_context(viewport={"width": 1280, "height": 900})
    c2.add_init_script("window.showOpenFilePicker = async () => { const d = await navigator.storage.getDirectory(); return [await d.getFileHandle('completedContract.xlsx')]; };")
    pg = c2.new_page()
    pg.goto(URL)
    pg.wait_for_function("() => document.documentElement.dataset.ready === '1'")
    b64 = base64.b64encode(PREV.read_bytes()).decode()
    pg.evaluate("async (b) => { const d = await navigator.storage.getDirectory(); const h = await d.getFileHandle('completedContract.xlsx', {create: true}); const w = await h.createWritable(); await w.write(Uint8Array.from(atob(b), c => c.charCodeAt(0))); await w.close(); }", b64)
    put(pg, "#dropReview", REVIEW); put(pg, "#dropDone", DONE_F)
    pg.click("#dropPrev")
    pg.wait_for_selector("#save:not([hidden])", timeout=15000)
    READ = "async () => { const d = await navigator.storage.getDirectory(); const f = await (await d.getFileHandle('completedContract.xlsx')).getFile(); const u = new Uint8Array(await f.arrayBuffer()); let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); }"
    pg.click("#save"); pg.click("#saveAskNo")
    ck("กดยกเลิก ไฟล์ไม่ถูกแก้", pg.evaluate(READ) == b64, True)
    pg.click("#save"); pg.click("#saveAskYes")
    pg.wait_for_selector("#undoSave:not([hidden])", timeout=15000)
    sv = TMP / "saved.xlsx"; sv.write_bytes(base64.b64decode(pg.evaluate(READ)))
    ck("บันทึกทับได้ไฟล์ 7 ชีต", len(openpyxl.load_workbook(sv).sheetnames), 7)
    pg.click("#undoSave")
    pg.wait_for_selector("#undoSave", state="hidden", timeout=15000)
    ck("ย้อนกลับได้ไฟล์เดิมทุกไบต์", pg.evaluate(READ) == b64, True)
    br.close()

print(f"\n{'❌' if failed else '✅'} ผ่าน {passed} ตก {len(failed)}")
sys.exit(1 if failed else 0)
