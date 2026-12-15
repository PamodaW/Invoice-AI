export function formatCurrency(amount, currency = "USD") {
  const code = /^[A-Z]{3}$/.test(String(currency || "").toUpperCase())
    ? String(currency).toUpperCase()
    : "USD";
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: code,
    }).format(Number(amount) || 0);
  } catch {
    return `${code} ${(Number(amount) || 0).toFixed(2)}`;
  }
}

export function getRecordType(record) {
  return record.recordType === "receipt" ? "receipt" : "invoice";
}

export function getCounterparty(record) {
  return String(
    record.counterparty ?? record.vendor ?? record.customer ?? record.client ?? ""
  );
}

export function getRecordDate(record) {
  return record.recordDate ?? record.dueDate ?? "";
}

export function getRecordStatus(record) {
  if (getRecordType(record) === "receipt" || String(record.status).toLowerCase() === "paid") {
    return "paid";
  }
  return "unpaid";
}

export function formatDueDate(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.valueOf())) return String(value);

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function buildExportData(draft) {
  return {
    recordType: draft.recordType === "receipt" ? "receipt" : "invoice",
    documentNumber: draft.documentNumber || "",
    vendor: draft.vendor || "",
    customer: draft.customer || "",
    counterparty: draft.counterparty || draft.vendor || draft.customer || "",
    issueDate: draft.issueDate || "",
    recordDate: draft.recordDate || "",
    currency: (draft.currency || "USD").toUpperCase(),
    subtotal: draft.subtotal === "" || draft.subtotal === null ? null : Number(draft.subtotal),
    tax: draft.tax === "" || draft.tax === null ? null : Number(draft.tax),
    discount: draft.discount === "" || draft.discount === null ? null : Number(draft.discount),
    amount: Number(draft.amount) || 0,
    status: draft.recordType === "receipt" ? "paid" : draft.status || "unpaid",
    paymentMethod: draft.paymentMethod || "",
    lineItems: Array.isArray(draft.lineItems) ? draft.lineItems : [],
    notes: draft.notes || "",
    sourceName: draft.sourceName || "",
    rawText: draft.rawText || "",
  };
}

function csvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  return `"${str.replaceAll('"', '""')}"`;
}

export function buildExportCsv(draft) {
  const data = buildExportData(draft);
  const headers = [
    "recordType",
    "documentNumber",
    "vendor",
    "customer",
    "issueDate",
    "recordDate",
    "currency",
    "subtotal",
    "tax",
    "discount",
    "totalAmount",
    "status",
    "paymentMethod",
    "itemDescription",
    "itemQuantity",
    "itemUnitPrice",
    "itemTotal",
    "sourceName",
    "notes",
  ];

  const items = data.lineItems.length > 0
    ? data.lineItems
    : [{ description: "", quantity: "", unitPrice: "", total: "" }];

  const rows = items.map((item) =>
    [
      data.recordType,
      data.documentNumber,
      data.vendor,
      data.customer,
      data.issueDate,
      data.recordDate,
      data.currency,
      data.subtotal ?? "",
      data.tax ?? "",
      data.discount ?? "",
      data.amount,
      data.status,
      data.paymentMethod,
      item.description ?? "",
      item.quantity ?? "",
      item.unitPrice ?? "",
      item.total ?? "",
      data.sourceName,
      data.notes,
    ]
      .map(csvCell)
      .join(",")
  );

  return [headers.map(csvCell).join(","), ...rows].join("\n");
}

export function downloadTextFile(filename, content, mimeType = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
