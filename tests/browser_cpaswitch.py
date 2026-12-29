# ปุ่มสลับหน้า CPA Draft Contract กับ CPA Completed Contract (draftcontract-cpa/switch.js) ตรวจทั้งสองหน้า
# ถ้าผิดจะรู้ได้ยังไง: วัดตำแหน่งจริงที่ 1360 กับ 390 , กดจริงแล้วดูหัวหน้าและรหัสตอบ , แนบไฟล์แล้วกด ต้องได้แท็บใหม่และหน้าเดิมยังมีไฟล์
# รัน: tests/run.sh browser_cpaswitch (ฐาน URL มาจาก FK_BASE fkui.BASE อ่านให้)
import os
import pathlib
import sys
import tempfile

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import fkui  # noqa: E402

SHOTS = pathlib.Path(os.environ.get("CPA_SHOTS", tempfile.mkdtemp(prefix="filekit_cpaswitch_")))
TASK = pathlib.Path(__file__).resolve().parent / "fixtures" / "cpa-taskList.csv"
PAGES = {"draftcontract-cpa": ("CPA Draft Contract", "Draft Contract", "#dropTask", "completedcontract-cpa"),
         "completedcontract-cpa": ("CPA Completed Contract", "Completed Contract", "#dropReview", "draftcontract-cpa")}
passed, failed = 0, []


def ck(name, got, want=True):
    global passed
    ok = got == want
    print(("  ✅ " if ok else "  ❌ ") + name + ("" if ok else f"\n      ได้    : {got!r}\n      ควรได้ : {want!r}"))
    if ok:
        passed += 1
    else:
        failed.append(name)


with sync_playwright() as pw:
    br = pw.chromium.launch()
    for path, (title, here, drop, other) in PAGES.items():
        print(f"\n━━ {title} ━━")
        ctx = br.new_context(viewport={"width": 1360, "height": 900})
        page = ctx.new_page()
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        url = f"{fkui.BASE}/{path}/"
        ready = lambda p: p.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
        page.goto(url)
        ready(page)
        if not page.locator(".swap").count():
            ck("มีปุ่มสลับหน้า", False)
            continue
        ck("ลำดับปุ่ม และหน้าที่อยู่เด่นพร้อม aria-current", (page.locator(".swap > *").all_inner_texts(), page.inner_text(".swap [aria-current=page]"), page.eval_on_selector(".swap [aria-current]", "e => getComputedStyle(e).backgroundColor")),
           (["Draft Contract", "Completed Contract"], here, "rgb(20, 98, 196)"))
        ck("อีกปุ่มเป็นลิงก์แบบ relative", page.get_attribute(".swap a", "href"), f"../{other}/")
        box = lambda s: page.eval_on_selector(s, "e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }")
        n, h, c = box(".swap"), box("h1"), box("#s1")
        ck("1360: ชิดขวาเท่าขอบการ์ด อยู่แถวเดียวกับหัว ไม่ทับหัว", (abs(n[2] - c[2]) < 1, n[1] < h[3] and n[3] > h[1], n[0] > h[2] or h[2] - h[0] > 0 and page.evaluate("() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('h1')); return r.getBoundingClientRect().right < document.querySelector('.swap').getBoundingClientRect().left; }")), (True, True, True))
        page.screenshot(path=str(SHOTS / f"switch_{path}_1360.png"))
        page.set_viewport_size({"width": 390, "height": 844})
        n, sub = box(".swap"), box("header p")
        ck("390: ลงใต้หัว ไม่ล้น", (n[1] >= sub[3], n[0] >= 0 and n[2] <= 390, page.evaluate("document.documentElement.scrollWidth"), page.evaluate("[...document.querySelectorAll('.swap > *')].every(e => e.scrollWidth <= e.clientWidth)")), (True, True, 390, True))
        page.screenshot(path=str(SHOTS / f"switch_{path}_390.png"))
        page.set_viewport_size({"width": 1360, "height": 900})
        # ยังไม่แนบไฟล์: แท็บเดิม ใช้คีย์บอร์ด
        page.focus(".swap a")
        with page.expect_navigation() as nav:
            page.keyboard.press("Enter")
        ck("ยังไม่แนบไฟล์ กด Enter เปิดอีกหน้าในแท็บเดิม ตอบ 200", (nav.value.status, page.url, page.inner_text("h1"), len(ctx.pages)), (200, f"{fkui.BASE}/{other}/", PAGES[other][0], 1))
        # แนบไฟล์แล้ว: แท็บใหม่ หน้าเดิมค้างไว้
        page.goto(url)
        ready(page)
        page.set_input_files(f"{drop} input", str(TASK))
        page.wait_for_function(f"() => /done|bad/.test(document.querySelector('{drop}').className)", timeout=15000)
        before = page.inner_text(f"{drop} [data-file]"), page.get_attribute(drop, "class")
        with ctx.expect_page() as np:
            page.click(".swap a")
        new = np.value
        ready(new)
        ck("แนบไฟล์แล้วกด เปิดแท็บใหม่ถึงอีกหน้า", (new.inner_text("h1"), len(ctx.pages), page.get_attribute(".swap a", "rel")), (PAGES[other][0], 2, "noopener"))
        ck("หน้าเดิมยังอยู่และไฟล์ยังแนบอยู่", (page.url, page.inner_text(f"{drop} [data-file]"), page.get_attribute(drop, "class")), (url, *before))
        ck("แนบไฟล์ติดจริง", "แนบแล้ว" in before[0])
        ck("ไม่มี error ในคอนโซล", errs, [])
        ctx.close()
    br.close()
print(f"\n{'❌' if failed else '✅'} ผ่าน {passed} ตก {len(failed)}")
sys.exit(1 if failed else 0)
