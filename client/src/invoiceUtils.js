const currencyFormatter = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
});

export function formatCurrency(amount) {
  return currencyFormatter.format(Number(amount) || 0);
}

export function getRecordType(record) {
  return record.recordType === "receipt" ? "receipt" : "invoice";
}

export function getCounterparty(record) {
  return String(record.counterparty ?? record.client ?? "");
}

export function getRecordDate(record) {
  return record.recordDate ?? record.dueDate ?? "";
}

export function getRecordStatus(record) {
  if (getRecordType(record) === "receipt" || String(record.status).toLowerCase() === "paid") {
    return "paid";
  }

  const dueDate = new Date(`${getRecordDate(record)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return !Number.isNaN(dueDate.valueOf()) && dueDate < today ? "overdue" : "unpaid";
}

export function formatDueDate(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.valueOf())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}
