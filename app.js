import { db } from "./firebase-config.js";
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// ==========================================
// 1. ตั้งค่าระบบ (เปลี่ยนรหัสผ่านเหรัญญิกตรงนี้)
// ==========================================
const ADMIN_PIN = "11112005";
let isAdminUnlocked = false;

const TOTAL_WEEKS = 18;
const CURRENT_ACTIVE_WEEK = 0; // เปิดเทอม 2 สัปดาห์ที่ 0 (แก้เป็น 1, 2, 3... ตามสัปดาห์ที่เริ่มเก็บจริง)
const WEEKLY_RATE = 20;

const INITIAL_MEMBERS = [
  { name: "041นายพัชรดนัย ชัยฤทธิ์", paidAmount: 200 },
  { name: "042นายภูษณวิชญ์ เพิ่มสัตย์", paidAmount: 200 },
  { name: "043นายรัชชานนท์ สมศรี", paidAmount: 140 },
  { name: "050นายธนวัฒน์ โพรงแจ้", paidAmount: 200 },
  { name: "052นายพัศพงศ์ ฉิมผลเฉลิม", paidAmount: 100 },
  { name: "053นายพุฒิพงศ์ จนะศิลป์", paidAmount: 200 },
  { name: "054นายสหพล ฉิมหาพาลี", paidAmount: 200 },
  { name: "055นายอธิเทพ ศิริเลิศ", paidAmount: 80 },
  { name: "056นางสาวกาญกนก มีทรัพย์มั่น", paidAmount: 200 },
  { name: "058นายอนิรักษ์ ชาวเนื้อดี", paidAmount: 120 },
  { name: "059นายนิธิวิรุฬห์ ภูมิมาลา", paidAmount: 200 },
  { name: "060นายกรวิชญ์ บัวหอม", paidAmount: 160 },
  { name: "062นางสาวกฤติมา หงษ์หิรัญ", paidAmount: 200 },
  { name: "064นายเฉลิมเกียรติ อนันต์สถิตย์", paidAmount: 60 },
  { name: "065นายโตมอญ แช่มทอง", paidAmount: 200 },
  { name: "066นายปวิธชาต คงสมบัติ", paidAmount: 140 },
  { name: "069นายหัตถา พิโสรัมย์", paidAmount: 200 },
  { name: "070นายอภิสิทธิ์ อดทน", paidAmount: 120 },
  { name: "071นายณัฐพล กันตะศรี", paidAmount: 200 },
  { name: "073นายธนาธิป จตุรนต์รัศมี", paidAmount: 100 },
  { name: "075นางสาวศลิษา ตุนสมจิต", paidAmount: 200 },
  { name: "077นายอภิสิทธิ์ แจ่มบุญรัตน์", paidAmount: 80 },
  { name: "079นายรัตสิน บุตรเพ็ชร", paidAmount: 200 },
  { name: "080นายธนกฤต จิโรชรภัส", paidAmount: 200 },
  { name: "081นายวุฒิชัย แสงประทุม", paidAmount: 100 },
  { name: "082นายสิทธาสรณ์ พัฒนผดุงวิทยา", paidAmount: 200 },
  { name: "085นายวัสธีร์ อังกุรสุชน", paidAmount: 120 }
];

let membersList = [];
let transactionsList = [];

const todayStr = new Date().toISOString().split("T")[0];
if (document.getElementById("pay-date")) document.getElementById("pay-date").value = todayStr;
if (document.getElementById("exp-date")) document.getElementById("exp-date").value = todayStr;

// ==========================================
// 2. ย่อรูปสลิปเป็น Base64 (ใช้แทน Storage ฟรี 100%)
// ==========================================
function compressImageToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 500;
        const scale = img.width > MAX_WIDTH ? MAX_WIDTH / img.width : 1;
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.6));
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

// ==========================================
// 3. ระบบสลับแท็บหน้าจอ
// ==========================================
function switchTab(tabName) {
  document.querySelectorAll(".tab-content").forEach((el) => {
    el.classList.add("hidden");
  });
  const targetTab = document.getElementById(`tab-${tabName}`);
  if (targetTab) targetTab.classList.remove("hidden");

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const isTarget = btn.getAttribute("data-tab") === tabName;
    if (isTarget) {
      btn.classList.add("bg-emerald-600", "text-white");
      btn.classList.remove("bg-zinc-800", "text-zinc-300", "hover:bg-zinc-700");
    } else {
      btn.classList.remove("bg-emerald-600", "text-white");
      btn.classList.add("bg-zinc-800", "text-zinc-300", "hover:bg-zinc-700");
    }
  });
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tabName = btn.getAttribute("data-tab");
    if (tabName === "admin") {
      if (isAdminUnlocked) {
        switchTab("admin");
        return;
      }
      const inputPin = prompt("กรุณากรอกรหัสผ่านเหรัญญิก (PIN):");
      if (inputPin === ADMIN_PIN) {
        isAdminUnlocked = true;
        renderHistoryList();
        switchTab("admin");
      } else if (inputPin !== null) {
        alert("❌ รหัสผ่านไม่ถูกต้อง!");
      }
    } else {
      switchTab(tabName);
    }
  });
});

// ==========================================
// 4. สร้างหัวตาราง Week 1 - 18 (เทอม 2)
// ==========================================
function buildMatrixHeader() {
  const headerRow = document.getElementById("matrix-header");
  if (!headerRow) return;

  let thHtml = `
    <th class="py-3 px-3 sticky left-0 bg-zinc-950 z-10">ชื่อ - นามสกุล</th>
    <th class="py-3 px-3 text-right">รวมสะสม (฿)</th>
  `;
  for (let w = 1; w <= TOTAL_WEEKS; w++) {
    thHtml += `<th class="py-3 px-2 text-center">W${w}</th>`;
  }
  headerRow.innerHTML = thHtml;
}

// ==========================================
// 5. ดึงข้อมูลแบบ Real-time จาก Firestore
// ==========================================
function initRealtimeListeners() {
  buildMatrixHeader();

  const membersQuery = query(collection(db, "members"), orderBy("name", "asc"));
  onSnapshot(membersQuery, (snapshot) => {
    membersList = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    updateMemberDropdown();
    renderAll();
  });

  const txQuery = query(collection(db, "transactions"), orderBy("createdAt", "desc"));
  onSnapshot(txQuery, (snapshot) => {
    transactionsList = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    renderAll();
  });
}

// ==========================================
// 6. คำนวณยอดเงินและแสดงผลหน้า Dashboard
// ==========================================
function renderAll() {
  let totalIncome = 0;
  let totalExpense = 0;
  const term2Payments = {}; // เก็บเฉพาะยอดที่โอนเข้ามาใหม่ในเทอม 2

  transactionsList.forEach((tx) => {
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") {
      totalIncome += amt;
      if (!tx.isInitial && tx.memberName) {
        term2Payments[tx.memberName] = (term2Payments[tx.memberName] || 0) + amt;
      }
    } else if (tx.type === "expense") {
      totalExpense += amt;
    }
  });

  const netBalance = totalIncome - totalExpense;

  const elBal = document.getElementById("total-balance");
  const elInc = document.getElementById("total-income");
  const elExp = document.getElementById("total-expense");
  if (elBal) elBal.innerText = `฿${netBalance.toLocaleString()}`;
  if (elInc) elInc.innerText = `฿${totalIncome.toLocaleString()}`;
  if (elExp) elExp.innerText = `฿${totalExpense.toLocaleString()}`;

  renderWeeklyTable(term2Payments);
  renderHistoryList();
}

function renderWeeklyTable(term2Payments) {
  const tbody = document.getElementById("member-status-list");
  if (!tbody) return;

  if (membersList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="20" class="text-center py-6 text-zinc-500">ยังไม่มีข้อมูลรายชื่อสมาชิก (กรุณากดนำเข้าข้อมูลในหน้า ⚙️ เหรัญญิก)</td></tr>`;
    return;
  }

  let html = "";
  membersList.forEach((m) => {
    const term1Paid = Number(m.paidAmount) || 0; // ยอดยกมาจากเทอม 1
    const term2Paid = term2Payments[m.name] || 0; // ยอดที่จ่ายใหม่ในเทอม 2
    const totalAllTime = term1Paid + term2Paid; // ยอดรวมทั้งหมดโชว์ในช่อง "รวมสะสม"

    // นับจุดสีเขียวเฉพาะยอดที่จ่ายเข้ามาใหม่ในเทอม 2 เท่านั้น (เริ่มที่ 0 ช่อง)
    const term2WeeksPaid = Math.floor(term2Paid / WEEKLY_RATE);
    let cellsHtml = "";

    for (let w = 1; w <= TOTAL_WEEKS; w++) {
      if (w <= term2WeeksPaid) {
        cellsHtml += `<td class="p-2 text-center"><span class="inline-block w-3.5 h-3.5 rounded bg-emerald-500" title="จ่ายแล้ว (เทอม 2)"></span></td>`;
      } else if (w <= CURRENT_ACTIVE_WEEK) {
        cellsHtml += `<td class="p-2 text-center"><span class="inline-block w-3.5 h-3.5 rounded bg-rose-600" title="ค้างจ่าย"></span></td>`;
      } else {
        cellsHtml += `<td class="p-2 text-center"><span class="inline-block w-3.5 h-3.5 rounded bg-zinc-800 border border-zinc-700" title="ยังไม่ถึงกำหนด"></span></td>`;
      }
    }

    html += `
      <tr class="hover:bg-zinc-800/40 transition">
        <td class="py-2.5 px-3 font-medium text-zinc-200 sticky left-0 bg-zinc-900 z-10">${m.name}</td>
        <td class="py-2.5 px-3 text-right font-semibold text-emerald-400">฿${totalAllTime}</td>
        ${cellsHtml}
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

function renderHistoryList() {
  const listEl = document.getElementById("transaction-list");
  if (!listEl) return;

  if (transactionsList.length === 0) {
    listEl.innerHTML = `<p class="text-zinc-500 text-sm">ยังไม่มีประวัติรายการเข้า - ออก</p>`;
    return;
  }

  listEl.innerHTML = transactionsList
    .map((tx) => {
      const isIncome = tx.type === "income";
      const title = isIncome ? (tx.memberName || "รายรับ") : (tx.note || "ค่าใช้จ่ายห้อง");
      const badgeColor = isIncome ? "text-emerald-400" : "text-rose-400";
      const sign = isIncome ? "+" : "-";
      const slipBtn = tx.slipUrl
        ? `<button onclick="window.openSlipModal('${tx.slipUrl}')" class="text-xs bg-zinc-800 hover:bg-zinc-700 text-sky-400 px-2.5 py-1 rounded border border-zinc-700 ml-2">ดูสลิป</button>`
        : "";
      const deleteBtn = isAdminUnlocked
        ? `<button onclick="window.deleteTransaction('${tx.id}')" class="text-xs bg-rose-950/60 hover:bg-rose-900 text-rose-400 px-2 py-1 rounded ml-2">ลบ</button>`
        : "";

      return `
        <div class="flex items-center justify-between py-3 border-b border-zinc-800/70 last:border-none">
          <div>
            <div class="font-medium text-zinc-200">${title} ${slipBtn}</div>
            <div class="text-xs text-zinc-500">${tx.date || ""} ${tx.note && isIncome ? `• ${tx.note}` : ""}</div>
          </div>
          <div class="flex items-center">
            <span class="font-bold ${badgeColor}">${sign}฿${Number(tx.amount).toLocaleString()}</span>
            ${deleteBtn}
          </div>
        </div>
      `;
    })
    .join("");
}

function updateMemberDropdown() {
  const select = document.getElementById("pay-member");
  if (!select) return;
  const currentVal = select.value;
  select.innerHTML =
    `<option value="">-- เลือกรายชื่อ --</option>` +
    membersList.map((m) => `<option value="${m.name}">${m.name}</option>`).join("");
  if (currentVal) select.value = currentVal;
}

window.openSlipModal = (base64Url) => {
  const win = window.open();
  if (win) {
    win.document.write(`<body style="margin:0;background:#111;display:flex;justify-content:center;align-items:center;height:100vh;"><img src="${base64Url}" style="max-width:95%;max-height:95%;border-radius:8px;"/></body>`);
  }
};

window.deleteTransaction = async (id) => {
  if (!isAdminUnlocked) return;
  if (confirm("ต้องการลบรายการนี้ใช่หรือไม่?")) {
    await deleteDoc(doc(db, "transactions", id));
  }
};

// ==========================================
// 7. ฟอร์มแจ้งโอน / อัปสลิป
// ==========================================
document.getElementById("payment-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("submit-btn");
  const memberName = document.getElementById("pay-member")?.value;
  const date = document.getElementById("pay-date")?.value || todayStr;
  const amount = Number(document.getElementById("pay-amount")?.value);
  const note = document.getElementById("pay-note")?.value || "";
  const fileInput = document.getElementById("pay-slip");
  const file = fileInput?.files?.[0];

  if (!memberName || !amount || amount <= 0) {
    alert("กรุณาเลือกชื่อและกรอกจำนวนเงินให้ถูกต้อง");
    return;
  }

  try {
    if (btn) {
      btn.disabled = true;
      btn.innerText = "⏳ กำลังบันทึกข้อมูลและย่อรูปสลิป...";
    }

    let slipBase64 = "";
    if (file) {
      slipBase64 = await compressImageToBase64(file);
    }

    await addDoc(collection(db, "transactions"), {
      type: "income",
      memberName,
      amount,
      note,
      date,
      slipUrl: slipBase64,
      isInitial: false,
      createdAt: serverTimestamp()
    });

    alert("✅ แจ้งโอนเงินเรียบร้อยแล้ว!");
    e.target.reset();
    if (document.getElementById("pay-date")) document.getElementById("pay-date").value = todayStr;
    switchTab("dashboard");
  } catch (err) {
    alert("เกิดข้อผิดพลาดในการบันทึก: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerText = "ส่งข้อมูลแจ้งโอน";
    }
  }
});

// ==========================================
// 8. หน้าเหรัญญิก: บันทึกค่าใช้จ่าย / เพิ่มเพื่อน / นำเข้าข้อมูล
// ==========================================
document.getElementById("expense-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const note = document.getElementById("exp-note")?.value.trim();
  const amount = Number(document.getElementById("exp-amount")?.value);
  const date = document.getElementById("exp-date")?.value || todayStr;

  if (!note || !amount || amount <= 0) {
    alert("กรุณากรอกรายละเอียดและจำนวนเงินให้ครบ");
    return;
  }

  try {
    await addDoc(collection(db, "transactions"), {
      type: "expense",
      note,
      amount,
      date,
      isInitial: false,
      createdAt: serverTimestamp()
    });
    alert("✅ บันทึกค่าใช้จ่ายเรียบร้อย!");
    e.target.reset();
    if (document.getElementById("exp-date")) document.getElementById("exp-date").value = todayStr;
    switchTab("dashboard");
  } catch (err) {
    alert("เกิดข้อผิดพลาด: " + err.message);
  }
});

document.getElementById("member-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("new-member-name");
  const name = input?.value.trim();
  if (!name) return;

  try {
    await addDoc(collection(db, "members"), {
      name,
      paidAmount: 0
    });
    alert(`✅ เพิ่มรายชื่อ "${name}" เรียบร้อย!`);
    input.value = "";
  } catch (err) {
    alert("เกิดข้อผิดพลาด: " + err.message);
  }
});

document.getElementById("seed-btn")?.addEventListener("click", async () => {
  const btn = document.getElementById("seed-btn");
  if (!confirm("ยืนยันการนำเข้าข้อมูลสมาชิกทั้ง 27 คน และยอดยกมา (3,720 - 662 บาท)?")) return;

  try {
    btn.disabled = true;
    btn.innerText = "⏳ กำลังนำเข้าข้อมูลทั้งหมด กรุณารอสักครู่...";

    for (const m of INITIAL_MEMBERS) {
      await addDoc(collection(db, "members"), m);
    }

    await addDoc(collection(db, "transactions"), {
      type: "income",
      memberName: "ยอดยกมาจากเทอม 1 (Google Sheets เดิม)",
      amount: 3720,
      date: "2026-12-04",
      note: "ยอดเงินเก็บสะสมเดิมของสมาชิก 27 คน",
      isInitial: true,
      createdAt: serverTimestamp()
    });

    await addDoc(collection(db, "transactions"), {
      type: "expense",
      note: "ค่าใช้จ่ายห้องสะสมเดิม (เทอม 1)",
      amount: 662,
      date: "2026-12-04",
      isInitial: true,
      createdAt: serverTimestamp()
    });

    alert("✅ นำเข้าข้อมูลครบทั้ง 27 คนและยอดเงิน 3,720 - 662 = 3,058 บาท เรียบร้อยแล้ว!");
    switchTab("dashboard");
  } catch (err) {
    alert("เกิดข้อผิดพลาด: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerText = "🚀 นำเข้าข้อมูลทั้งหมด (กดครั้งเดียว)";
  }
});

// เริ่มต้นทำงานทันที
initRealtimeListeners();