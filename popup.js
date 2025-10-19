// popup.js — parse TSV/CSV từ clipboard người dùng, cho chọn ánh xạ cột và chạy

const $ = (sel) => document.querySelector(sel);
const selects = [
  "#col-name", "#col-qty", "#col-price", "#col-supplier",
  "#col-expiry", "#col-preserved", "#col-date"
].map($);

function guessDelimiter(text) {
  // Ưu tiên tab; nếu không có tab, thử dấu phẩy/;/
  if (text.includes("\t")) return "\t";
  if (text.includes(";")) return ";";
  return ",";
}

function parseTable(text) {
  const delim = guessDelimiter(text);
  const rows = text
    .trim()
    .split(/\r?\n/)
    .map(line => line.split(delim).map(c => c.trim()));
  return rows;
}

function populateColumnSelectors(headerRow) {
  const options = headerRow.map((h, i) => ({ idx: i, label: h || `Cột ${i+1}` }));
  const fill = (sel, defaultIdx = 0) => {
    sel.innerHTML = "";
    sel.append(new Option("(Không dùng)", "", true, false));
    options.forEach(o => {
      sel.append(new Option(`${o.idx + 1} — ${o.label}`, o.idx));
    });
    if (defaultIdx < headerRow.length) sel.value = String(defaultIdx);
  };

  // Gợi ý: 0: tên, 1: mã (bỏ), 2: giá, 3: NCC ... tùy bảng của bạn
  fill($("#col-name"), 0);
  fill($("#col-qty"), 2);
  fill($("#col-price"), 3);
  fill($("#col-supplier"), 4);
  fill($("#col-expiry"), 5);
  fill($("#col-preserved"), 6);
  fill($("#col-date"), 1);
}

function getMappingObject() {
  const getVal = sel => {
    const v = sel.value;
    return v === "" ? null : Number(v);
  };
  return {
    nameKey: getVal($("#col-name")),
    qtyKey: getVal($("#col-qty")),
    priceKey: getVal($("#col-price")),
    supplierKey: getVal($("#col-supplier")),
    expiryKey: getVal($("#col-expiry")),
    preservedKey: getVal($("#col-preserved")),
    dateKey: getVal($("#col-date")),
  };
}

$("#paste").addEventListener("input", () => {
  const text = $("#paste").value;
  if (!text.trim()) return;
  const table = parseTable(text);
  const header = table[0] || [];
  populateColumnSelectors(header);
});

$("#run").addEventListener("click", async () => {
  const text = $("#paste").value;
  if (!text.trim()) {
    $("#status").textContent = "Hãy dán dữ liệu từ Excel trước.";
    return;
  }
  const table = parseTable(text);

  let start = Number($("#startRow").value || 2);
  const skipHeader = $("#skipHeader").value === "1";
  if (skipHeader && start <= 1) start = 2;

  const header = table[0] || [];
  const mapping = getMappingObject();
  const rows = [];

  for (let r = (skipHeader ? 1 : 0); r < table.length; r++) {
    const arr = table[r];
    const obj = {};
    // map dynamic theo index
    obj[mapping.nameKey] = arr[mapping.nameKey ?? -1];
    obj[mapping.qtyKey] = arr[mapping.qtyKey ?? -1];
    obj[mapping.priceKey] = arr[mapping.priceKey ?? -1];
    obj[mapping.supplierKey] = arr[mapping.supplierKey ?? -1];
    obj[mapping.expiryKey] = arr[mapping.expiryKey ?? -1];
    obj[mapping.preservedKey] = arr[mapping.preservedKey ?? -1];
    obj[mapping.dateKey] = arr[mapping.dateKey ?? -1];

    // chuyển sang bản ghi chuẩn: map bằng key là chỉ số cột
    rows.push(arr);
  }

  // Gói rows như mảng array-of-arrays + mapping index-based
  const payload = {
    rows: table.map(r => r),
    mapping: {
      nameKey: mapping.nameKey,
      qtyKey: mapping.qtyKey,
      priceKey: mapping.priceKey,
      supplierKey: mapping.supplierKey,
      expiryKey: mapping.expiryKey,
      preservedKey: mapping.preservedKey,
      dateKey: mapping.dateKey,
    },
    // startIndex: hàng bắt đầu trong content (0-based)
    startIndex: (skipHeader ? (start - 2) : (start - 1))
  };

  // Chuyển rows thành array of objects theo mapping khi đến content
  // Ở content.js mình đọc lại rows[i][colIndex]

  // Gọi tab hiện tại
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    $("#status").textContent = "Không tìm thấy tab hiện tại.";
    return;
  }

  // Trước khi gửi, chuyển rows thành array-of-objects theo mapping để content dễ dùng:
  const toObj = (arr) => ({
    [mapping.nameKey]: arr[mapping.nameKey ?? -1],
    [mapping.qtyKey]: arr[mapping.qtyKey ?? -1],
    [mapping.priceKey]: arr[mapping.priceKey ?? -1],
    [mapping.supplierKey]: arr[mapping.supplierKey ?? -1],
    [mapping.expiryKey]: arr[mapping.expiryKey ?? -1],
    [mapping.preservedKey]: arr[mapping.preservedKey ?? -1],
    [mapping.dateKey]: arr[mapping.dateKey ?? -1],
  });
  const objRows = table.slice(skipHeader ? 1 : 0).map(toObj);

  chrome.tabs.sendMessage(tab.id, {
    type: "PASTE_AND_FILL",
    payload: {
      rows: objRows,
      mapping: {
        nameKey: mapping.nameKey,
        qtyKey: mapping.qtyKey,
        priceKey: mapping.priceKey,
        supplierKey: mapping.supplierKey,
        expiryKey: mapping.expiryKey,
        preservedKey: mapping.preservedKey,
        dateKey: mapping.dateKey
      },
      startIndex: Math.max(0, start - (skipHeader ? 2 : 1))
    }
  }, (res) => {
    if (chrome.runtime.lastError) {
      $("#status").textContent = "Lỗi gửi dữ liệu: " + chrome.runtime.lastError.message;
      return;
    }
    $("#status").textContent = `Xong: ${res?.ok ?? 0} dòng, Lỗi: ${res?.fail ?? 0}`;
  });
});
