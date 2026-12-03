# สร้างไฟล์ทดสอบของหน้า CPA Draft Contract (draftcontract-cpa/) ด้วยข้อมูลสมมติทั้งหมด
# หัวคอลัมน์ตรงกับไฟล์จริงของงาน (taskList.csv จาก SMT 18 คอลัมน์ , draftContract.xlsx ชีต Draft 24 คอลัมน์)
# ที่มา 03/12/2026 พี่ปอนด์ให้ไฟล์จริงมาดูโครง ฟ้าอ่านแค่หัวคอลัมน์และสถิติ ไม่คัดค่าจริงมาใช้
#
# เคสที่ใส่ตั้งใจ (ตัวเลขข้างล่างใช้เป็นคำตอบในเทส):
#   taskList 12 แถว
#     6 แถวเจอใน Draft มี Assign แล้ว (A001..A006) ; A002 มี Remark "Done 02/12/26"
#     2 แถวเจอใน Draft แต่ Assign ว่าง (B001 B002)
#     1 แถวเจอเฉพาะในชีต History ของไฟล์รอบก่อน (L001 ไม่มีในชีต Draft) ใช้กับไฟล์ draftContract_prev
#     3 แถวใหม่ (N001..N003)
#     A003 ในไฟล์ taskList มีเว้นวรรคท้ายและตัวพิมพ์เล็ก ต้องยังจับคู่ได้
#   draftContract ชีต Draft 13 แถว
#     A001..A006 , B001 B002 , D001 D002 D003 (ไม่อยู่ใน taskList ต้องลงชีต History) , A004 ซ้ำสองแถว (แถวแรก Assign ว่าง แถวหลัง "กิ๊ก")
#     แถวรหัสว่าง 1 แถว (ต้องไม่ลง History ไม่ถูกนับ)
import csv, datetime as dt, os, sys
from openpyxl import Workbook
from openpyxl.styles import PatternFill, Font

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "tests", "fixtures")
os.makedirs(OUT, exist_ok=True)

TASK_HEAD = ["Contract Code", "Location Id", "Old Location Id", "Start Date", "End Date", "Created Date", "Subcontractor",
             "Mentor", "ContractDocument", "Head DQM Date", "Remark", "Cancelled Reason",
             "Submit Date from SAR to Waiting Review Legal SMT", "Submit Date to Draft",
             "Submit Date from SAR to Waiting Review Completed Contract", "Rejected Date", "Rejected By", "Rejected Reason"]
DRAFT_HEAD = TASK_HEAD[:17] + ["Reject reason", "Task status", "Date Assign", "Assign", "Remark CPA", "Status CPA", "Submit Date CPA"]


def code(p, n):
    return f"ZZX{p}{n:03d}-2026-C001-0001"


def loc(p, n):
    return f"ZZX{p}{n:03d}"


def task_row(c, i):
    d = dt.date(2026, 3, 1) + dt.timedelta(days=i)
    return [c, c[:7], c[:7], d.isoformat(), (d + dt.timedelta(days=1095)).isoformat(), "2026-01-15", "SubA", "Mentor One",
            "Draft", "0", "", "", "2026-11-20", "2026-12-02", "", "", "", ""]


tasks = [code("A", n) for n in range(1, 7)] + [code("B", 1), code("B", 2), code("L", 1)] + [code("N", n) for n in range(1, 4)]
rows = []
for i, c in enumerate(tasks):
    r = task_row(c, i)
    if c == code("A", 3):
        r[0] = c.lower() + "  "          # คีย์ตัวเล็กมีเว้นวรรคท้าย
    rows.append(r)
with open(os.path.join(OUT, "cpa-taskList.csv"), "w", encoding="utf-8-sig", newline="") as f:
    w = csv.writer(f)
    w.writerow(TASK_HEAD)
    w.writerows(rows)

ASSIGN = {1: "ปีม", 2: "กิ๊ก", 3: "ปีม", 4: "กิ๊ก", 5: "น้อง", 6: "ปีม"}


def draft_row(c, assign, remark, date_assign):
    base = task_row(c, 0)
    r = base[:17] + ["", "Approved", date_assign, assign, remark, None, None]
    r[3] = dt.datetime(2026, 3, 1)
    r[5] = dt.datetime(2026, 1, 15)
    return r


def write_draft(path, with_log):
    wb = Workbook()
    ws = wb.active
    ws.title = "Draft"
    ws.append(DRAFT_HEAD)
    for n in range(1, 7):
        if n == 4:
            ws.append(draft_row(code("A", 4), None, None, None))   # แถวซ้ำแถวแรก Assign ว่าง
        ws.append(draft_row(code("A", n), ASSIGN[n], "Done 02/12/26" if n == 2 else None, dt.datetime(2026, 12, 1)))
    ws.append(draft_row(code("B", 1), None, None, None))
    ws.append(draft_row(code("B", 2), "", None, None))
    for n in range(1, 4):
        ws.append(draft_row(code("D", n), "กิ๊ก", "done 01/12/26", dt.datetime(2026, 11, 28)))
    ws.append([None] * len(DRAFT_HEAD))
    ws.append([None] * len(DRAFT_HEAD))  # แถวว่างทั้งแถว ทดสอบเลขแถวที่ข้ามแถวว่าง (Contract Code บังคับกรอกตั้งแต่ 04/12/2026 แถวที่มีข้อมูลแต่รหัสว่างจะถูกตีกลับ)
    fill = PatternFill("solid", fgColor="C6EFCE")
    for c in ws[1]:
        c.fill = fill
        c.font = Font(bold=True)
    ws.auto_filter.ref = f"A1:X{ws.max_row}"
    if with_log:
        lg = wb.create_sheet("History")
        lg.append(DRAFT_HEAD + ["Moved Out Date"])
        lg.append(draft_row(code("L", 1), "น้อง", "Back to draft 2nd", dt.datetime(2026, 11, 1)) + [dt.datetime(2026, 11, 20)])
        lg.append(draft_row(code("Q", 1), "ปีม", "done 10/11/26", dt.datetime(2026, 11, 1)) + [dt.datetime(2026, 11, 20)])
    wb.save(path)


write_draft(os.path.join(OUT, "cpa-draftContract.xlsx"), False)
write_draft(os.path.join(OUT, "cpa-draftContract-prev.xlsx"), True)
print("ok", OUT)

# taskList แบบ .xlsx (เผื่อทีมเปิด csv แล้วบันทึกเป็น xlsx) เนื้อเดียวกับ csv วันที่เป็นวันที่จริง
wbt = Workbook()
wt = wbt.active
wt.title = "taskList"
wt.append(TASK_HEAD)
for r in rows:
    wt.append([dt.datetime.fromisoformat(v) if isinstance(v, str) and len(v) == 10 and v[4] == "-" else v for v in r])
wbt.save(os.path.join(OUT, "cpa-taskList.xlsx"))
print("ok xlsx")
