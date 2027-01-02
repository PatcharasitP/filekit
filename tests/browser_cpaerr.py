# ข้อความผิดของหน้า CPA สองหน้า ต้องอยู่ในจอที่คนกำลังมอง (02/01/2027)
# ที่มา: ไฟล์เกินขีด Excel บนเว็บจริง ข้อความเตือนขึ้นด้านบนหน้า แต่ปุ่มดาวน์โหลดอยู่ล่างสุด คนกดแล้วเห็นเหมือนไม่มีอะไรเกิดขึ้น
# ถ้าผิดจะรู้ได้ยังไง: วัดกรอบข้อความเทียบขอบจอหลังกดปุ่มจริง ทั้งจอคอมและมือถือ ; ทำให้เขียนไฟล์ล้มด้วยการบังคับ Blob โยนข้อผิด (ล้มระหว่างสร้างไฟล์ จุดเดียวกับไฟล์เกินขีด)
# รัน: tests/run.sh browser_cpaerr   (ฐาน URL มาจาก FK_BASE fkui.BASE อ่านให้)
import csv
import pathlib
import sys
import tempfile

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import fkui  # noqa: E402

TMP = pathlib.Path(tempfile.mkdtemp(prefix="filekit_cpaerr_"))
IN = "Submit Date from SAR to Waiting Review Completed Contract"
HEAD = ["Contract Code", "Location Id", "Old Location Id", "Start Date", "End Date", "Created Date", "Subcontractor", "Mentor", "ContractDocument", "Head DQM Date", "Remark",
        "Cancelled Reason", "Submit Date from SAR to Waiting Review Legal SMT", "Submit Date to Draft", IN, "Rejected Date", "Rejected By", "Rejected Reason"]
REVIEW = TMP / "taskList (Waiting Review Completed Contract).csv"
with open(REVIEW, "w", encoding="utf-8-sig", newline="") as f:
    csv.writer(f, quoting=csv.QUOTE_ALL).writerows([HEAD] + [[f"ZZXA{n}-2026-C001-0001", "L1", "", "2569-03-01", "2571-02-29", "2569-01-15", "SubA", "Mentor One", "Draft", "0", "", "", "2569-11-20", "2569-12-02", "2569-12-10", "", "", ""] for n in range(1, 8)])
PAGES = {"draft": ("/draftcontract-cpa/", "#dropTask", "#dropDraft", pathlib.Path(__file__).resolve().parent / "fixtures" / "cpa-taskList.csv"), "completed": ("/completedcontract-cpa/", "#dropReview", "#dropPrev", REVIEW)}
SEEN = "() => { const e = document.querySelector('#err'), r = e.getBoundingClientRect(); return !e.hidden && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; }"
BREAK = "() => { window.__c = window.Blob; window.Blob = class { constructor() { throw new Error('ทดสอบเขียนล้ม'); } }; }"
passed, failed = 0, []


def ck(name, got, want):
    global passed
    ok = got == want
    print(("  ✅ " if ok else "  ❌ ") + name + ("" if ok else f"\n      ได้    : {got!r}\n      ควรได้ : {want!r}"))
    passed += ok
    failed.extend([] if ok else [name])


with sync_playwright() as pw:
    br = pw.chromium.launch()
    for name, (path, box, prev, file) in PAGES.items():
        for dev, vp in (("คอม", {"width": 1280, "height": 720}), ("มือถือ", {"width": 390, "height": 740})):
            print(f"\n━━ {name} {dev} ━━")
            page = br.new_context(accept_downloads=True, viewport=vp).new_page()
            page.goto(fkui.BASE + path)
            page.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
            page.set_input_files(f"{box} input", str(file))
            with page.expect_download(timeout=15000) as d:   # Template เปล่าของหน้าเอง ใช้เป็นไฟล์รอบก่อน
                page.click("#tpl")
            d.value.save_as(TMP / f"{name}{vp['width']}.xlsx")
            page.set_input_files(f"{prev} input", str(TMP / f"{name}{vp['width']}.xlsx"))
            page.wait_for_selector("#newName", state="visible", timeout=8000)
            page.fill("#newName", "คนหนึ่ง")
            page.click("#addName")
            page.wait_for_selector("#dl", state="visible", timeout=8000)
            page.locator("#dl").scroll_into_view_if_needed()
            page.wait_for_timeout(200)
            ck("ก่อนกด ที่ของข้อความอยู่นอกจอ (เคสนี้วัดได้จริง)", page.evaluate("() => document.querySelector('#err').parentElement.getBoundingClientRect().bottom < innerHeight && document.querySelector('#dl').getBoundingClientRect().top > 0 && scrollY > 0"), True)
            label = page.inner_text("#dlText")
            page.evaluate(BREAK)
            page.click("#dl")
            page.wait_for_function("() => !document.querySelector('#err').hidden", timeout=30000)
            page.wait_for_timeout(700)
            ck("กดดาวน์โหลดแล้วเขียนไม่สำเร็จ ข้อความอยู่ในจอ", (page.evaluate(SEEN), "ทดสอบเขียนล้ม" in page.inner_text("#err")), (True, True))
            ck("เขียนไม่สำเร็จ คำบนปุ่มกลับเป็นเหมือนเดิม ไม่ค้างเปอร์เซ็นต์", page.inner_text("#dlText"), label)
            page.evaluate("() => { window.Blob = window.__c; }")
            with page.expect_download(timeout=30000):
                page.click("#dl")
            page.wait_for_timeout(300)
            ck("กดใหม่แล้วสำเร็จ ข้อความผิดเดิมหายไป", page.is_hidden("#err"), True)
            page.context.close()
    br.close()
print(f"\nผ่าน {passed} ข้อ, ตก {len(failed)} ข้อ")
sys.exit(1 if failed else 0)
