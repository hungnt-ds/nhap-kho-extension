// ==============================
// content.js — Paste & Fill
// (bản đã chỉnh cho nhap_kho_popup.html)
// ==============================

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function setInputValue(el, value) {
  if (!el) return;
  el.focus();
  el.value = value ?? "";
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.blur();
}

// ---- Chuẩn hóa ngày: dd/mm/yyyy -> yyyy-mm-dd (input[type=date]) ----
function toHtmlDate(v) {
  if (!v) return "";
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s; // đã đúng
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/); // dd/mm/yyyy
  if (m) {
    const dd = String(m[1]).padStart(2, "0");
    const mm = String(m[2]).padStart(2, "0");
    const yyyy = m[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  return s; // fallback giữ nguyên
}

// ---- Lấy các phần tử đúng theo file html bạn đang dùng ----
function getFormRefs() {
  return {
    date:      document.querySelector("#ngayNhap"),     // <input type="date">
    foodName:  document.querySelector("#tenThucPham"),  // <input>
    quantity:  document.querySelector("#soLuong"),      // <input type="number">
    price:     document.querySelector("#gia"),          // <input/number>
    supplier:  document.querySelector("#ncc"),          // <select>
    expiry:    document.querySelector("#hanSd"),        // <input type="date">
    preserved: document.querySelector("#baoQuan"),      // <input text>
    saveBtn:   document.querySelector("#btnSave"),      // <button>
  };
}

// ---- So khớp tên NCC theo option có sẵn (có alias + bỏ dấu) ----
function normalizeVN(s) {
  return (s||"")
    .toString()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // bỏ dấu
    .replace(/[^a-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// Tùy biến map tên NCC trong bảng -> tên option thực tế trên trang (viết thêm nếu cần)
const SUPPLIER_ALIAS = {
  "cong ty thuc pham minh an": "THỰC PHẨM SẠCH",
  "hai san bac au": "CỬU LONG",
  "hai san minh phu": "CỬU LONG",
  "nong san xanh": "BỒ CÔNG ANH",
  "oliva import": "VINAFOCO",
  "gao an khang": "CỬU LONG",
  // thêm các cặp khác nếu tên trong bảng không trùng 100% option
};

function setSelectByText(selectEl, inputText) {
  if (!selectEl || !inputText) return;

  const raw = String(inputText).trim();
  const normInput = normalizeVN(raw);

  // 1) Thử alias -> chọn đúng option theo alias (match chính xác text option)
  const aliasTarget = SUPPLIER_ALIAS[normInput];
  if (aliasTarget) {
    for (let i = 0; i < selectEl.options.length; i++) {
      if (selectEl.options[i].text.trim().toUpperCase() === aliasTarget.toUpperCase()) {
        selectEl.selectedIndex = i;
        selectEl.dispatchEvent(new Event("change", { bubbles: true }));
        return;
      }
    }
  }

  // 2) So khớp lỏng theo chuẩn hóa (exact > contains > token overlap)
  let bestIdx = 0; // default: "Không có nhà cung cấp" nếu option đầu là vậy
  let bestScore = -1;

  const inputTokens = new Set(normInput.split(" ").filter(Boolean));

  for (let i = 0; i < selectEl.options.length; i++) {
    const opt = selectEl.options[i];
    const normOpt = normalizeVN(opt.text || "");

    let score = 0;
    if (normOpt === normInput) score = 100;
    else if (normOpt.includes(normInput)) score = 70;
    else {
      const optTokens = new Set(normOpt.split(" ").filter(Boolean));
      let overlap = 0;
      inputTokens.forEach(t => { if (optTokens.has(t)) overlap++; });
      score = overlap; // càng nhiều token trùng càng tốt
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  selectEl.selectedIndex = bestIdx;
  selectEl.dispatchEvent(new Event("change", { bubbles: true }));
}

// ---- Điền 1 dòng ----
async function fillOneRow(row, mapping) {
  const { nameKey, qtyKey, priceKey, supplierKey, expiryKey, preservedKey, dateKey } = mapping;
  const refs = getFormRefs();

  // Ngày nhập kho
  if (refs.date && row[dateKey]) {
    setInputValue(refs.date, toHtmlDate(row[dateKey]));
    await sleep(100);
  }

  // Tên thực phẩm (input thường)
  if (refs.foodName && row[nameKey]) {
    setInputValue(refs.foodName, row[nameKey]);
    await sleep(60);
  }

  // Số lượng
  if (refs.quantity && row[qtyKey] != null) {
    const val = String(row[qtyKey]).replace(",", "."); // '12,5' -> '12.5'
    setInputValue(refs.quantity, val);
    await sleep(50);
  }

  // Giá
  if (refs.price && row[priceKey] != null) {
    const val = String(row[priceKey]).replace(/[^\d.,-]/g, "").replaceAll(",", "");
    setInputValue(refs.price, val);
    await sleep(50);
  }

  // Nhà cung cấp (chọn option gần đúng)
  if (refs.supplier && row[supplierKey]) {
    setSelectByText(refs.supplier, row[supplierKey]);
    await sleep(60);
  }

  // Hạn sử dụng
  if (refs.expiry && row[expiryKey]) {
    setInputValue(refs.expiry, toHtmlDate(row[expiryKey]));
    await sleep(80);
  }

  // Điều kiện bảo quản
  if (refs.preserved && row[preservedKey]) {
    setInputValue(refs.preserved, row[preservedKey]);
    await sleep(50);
  }

  // Lưu
  if (refs.saveBtn) {
    refs.saveBtn.click();
    await sleep(400); // đợi trang xử lý/xóa form
  }
}

// ---- Nhận dữ liệu từ popup ----
chrome.runtime.onMessage.addListener(async (msg, sender, sendResponse) => {
  if (msg?.type === "PASTE_AND_FILL") {
    const { rows, mapping, startIndex } = msg.payload || {};
    let ok = 0, fail = 0;
    for (let i = startIndex || 0; i < rows.length; i++) {
      try {
        await fillOneRow(rows[i], mapping);
        ok++;
      } catch (e) {
        console.error("Fill row error", e);
        fail++;
      }
    }
    sendResponse({ ok, fail });
  }
});
