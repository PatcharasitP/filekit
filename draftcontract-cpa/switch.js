// ปุ่มสลับหน้า CPA Draft Contract กับ CPA Completed Contract ใช้ร่วมสองหน้า (พี่ปอนด์ขอ 29/12/2026) สไตล์ .swap อยู่ใน cpa.css
// ไฟล์ที่แนบไว้ห้ามหาย: ยังไม่แนบไฟล์เปิดแท็บเดิม , แนบหรือกำลังอ่านไฟล์อยู่เปิดแท็บใหม่ หน้าเดิมค้างไว้เหมือนเดิม
const link = document.querySelector(".swap a[href]");
link.addEventListener("click", () => {
  const busy = [...document.querySelectorAll(".drop")].some((d) => d.matches(".done, .bad") || d.querySelector("[data-file]").textContent.trim());
  if (busy) { link.target = "_blank"; link.rel = "noopener"; } else { link.removeAttribute("target"); link.removeAttribute("rel"); }
});
