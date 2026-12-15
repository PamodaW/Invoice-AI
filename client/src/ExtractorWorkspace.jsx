import { useEffect, useMemo, useState } from "react";
import { createInvoice, extractInvoice, extractInvoiceFile, updateInvoice } from "./api";
import {
  buildExportCsv,
  buildExportData,
  downloadTextFile,
  formatCurrency,
  formatDueDate,
} from "./invoiceUtils";

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

function createEmptyDraft() {
  return {
    id: null,
    recordType: "receipt",
    documentNumber: "",
    vendor: "",
    customer: "",
    counterparty: "",
    issueDate: "",
    recordDate: "",
    currency: "USD",
    subtotal: "",
    tax: "",
    discount: "",
    amount: "",
    status: "paid",
    paymentMethod: "",
    lineItems: [],
    notes: "",
    sourceName: "",
    sourceType: "text",
    rawText: "",
  };
}

function recordToDraft(record) {
  if (!record) return createEmptyDraft();
  const recordType = record.recordType === "receipt" ? "receipt" : "invoice";
  return {
    id: record.id ?? null,
    recordType,
    documentNumber: record.documentNumber ?? "",
    vendor: record.vendor || (recordType === "receipt" ? record.counterparty ?? "" : ""),
    customer: record.customer || (recordType === "invoice" ? record.counterparty ?? "" : ""),
    counterparty: record.counterparty ?? record.client ?? "",
    issueDate: record.issueDate ?? "",
    recordDate: record.recordDate ?? record.dueDate ?? "",
    currency: record.currency ?? "USD",
    subtotal: record.subtotal ?? "",
    tax: record.tax ?? "",
    discount: record.discount ?? "",
    amount: record.amount != null ? String(record.amount) : "",
    status: recordType === "receipt" || record.status === "paid" ? "paid" : "unpaid",
    paymentMethod: record.paymentMethod ?? "",
    lineItems: Array.isArray(record.lineItems)
      ? record.lineItems.map((item) => ({
          description: item.description ?? "",
          quantity: item.quantity ?? "",
          unitPrice: item.unitPrice ?? "",
          total: item.total ?? "",
        }))
      : [],
    notes: record.notes ?? "",
    sourceName: record.sourceName ?? "",
    sourceType: record.sourceType ?? "text",
    rawText: record.rawText ?? "",
  };
}

function Icon({ name, size = 16 }) {
  const paths = {
    upload: (
      <>
        <path d="M12 15V4m-4.5 4.5L12 4l4.5 4.5" />
        <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
      </>
    ),
    scan: (
      <>
        <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2" />
        <path d="M7 12h10" />
      </>
    ),
    copy: (
      <>
        <rect x="9" y="9" width="11" height="11" rx="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </>
    ),
    download: (
      <>
        <path d="M12 4v11m-4.5-4.5L12 15l4.5-4.5" />
        <path d="M5 19h14" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m17 7-10 10M7 7l10 10" />,
    plus: <path d="M12 5v14m-7-7h14" />,
    save: (
      <>
        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z" />
        <path d="M17 21v-7H7v7M7 3v5h8" />
      </>
    ),
    file: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6M8 13h8M8 17h5" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function ExtractorWorkspace({ activeRecord, onSaved, onResetActive, fileInputRef }) {
  const [draft, setDraft] = useState(() => recordToDraft(activeRecord));
  const [previewUrl, setPreviewUrl] = useState("");
  const [previewMeta, setPreviewMeta] = useState(null);
  const [leftTab, setLeftTab] = useState("split");
  const [viewMode, setViewMode] = useState("fields");
  const [dragging, setDragging] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [progressMessage, setProgressMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(() =>
    activeRecord
      ? `Opened saved ${activeRecord.recordType === "receipt" ? "receipt" : "invoice"} #${activeRecord.id}.`
      : ""
  );
  const [copiedTarget, setCopiedTarget] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const jsonPreview = useMemo(
    () => JSON.stringify(buildExportData(draft), null, 2),
    [draft]
  );

  const textStats = useMemo(() => {
    const raw = draft.rawText || "";
    const lines = raw ? raw.split(/\r?\n/).length : 0;
    return { chars: raw.length, lines };
  }, [draft.rawText]);

  function updateField(name, value) {
    setDraft((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "recordType") {
        next.status = value === "receipt" ? "paid" : "unpaid";
      }
      if (
        name === "vendor" &&
        next.recordType === "receipt" &&
        (!prev.counterparty || prev.counterparty === prev.vendor)
      ) {
        next.counterparty = value;
      }
      if (
        name === "customer" &&
        next.recordType === "invoice" &&
        (!prev.counterparty || prev.counterparty === prev.customer)
      ) {
        next.counterparty = value;
      }
      return next;
    });
  }

  function applyExtractedResult(fields, meta = {}) {
    const extractedType = fields.recordType === "receipt" ? "receipt" : "invoice";
    const fallbackCounterparty = fields.counterparty ?? "";
    const vendor =
      fields.vendor || (extractedType === "receipt" ? fallbackCounterparty : "");
    const customer =
      fields.customer || (extractedType === "invoice" ? fallbackCounterparty : "");

    setDraft((prev) => ({
      ...prev,
      recordType: extractedType,
      documentNumber: fields.documentNumber ?? "",
      vendor,
      customer,
      counterparty: fallbackCounterparty || vendor || customer,
      issueDate: fields.issueDate ?? "",
      recordDate: fields.recordDate ?? "",
      currency: fields.currency ?? "USD",
      subtotal: fields.subtotal ?? "",
      tax: fields.tax ?? "",
      discount: fields.discount ?? "",
      amount: fields.amount != null ? String(fields.amount) : "",
      status: extractedType === "receipt" || fields.status === "paid" ? "paid" : "unpaid",
      paymentMethod: fields.paymentMethod ?? "",
      lineItems: Array.isArray(fields.lineItems)
        ? fields.lineItems.map((item) => ({
            description: item.description ?? "",
            quantity: item.quantity ?? "",
            unitPrice: item.unitPrice ?? "",
            total: item.total ?? "",
          }))
        : [],
      notes: fields.notes ?? "",
      rawText: fields.text ?? prev.rawText,
      sourceName: meta.sourceName ?? prev.sourceName,
      sourceType: meta.sourceType ?? prev.sourceType,
    }));
  }

  async function handleFile(file) {
    if (!file) return;
    setError("");
    setNotice("");

    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("Unsupported format. Please upload a PDF, PNG, JPG, or WEBP file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("File exceeds the 10 MB limit.");
      return;
    }

    if (activeRecord) onResetActive();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (file.type.startsWith("image/")) {
      setPreviewUrl(URL.createObjectURL(file));
      setLeftTab("split");
    } else {
      setPreviewUrl("");
      setLeftTab("text");
    }
    setPreviewMeta({ name: file.name, type: file.type, size: file.size });

    setExtracting(true);
    setProgressMessage(`Extracting text from ${file.name} and parsing structured fields…`);
    try {
      const fields = await extractInvoiceFile(file);
      setDraft((prev) => ({ ...createEmptyDraft(), rawText: prev.rawText }));
      applyExtractedResult(fields, {
        sourceName: file.name,
        sourceType: file.type,
      });
      if (fields.aiWarning) {
        setNotice(fields.aiWarning);
      } else {
        setNotice(`Extracted text and structured fields from ${file.name}.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setExtracting(false);
      setProgressMessage("");
    }
  }

  async function handleExtractText() {
    if (!draft.rawText.trim()) return;
    setError("");
    setNotice("");
    setExtracting(true);
    setProgressMessage("Parsing structured fields from raw text…");
    try {
      const fields = await extractInvoice(draft.rawText);
      applyExtractedResult(fields, {
        sourceName: draft.sourceName || "Pasted text",
        sourceType: draft.sourceType || "text",
      });
      setNotice("Structured fields updated from raw text.");
    } catch (err) {
      setError(err.message);
    } finally {
      setExtracting(false);
      setProgressMessage("");
    }
  }

  function updateLineItem(index, key, value) {
    setDraft((prev) => ({
      ...prev,
      lineItems: prev.lineItems.map((item, i) =>
        i === index ? { ...item, [key]: value } : item
      ),
    }));
  }

  function addLineItem() {
    setDraft((prev) => ({
      ...prev,
      lineItems: [
        ...prev.lineItems,
        { description: "", quantity: 1, unitPrice: "", total: "" },
      ],
    }));
  }

  function removeLineItem(index) {
    setDraft((prev) => ({
      ...prev,
      lineItems: prev.lineItems.filter((_, i) => i !== index),
    }));
  }

  function buildPayloadForSave() {
    const resolvedCounterparty =
      draft.counterparty.trim() ||
      (draft.recordType === "receipt"
        ? draft.vendor.trim() || draft.customer.trim()
        : draft.customer.trim() || draft.vendor.trim()) ||
      draft.sourceName.trim();

    return {
      recordType: draft.recordType,
      documentNumber: draft.documentNumber,
      vendor: draft.vendor,
      customer: draft.customer,
      counterparty: resolvedCounterparty,
      issueDate: draft.issueDate,
      recordDate: draft.recordDate,
      currency: draft.currency || "USD",
      subtotal: draft.subtotal === "" ? null : Number(draft.subtotal),
      tax: draft.tax === "" ? null : Number(draft.tax),
      discount: draft.discount === "" ? null : Number(draft.discount),
      amount: draft.amount === "" ? 0 : Number(draft.amount),
      status: draft.recordType === "receipt" ? "paid" : draft.status,
      paymentMethod: draft.paymentMethod,
      lineItems: draft.lineItems.map((item) => ({
        description: item.description,
        quantity: item.quantity === "" ? null : Number(item.quantity),
        unitPrice: item.unitPrice === "" ? null : Number(item.unitPrice),
        total: item.total === "" ? null : Number(item.total),
      })),
      notes: draft.notes,
      sourceName: draft.sourceName || "Pasted text",
      sourceType: draft.sourceType || "text",
      rawText: draft.rawText,
    };
  }

  async function handleSave(saveAsNew = false) {
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const payload = buildPayloadForSave();
      if (draft.id && !saveAsNew) {
        const updated = await updateInvoice(draft.id, payload);
        setDraft(recordToDraft(updated));
        onSaved(updated, true);
        setNotice(`Updated record #${updated.id}.`);
      } else {
        const created = await createInvoice(payload);
        setDraft(recordToDraft(created));
        onSaved(created, false);
        setNotice(`Saved extraction #${created.id} to SQLite.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
    setPreviewMeta(null);
    setDraft(createEmptyDraft());
    setError("");
    setNotice("");
    onResetActive();
  }

  async function copyToClipboard(label, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(label);
      setTimeout(() => setCopiedTarget(""), 1600);
    } catch {
      setError("Clipboard access denied in this browser context.");
    }
  }

  function getExportBasename() {
    const base = (draft.documentNumber || draft.vendor || draft.counterparty || "extraction")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-|-$/g, "");
    return base || "extraction";
  }

  const isReceipt = draft.recordType === "receipt";
  const summaryParty = draft.vendor || draft.customer || draft.counterparty || "Untitled document";

  return (
    <section className="workbench" id="extractor-workspace" aria-label="Document extractor workbench">
      <div className="workbench-top">
        <label
          className={`dropzone-bar${dragging ? " is-dragging" : ""}${extracting ? " is-processing" : ""}`}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => event.preventDefault()}
          onDragLeave={(event) => {
            event.preventDefault();
            setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            handleFile(event.dataTransfer.files[0]);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            onChange={(event) => {
              handleFile(event.target.files[0]);
              event.target.value = "";
            }}
            disabled={extracting}
            aria-label="Upload receipt or invoice file"
          />
          <div className="dropzone-left">
            <span className="dropzone-icon">
              <Icon name="upload" size={18} />
            </span>
            <div>
              <strong>
                {extracting
                  ? "Running OCR & field extraction…"
                  : previewMeta || draft.sourceName
                    ? `Source: ${previewMeta?.name || draft.sourceName}`
                    : "Drop a receipt or invoice to extract text & data"}
              </strong>
              <span>
                {extracting
                  ? progressMessage
                  : previewMeta
                    ? `${previewMeta.type} · ${Math.max(1, Math.round(previewMeta.size / 1024))} KB · drop another file to replace`
                    : "PNG, JPG, WEBP, or PDF up to 10 MB — or paste raw text directly below"}
              </span>
            </div>
          </div>
          <div className="dropzone-right">
            <span className="dropzone-cta">Browse file</span>
          </div>
        </label>

        {extracting && (
          <div className="scan-progress" role="status" aria-live="polite">
            <span className="scan-progress-bar" />
          </div>
        )}
      </div>

      <div className="split-grid">
        <section className="pane pane-source" aria-label="Source document and raw OCR text">
          <div className="pane-header">
            <div className="pane-title-group">
              <span className="pane-kicker">01 / SOURCE & OCR</span>
              <div className="pane-meta-row">
                <h2>Raw Extracted Text</h2>
                <span className="mono-badge">
                  {textStats.chars.toLocaleString()} chars · {textStats.lines} ln
                </span>
              </div>
            </div>

            <div className="pane-controls">
              {previewUrl && (
                <div className="tab-strip" role="tablist" aria-label="Source view">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={leftTab === "split"}
                    className={leftTab === "split" ? "is-active" : ""}
                    onClick={() => setLeftTab("split")}
                  >
                    Split
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={leftTab === "text"}
                    className={leftTab === "text" ? "is-active" : ""}
                    onClick={() => setLeftTab("text")}
                  >
                    Text
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={leftTab === "image"}
                    className={leftTab === "image" ? "is-active" : ""}
                    onClick={() => setLeftTab("image")}
                  >
                    Image
                  </button>
                </div>
              )}
              <button
                type="button"
                className="btn-ghost"
                disabled={!draft.rawText}
                onClick={() => copyToClipboard("raw", draft.rawText)}
              >
                <Icon name={copiedTarget === "raw" ? "check" : "copy"} size={13} />
                {copiedTarget === "raw" ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                className="btn-ghost"
                disabled={!draft.rawText}
                onClick={() => downloadTextFile(`${getExportBasename()}.txt`, draft.rawText)}
              >
                <Icon name="download" size={13} /> .txt
              </button>
            </div>
          </div>

          <div className="source-body">
            {previewUrl && (leftTab === "split" || leftTab === "image") && (
              <div className={`image-stage${leftTab === "image" ? " is-full" : ""}`}>
                <img src={previewUrl} alt={previewMeta?.name || "Uploaded document"} />
              </div>
            )}

            {(!previewUrl || leftTab !== "image") && (
              <textarea
                className="ocr-editor"
                placeholder={
                  "Raw text extracted via OCR / PDF parser appears here.\n\n" +
                  "You can also paste receipt or invoice text here and click “Parse text”."
                }
                value={draft.rawText}
                onChange={(event) => updateField("rawText", event.target.value)}
                disabled={extracting}
                aria-label="Raw extracted text"
              />
            )}
          </div>

          <div className="pane-footer">
            <button
              type="button"
              className="btn-text"
              disabled={!draft.rawText || extracting}
              onClick={() => updateField("rawText", "")}
            >
              Clear text
            </button>
            <button
              type="button"
              className="btn-accent-outline"
              disabled={!draft.rawText.trim() || extracting}
              onClick={handleExtractText}
            >
              <Icon name="scan" size={14} />
              Parse text
            </button>
          </div>
        </section>

        <section className="pane pane-structured" aria-label="Structured extracted data">
          <div className="pane-header">
            <div className="pane-title-group">
              <span className="pane-kicker">02 / PARSED SCHEMA</span>
              <div className="pane-meta-row">
                <h2>Structured Data</h2>
                {draft.id && <span className="mono-badge">ID #{draft.id}</span>}
              </div>
            </div>

            <div className="pane-controls">
              <div className="tab-strip" role="tablist" aria-label="Structured view mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "fields"}
                  className={viewMode === "fields" ? "is-active" : ""}
                  onClick={() => setViewMode("fields")}
                >
                  Fields
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "json"}
                  className={viewMode === "json" ? "is-active" : ""}
                  onClick={() => setViewMode("json")}
                >
                  JSON
                </button>
              </div>
            </div>
          </div>

          <div className="receipt-summary-strip">
            <div className="summary-identity">
              <span className={`doc-pill doc-pill-${draft.recordType}`}>
                {isReceipt ? "RECEIPT" : "INVOICE"}
              </span>
              <strong title={summaryParty}>{summaryParty}</strong>
              {draft.documentNumber && (
                <span className="mono-badge">#{draft.documentNumber}</span>
              )}
            </div>
            <div className="summary-amount">
              <span>{formatDueDate(draft.recordDate)}</span>
              <strong>{formatCurrency(draft.amount, draft.currency)}</strong>
            </div>
          </div>

          {viewMode === "json" ? (
            <div className="json-panel">
              <pre>{jsonPreview}</pre>
            </div>
          ) : (
            <div className="schema-form">
              <div className="type-status-bar">
                <div className="tab-strip" role="radiogroup" aria-label="Document type">
                  <label className={isReceipt ? "is-active" : ""}>
                    <input
                      type="radio"
                      name="recordType"
                      value="receipt"
                      checked={isReceipt}
                      onChange={() => updateField("recordType", "receipt")}
                    />
                    <span>Receipt</span>
                  </label>
                  <label className={!isReceipt ? "is-active" : ""}>
                    <input
                      type="radio"
                      name="recordType"
                      value="invoice"
                      checked={!isReceipt}
                      onChange={() => updateField("recordType", "invoice")}
                    />
                    <span>Invoice</span>
                  </label>
                </div>

                {isReceipt ? (
                  <span className="status-tag status-paid">
                    <i /> Paid
                  </span>
                ) : (
                  <select
                    className="status-select"
                    aria-label="Invoice status"
                    value={draft.status}
                    onChange={(event) => updateField("status", event.target.value)}
                  >
                    <option value="unpaid">Unpaid</option>
                    <option value="paid">Paid</option>
                  </select>
                )}
              </div>

              <div className="field-grid">
                <label className="field">
                  <span>Vendor / Merchant</span>
                  <input
                    type="text"
                    placeholder="e.g. National Institute of Business Management"
                    value={draft.vendor}
                    onChange={(event) => updateField("vendor", event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Customer / Bill To</span>
                  <input
                    type="text"
                    placeholder="e.g. Acme Corp"
                    value={draft.customer}
                    onChange={(event) => updateField("customer", event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Receipt / Invoice #</span>
                  <input
                    type="text"
                    placeholder="e.g. INV-2026-04"
                    value={draft.documentNumber}
                    onChange={(event) => updateField("documentNumber", event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Payment Method</span>
                  <input
                    type="text"
                    placeholder="e.g. Credit Card, Bank Transfer"
                    value={draft.paymentMethod}
                    onChange={(event) => updateField("paymentMethod", event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Issue Date</span>
                  <input
                    type="date"
                    value={draft.issueDate}
                    onChange={(event) => updateField("issueDate", event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>{isReceipt ? "Transaction Date" : "Due Date"}</span>
                  <input
                    type="date"
                    value={draft.recordDate}
                    onChange={(event) => updateField("recordDate", event.target.value)}
                  />
                </label>
              </div>

              <div className="totals-grid">
                <label className="field">
                  <span>Currency</span>
                  <input
                    type="text"
                    maxLength={3}
                    placeholder="USD"
                    value={draft.currency}
                    onChange={(event) =>
                      updateField("currency", event.target.value.toUpperCase())
                    }
                  />
                </label>
                <label className="field">
                  <span>Subtotal</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={draft.subtotal}
                    onChange={(event) => updateField("subtotal", event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Tax</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={draft.tax}
                    onChange={(event) => updateField("tax", event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Discount</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={draft.discount}
                    onChange={(event) => updateField("discount", event.target.value)}
                  />
                </label>
                <label className="field field-total">
                  <span>Total</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={draft.amount}
                    onChange={(event) => updateField("amount", event.target.value)}
                  />
                </label>
              </div>

              <div className="items-box">
                <div className="items-box-header">
                  <span>Line Items ({draft.lineItems.length})</span>
                  <button type="button" className="btn-ghost" onClick={addLineItem}>
                    <Icon name="plus" size={12} /> Add item
                  </button>
                </div>

                {draft.lineItems.length === 0 ? (
                  <p className="items-empty">
                    No line items parsed yet. Upload a document or add rows manually.
                  </p>
                ) : (
                  <div className="items-table-scroll">
                    <table className="items-table">
                      <thead>
                        <tr>
                          <th>Description</th>
                          <th>Qty</th>
                          <th>Unit</th>
                          <th>Total</th>
                          <th aria-label="Remove" />
                        </tr>
                      </thead>
                      <tbody>
                        {draft.lineItems.map((item, idx) => (
                          <tr key={idx}>
                            <td>
                              <input
                                type="text"
                                aria-label={`Item ${idx + 1} description`}
                                placeholder="Item description"
                                value={item.description}
                                onChange={(e) =>
                                  updateLineItem(idx, "description", e.target.value)
                                }
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                step="any"
                                aria-label={`Item ${idx + 1} quantity`}
                                placeholder="1"
                                value={item.quantity}
                                onChange={(e) =>
                                  updateLineItem(idx, "quantity", e.target.value)
                                }
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                step="0.01"
                                aria-label={`Item ${idx + 1} unit price`}
                                placeholder="0.00"
                                value={item.unitPrice}
                                onChange={(e) =>
                                  updateLineItem(idx, "unitPrice", e.target.value)
                                }
                              />
                            </td>
                            <td>
                              <input
                                type="number"
                                step="0.01"
                                aria-label={`Item ${idx + 1} total`}
                                placeholder="0.00"
                                value={item.total}
                                onChange={(e) =>
                                  updateLineItem(idx, "total", e.target.value)
                                }
                              />
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn-icon-danger"
                                title="Remove line item"
                                onClick={() => removeLineItem(idx)}
                              >
                                <Icon name="close" size={13} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <label className="field">
                <span>Notes / References</span>
                <input
                  type="text"
                  placeholder="NIC, tax ID, branch, cross-referenced invoice #, etc."
                  value={draft.notes}
                  onChange={(event) => updateField("notes", event.target.value)}
                />
              </label>
            </div>
          )}
        </section>
      </div>

      {error && (
        <div className="banner banner-error" role="alert">
          <Icon name="close" size={14} />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="banner banner-success" role="status">
          <Icon name="check" size={14} />
          <span>{notice}</span>
        </div>
      )}

      <div className="command-bar">
        <div className="command-group">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => copyToClipboard("json", jsonPreview)}
          >
            <Icon name={copiedTarget === "json" ? "check" : "copy"} size={14} />
            {copiedTarget === "json" ? "JSON copied" : "Copy JSON"}
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              downloadTextFile(
                `${getExportBasename()}.json`,
                jsonPreview,
                "application/json;charset=utf-8"
              )
            }
          >
            <Icon name="download" size={14} /> .json
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              downloadTextFile(
                `${getExportBasename()}.csv`,
                buildExportCsv(draft),
                "text/csv;charset=utf-8"
              )
            }
          >
            <Icon name="download" size={14} /> .csv
          </button>
        </div>

        <div className="command-group">
          {(draft.rawText || draft.id || draft.vendor || draft.counterparty) && (
            <button type="button" className="btn-text" onClick={handleReset}>
              Reset
            </button>
          )}
          {draft.id && (
            <button
              type="button"
              className="btn-secondary"
              disabled={submitting || extracting}
              onClick={() => handleSave(true)}
            >
              Save copy
            </button>
          )}
          <button
            type="button"
            className="btn-primary"
            disabled={submitting || extracting}
            onClick={() => handleSave(false)}
          >
            <Icon name="save" size={14} />
            {submitting
              ? "Saving…"
              : draft.id
                ? "Update record"
                : "Save to history"}
          </button>
        </div>
      </div>
    </section>
  );
}

export default ExtractorWorkspace;
