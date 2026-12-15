import { useMemo, useState } from "react";
import {
  buildExportData,
  downloadTextFile,
  formatCurrency,
  formatDueDate,
  getCounterparty,
  getRecordDate,
  getRecordType,
} from "./invoiceUtils";

function ExtractionHistory({
  records,
  activeId,
  onSelect,
  onDelete,
  deletingId,
}) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((record) => {
      const type = getRecordType(record);
      if (typeFilter !== "all" && type !== typeFilter) return false;
      if (!q) return true;
      const haystack = [
        getCounterparty(record),
        record.vendor,
        record.customer,
        record.documentNumber,
        record.sourceName,
        record.rawText,
        record.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [records, query, typeFilter]);

  return (
    <div className="history-wrap">
      <div className="history-toolbar">
        <input
          type="search"
          className="history-search"
          placeholder="Filter by vendor, customer, doc #, filename, or extracted text…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search saved extractions"
        />
        <div className="tab-strip" role="group" aria-label="Filter by document type">
          <button
            type="button"
            className={typeFilter === "all" ? "is-active" : ""}
            onClick={() => setTypeFilter("all")}
          >
            All ({records.length})
          </button>
          <button
            type="button"
            className={typeFilter === "receipt" ? "is-active" : ""}
            onClick={() => setTypeFilter("receipt")}
          >
            Receipts
          </button>
          <button
            type="button"
            className={typeFilter === "invoice" ? "is-active" : ""}
            onClick={() => setTypeFilter("invoice")}
          >
            Invoices
          </button>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="empty-state">
          <h3>No saved extractions yet</h3>
          <p>
            Upload a receipt or invoice above, verify the extracted text and fields, and save it to
            SQLite history.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h3>No matching records</h3>
          <p>Adjust your search query or document type filter.</p>
        </div>
      ) : (
        <div className="history-grid">
          {filtered.map((record) => {
            const type = getRecordType(record);
            const title =
              record.vendor || getCounterparty(record) || record.sourceName || "Untitled";
            const itemsCount = Array.isArray(record.lineItems) ? record.lineItems.length : 0;
            const snippet = (record.rawText || "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 120);
            const isSelected = activeId === record.id;

            return (
              <article
                key={record.id}
                className={`history-card${isSelected ? " is-selected" : ""}`}
              >
                <div className="history-card-top">
                  <div className="history-card-title">
                    <span className={`doc-pill doc-pill-${type}`}>
                      {type === "receipt" ? "RECEIPT" : "INVOICE"}
                    </span>
                    <strong>{title}</strong>
                    {record.documentNumber && (
                      <span className="mono-badge">#{record.documentNumber}</span>
                    )}
                  </div>
                  <strong className="history-amount">
                    {formatCurrency(record.amount, record.currency)}
                  </strong>
                </div>

                <div className="history-meta">
                  <span>{formatDueDate(getRecordDate(record))}</span>
                  {record.sourceName && <span>{record.sourceName}</span>}
                  <span>
                    {itemsCount} {itemsCount === 1 ? "item" : "items"}
                  </span>
                  <span>
                    {record.rawText
                      ? `${record.rawText.length.toLocaleString()} chars`
                      : "No text"}
                  </span>
                </div>

                {snippet && (
                  <p className="history-snippet">
                    {snippet}
                    {record.rawText.length > 120 ? "…" : ""}
                  </p>
                )}

                <div className="history-actions">
                  <button
                    type="button"
                    className="btn-ghost btn-ghost-accent"
                    onClick={() => onSelect(record)}
                  >
                    {isSelected ? "Active" : "Inspect"}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() =>
                      downloadTextFile(
                        `extraction-${record.id}.json`,
                        JSON.stringify(buildExportData(record), null, 2),
                        "application/json;charset=utf-8"
                      )
                    }
                  >
                    Export JSON
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-ghost-danger"
                    disabled={deletingId === record.id}
                    onClick={() => onDelete(record.id)}
                  >
                    {deletingId === record.id ? "Removing…" : "Delete"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default ExtractionHistory;
