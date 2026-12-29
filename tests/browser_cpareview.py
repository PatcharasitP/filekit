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
CWR, NONE = "#Completed with Remark", "No Rejected Reason"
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
    old("A3", None, None, None), old("A4", "ขาดเอกสาร", "สอง", "Re-App.", mail="22/12/2026รอบ2"), old("A5", None, "สอง", None),
    old("P1", "ขาดเอกสาร", "หนึ่ง", "ค้าง Remark"), old("P2", "ขาดเอกสาร", "หนึ่ง", "ค้าง Remark", mail=" "),
    old("P3", CWR, "สอง", CWR, start="#N/A"), old("P3", CWR, "สอง", CWR, start="#N/A"),
    old("H1", None, "สอง", "Done"), old("H2", None, "สอง", None)]
for r, row in enumerate(PREV_ROWS, 3):
    for c, v in enumerate(row, 1):
        if v is not None:
            ws.cell(r, c, v)
wb.save(PREV)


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


def cards(page):
    return dict(zip(page.locator("#chips .chip .l").evaluate_all("e => e.map(x => x.firstChild.textContent)"), page.locator("#chips .chip .n").all_inner_texts()))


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
    lock = lambda: (page.locator("#dropDone.locked").count() == 1, page.is_disabled("#dropDone input"), page.inner_text("#doneHint"))
    DROP = """([name, text]) => { const d = new DataTransfer(); d.items.add(new File([text], name)); document.querySelector('#dropDone').dispatchEvent(new DragEvent('drop', {dataTransfer: d, bubbles: true, cancelable: true})); }"""
    ck("ตอนเริ่ม ช่อง Completed ล็อก บอกให้ใส่ Review ก่อน และบอกว่าไม่บังคับ", (lock(), "ไม่บังคับ" in page.inner_text("#dropDone")), ((True, True, "ใส่ taskList Review ก่อน"), True))
    page.evaluate(DROP, [DONE_F.name, DONE_F.read_text("utf-8-sig")]); page.wait_for_timeout(400)
    ck("ลากไฟล์มาวางตอนล็อก ไม่รับและบอกเหตุผล", ("ใส่ไฟล์ taskList (Waiting Review Completed Contract) ก่อน" in page.inner_text("#err"), page.locator("#dropDone.done").count()), (True, 0))
    put(page, "#dropReview", DONE_F)
    ck("ไฟล์ Completed ในช่อง Review ต้องหยุดและบอกว่าสลับช่อง", ("สลับช่อง" in page.inner_text("#err"), page.is_visible("#s2")), (True, False))
    ck("Review อ่านไม่ผ่าน ยังล็อกอยู่", lock()[0], True)
    put(page, "#dropReview", REVIEW)
    ck("ใส่ Review ผ่านแล้วปลดล็อก", lock(), (False, False, "ลากไฟล์มาวาง หรือกดเพื่อเลือก"))
    page.evaluate(DROP, [DONE_F.name, DONE_F.read_text("utf-8-sig")]); page.wait_for_selector("#dropDone.done", timeout=10000)
    ck("ลากวางหลังปลดล็อกรับไฟล์ และมีปุ่มเอาออก", page.is_visible("#doneOff"), True)
    page.click("#doneOff")
    ck("เอาออกแล้วช่องว่าง", (page.locator("#dropDone.done").count(), page.inner_text("#dropDone [data-file]"), page.is_visible("#doneOff")), (0, "", False))
    put(page, "#dropDone", REVIEW)
    ck("ไฟล์ Review ในช่อง Completed ต้องหยุด", "ไม่มีคำ completed with remark เลย" in page.inner_text("#err"), True)
    put(page, "#dropReview", PREV)
    ck("ไฟล์รอบก่อนในช่อง Review ต้องหยุด", "น่าจะเป็นไฟล์รอบก่อน" in page.inner_text("#err"), True)
    put(page, "#dropPrev", pathlib.Path(__file__).resolve().parent / "fixtures" / "cpa-draftContract.xlsx")
    ck("ไฟล์ของหน้า Draft ต้องหยุด", "CPA Draft Contract" in page.inner_text("#err"), True)
    dupf = TMP / "dup.csv"
    write_csv(dupf, [task("A1"), task("A1"), task("A2")])
    put(page, "#dropReview", dupf)
    ck("รหัสซ้ำใน taskList ตีกลับพร้อมเลขแถว", "Row 3: Contract Code ซ้ำกับแถว 2" in page.inner_text("#err"), True)
    _, ef = download(page, "#errDl")
    eh, er = rows_of(openpyxl.load_workbook(ef)["Data"])
    ck("ไฟล์ Error บอกจุดผิดที่แถวเดิม", (eh[-1], er[1]["ERROR"], er[0]["ERROR"]), ("ERROR", "Row 3: Contract Code ซ้ำกับแถว 2", None))

    print("\n━━ ② ไม่ใส่ Completed แล้วค่อยใส่ ━━")
    put(page, "#dropReview", REVIEW)
    ck("ยังไม่มีไฟล์รอบก่อน ไม่โชว์สรุป", page.is_visible("#s2"), False)
    put(page, "#dropPrev", PREV)
    ck("ไฟล์ Completed ที่แนบไว้อ่านไม่ผ่าน ไม่คำนวณจนกว่าจะแก้หรือเอาออก", page.is_visible("#s2"), False)
    page.click("#doneOff")
    page.wait_for_selector("#s2:not([hidden])", timeout=10000)
    ck("ไม่ใส่ Completed: P1 P2 เป็น Done", page.locator("#chips .chip small").all_inner_texts()[0], "#Completed with Remark 1, Done 2, Re-Approved 0")
    _, no_done = download(page)
    ck("โหลดไฟล์ผลได้โดยไม่มี Completed", [(short(r["Contract Code"]), r["Status CPA"]) for r in rows_of(openpyxl.load_workbook(no_done)["Completed"])[1]], [("P1", "Done"), ("P2", "Done"), ("P3", CWR)])
    put(page, "#dropPrev", no_done)
    put(page, "#dropDone", DONE_F)
    _, fixed = download(page)
    ck("รอบถัดไปใส่ Completed แก้ Done เป็น CWR ให้เอง", [(short(r["Contract Code"]), r["Status CPA"]) for r in rows_of(openpyxl.load_workbook(fixed)["Completed"])[1]], [("P1", CWR), ("P2", "Done"), ("D1", CWR)])
    put(page, "#dropReview", dupf)
    ck("เปลี่ยน Review เป็นไฟล์เสีย ล็อก Completed กลับ ซ่อนสรุป", (lock()[0], page.is_visible("#s2")), (True, False))
    put(page, "#dropReview", REVIEW)
    ck("ใส่ Review ใหม่ผ่าน Completed ที่แนบไว้ยังอยู่", (lock()[0], page.locator("#dropDone.done").count(), page.is_visible("#s2")), (False, 1, True))
    put(page, "#dropPrev", PREV)
    ck("ข้อความผิดหายไป", page.is_visible("#err"), False)
    ck("การ์ด", cards(page), {"งานใน ReviewCompleted": "7", "งานใหม่": "2", "Remark": "3", NONE: "3", "Re-Approved": "1", "แถวใน Completed": "3", "แถวใน History": "3"})
    ck("แยกสถานะของชีต Completed", page.locator("#chips .chip small").all_inner_texts(), ["#Completed with Remark 2, Done 1, Re-Approved 0", "ย้ายมารอบนี้ 3"])
    ck("ขั้น 02 มีแค่ การ์ด 5 ใบ Completed History งานรายคน ไม่มีข้อความอธิบาย (พี่ปอนด์ 29/12/2026)", page.evaluate("() => [...document.querySelector('#s2').children].map(e => e.id || e.className).concat([...document.querySelectorAll('#s2 .gl')].map(e => e.textContent))"), ["step", "chips", "งานที่รอตรวจ", "ออกจาก Review แล้ว", "งานรายคน"])
    ck("แบ่งงานใหม่กับงานเก่าที่ไม่มีชื่อ", page.inner_text("#share em"), "งานใหม่ 2 งาน กับงานเก่าที่ยังไม่มีชื่อ 1 งาน แบ่งเป็น")
    page.uncheck("#oldBlank")
    ck("ปิดตัวเลือกงานเก่า", page.inner_text("#share em"), "งานใหม่ 2 งาน แบ่งเป็น")
    page.check("#oldBlank")
    ck("รายชื่อคน", sorted(page.locator("#people input").evaluate_all("e => e.map(x => x.value)")), ["สอง", "หนึ่ง"])
    page.fill("#newName", "สาม"); page.click("#addName")
    ck("ตารางงานรายสัญญา: ใหม่ กับไม่มีชื่อ", [short(t) for t in page.locator("#tbl td.code").all_inner_texts()], ["A3", "N1", "N2"])
    page.locator("#tbl tbody tr").nth(0).locator("select").select_option("สาม")
    page.evaluate("document.querySelector('#perBox').open = true")
    page.screenshot(path=str(SHOTS / "01_full_desktop.png"), full_page=True)
    vis = page.evaluate("() => document.body.innerText + [...document.querySelectorAll('[title],[aria-label],[placeholder]')].map(e => (e.title||'') + (e.getAttribute('aria-label')||'') + (e.placeholder||'')).join(' ')")
    ck("ไม่มีจุดกลาง ขีดยาว และจุลภาคที่มีวรรคหน้าในข้อความบนหน้า", re.findall(r".{0,20}(?:[\u00b7\u2013\u2014]| , ).{0,10}", vis), [])

    print("\n━━ ③ ไฟล์ผล ━━")
    name, out = download(page)
    ck("ชื่อไฟล์", name, f"completedContract {TODAY:%d-%m-%Y}.xlsx")
    w = openpyxl.load_workbook(out)
    ck("6 ชีตตามลำดับ", w.sheetnames, ["ReviewCompleted", "SummaryReviewCompleted", "Completed", "History", "SummaryHistory", "How to fill"])
    h, main = rows_of(w["ReviewCompleted"])
    front = ["Contract Code", "Assign", IN, "Rejected Reason", "Status CPA", "Submit Date CPA", "Mail Sent Date"]
    ck("ลำดับคอลัมน์", h, front + [c for c in HEAD if c not in front] + ["Date Assign"])
    ck("ReviewCompleted รหัสกับสถานะ", [(short(r["Contract Code"]), r["Status CPA"]) for r in main], [("A1", "Remark"), ("A2", "Remark"), ("A3", NONE), ("A4", "Re-Approved"), ("A5", NONE), ("N1", "Remark"), ("N2", NONE)])
    m = {short(r["Contract Code"]): r for r in main}
    ck("ข้อความวันที่กับชื่อคงต้นฉบับ", m["A5"]["Rejected Reason"], STAMP)
    ck("ข้อความหลายบรรทัดใช้ของ taskList วันนี้", re.sub(r"_x000D_|\r", "", m["A1"]["Rejected Reason"]), "ขาดเอกสาร\nบรรทัดสอง")
    ck("ค่าที่คนกรอก", (m["A1"]["Assign"], m["A1"]["Submit Date CPA"], m["A4"]["Mail Sent Date"], m["A2"]["Assign"], m["A3"]["Assign"]), ("หนึ่ง", dt.datetime(2026, 12, 5), "22/12/2026รอบ2", "หนึ่ง", "สาม"))
    ck("พ.ศ. เป็น ค.ศ.", (m["A1"]["Start Date"], m["A1"]["End Date"]), (dt.datetime(2026, 3, 1), dt.datetime(2028, 2, 29)))
    ck("ทุกแถวใน ReviewCompleted มีชื่อ", [r["Assign"] is not None for r in main], [True] * 7)
    ck("Date Assign เฉพาะที่ได้ชื่อวันนี้", [k for k, r in m.items() if r["Date Assign"]], ["A3", "N1", "N2"])
    h2, comp = rows_of(w["Completed"])
    ck("Completed หัวเดียวกัน รหัส สถานะ Assign", (h2 == h, [(short(r["Contract Code"]), r["Status CPA"], r["Assign"]) for r in comp]), (True, [("P1", CWR, "หนึ่ง"), ("P2", "Done", "หนึ่ง"), ("D1", CWR, None)]))
    ck("ข้อความจาก Completed ไม่แก้คำสะกด , ข้อความเดิมไม่ถูกวันที่กับชื่อทับ", (comp[0]["Rejected Reason"], comp[1]["Rejected Reason"]), (NEWC, "ขาดเอกสาร"))
    h3, hist = rows_of(w["History"])
    ck("History", (h3[-2:], [(short(r["Contract Code"]), r["Status CPA"], r["Moved Out Date"].date(), r["Moved Out Round"]) for r in hist]), (["Moved Out Date", "Moved Out Round"], [("P3", CWR, TODAY, 1), ("H1", "Done", TODAY, 1), ("H2", NONE, TODAY, 1)]))
    ck("P3 ไม่อยู่ทั้งสองไฟล์ไป History ค่า #N/A คงไว้", hist[0]["Start Date"], "#N/A")
    for sh in ("ReviewCompleted", "Completed"):
        dv = [v for v in w[sh].data_validations.dataValidation if v.type == "list"]
        ck(f"dropdown 5 ค่าในชีต {sh}", [v.formula1 for v in dv], ['"' + ",".join([CWR, "Done", "Re-Approved", "Remark", NONE]) + '"'])
    z = zipfile.ZipFile(out)
    ck("PivotTable 2 ตัว Table 2 ตัว", (len([n for n in z.namelist() if re.match(r"xl/pivotTables/pivotTable\d", n)]), len([n for n in z.namelist() if n.startswith("xl/tables/")])), (2, 2))
    s1 = [[c.value for c in r] for r in w["SummaryReviewCompleted"].iter_rows()]
    ck("สรุป: หัว และแถวรวมนับเฉพาะ ReviewCompleted", (s1[1], s1[-1]), (["Assign / " + IN, "Re-Approved", "Remark", NONE, "Grand Total"], ["Grand Total", 1, 3, 3, 7]))
    s2 = [[c.value for c in r] for r in w["SummaryHistory"].iter_rows()]
    ck("สรุป History", (s2[1], s2[-1]), (["Submit Date CPA / Assign", CWR, "Done", NONE, "Grand Total"], ["Grand Total", 1, 1, 1, 3]))

    print("\n━━ ④ รอบถัดไป ━━")
    w["ReviewCompleted"].cell([short(r["Contract Code"]) for r in main].index("A1") + 2, h.index("Status CPA") + 1, "Re-Approved")
    again = TMP / "completedContract.xlsx"
    w.save(again)
    put(page, "#dropPrev", out)
    page.wait_for_selector("#s2:not([hidden])")
    ck("ใส่ไฟล์ผลกลับ ตัวเลขเท่าเดิม ไม่มีงานใหม่ ไม่ย้ายเพิ่ม", (cards(page), page.locator("#chips .chip small").all_inner_texts()[1]), ({"งานใน ReviewCompleted": "7", "งานใหม่": "0", "Remark": "3", NONE: "3", "Re-Approved": "1", "แถวใน Completed": "3", "แถวใน History": "3"}, "ย้ายมารอบนี้ 0"))
    _, out2 = download(page)
    w2 = openpyxl.load_workbook(out2)
    for sh in ("ReviewCompleted", "Completed", "History", "SummaryReviewCompleted", "SummaryHistory"):
        a, b = [[[c.value for c in r] for r in x[sh].iter_rows()] for x in (openpyxl.load_workbook(out), w2)]
        ck(f"รอบสองชีต {sh} เท่าเดิมทุกช่อง", a == b, True)
    put(page, "#dropPrev", again)
    _, out3 = download(page)
    ck("คนแก้ Remark เป็น Re-Approved ในไฟล์ แล้วใส่กลับ ยังเป็น Re-Approved", {short(r["Contract Code"]): r["Status CPA"] for r in rows_of(openpyxl.load_workbook(out3)["ReviewCompleted"])[1]}["A1"], "Re-Approved")

    print("\n━━ ⑤ Template รูป มือถือ บันทึกทับ ━━")
    tn, tp = download(page, "#tpl")
    tw = openpyxl.load_workbook(tp)
    ck("Template ชีตและหัวเหมือนไฟล์ผล", (tn, tw.sheetnames == w.sheetnames, [c.value for c in tw["ReviewCompleted"][1]] == h), ("completedContract Template.xlsx", True, True))
    put(page, "#dropPrev", tp)
    ck("ใช้ Template เปล่าเป็นไฟล์รอบก่อนได้", (page.is_visible("#err"), cards(page)["งานใหม่"], cards(page)["แถวใน Completed"]), (False, "7", "2"))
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
    ck("บันทึกทับได้ไฟล์ 6 ชีต", len(openpyxl.load_workbook(sv).sheetnames), 6)
    pg.click("#undoSave")
    pg.wait_for_selector("#undoSave", state="hidden", timeout=15000)
    ck("ย้อนกลับได้ไฟล์เดิมทุกไบต์", pg.evaluate(READ) == b64, True)
    br.close()

print(f"\n{'❌' if failed else '✅'} ผ่าน {passed} ตก {len(failed)}")
sys.exit(1 if failed else 0)
