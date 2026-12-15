import { useState } from "react";
import { createInvoice, extractInvoice, extractInvoiceFile } from "./api";

function Icon({ name, size = 20 }) {
  const paths = {
    upload: (
      <>
        <path d="M12 16V4m-5 5 5-5 5 5" />
        <path d="M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" />
      </>
    ),
    sparkles: (
      <>
        <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" />
        <path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1 1-2.5Z" />
      </>
    ),
    arrow: <path d="M5 12h14m-7-7 7 7-7 7" />,
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m18 6-12 12M6 6l12 12" />,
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

function InvoiceForm({ onCreated }) {
  const [recordType, setRecordType] = useState("invoice");
  const [counterparty, setCounterparty] = useState("");
  const [amount, setAmount] = useState("");
  const [recordDate, setRecordDate] = useState("");
  const [status, setStatus] = useState("unpaid");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [sourceExpanded, setSourceExpanded] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [progressMessage, setProgressMessage] = useState("");
  const [dragging, setDragging] = useState(false);

  function fillFields(fields) {
    const extractedType = fields.recordType === "receipt" ? "receipt" : "invoice";
    setRecordType(extractedType);
    setCounterparty(fields.counterparty ?? "");
    setAmount(fields.amount != null ? String(fields.amount) : "");
    setRecordDate(fields.recordDate ?? "");
    setStatus(extractedType === "receipt" || fields.status === "paid" ? "paid" : "unpaid");
  }

  function changeRecordType(nextType) {
    setRecordType(nextType);
    setStatus(nextType === "receipt" ? "paid" : "unpaid");
    setError("");
    setNotice("");
  }

  async function handleFile(file) {
    if (!file) return;
    setError("");
    setNotice("");

    if (!["image/png", "image/jpeg", "application/pdf"].includes(file.type)) {
      setError("Choose a PDF, PNG, or JPG document.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("This file is over 10 MB. Choose a smaller document.");
      return;
    }

    setExtracting(true);
    setProgressMessage(`Reading ${file.name} and identifying the document…`);
    try {
      const fields = await extractInvoiceFile(file);
      setPasted(fields.text ?? "");
      setSourceExpanded(false);
      fillFields(fields);
      setNotice("We found these details. Give them a quick review before saving.");
    } catch (err) {
      setError(err.message);
    } finally {
      setExtracting(false);
      setProgressMessage("");
    }
  }

  async function handleExtract() {
    setError("");
    setNotice("");
    setExtracting(true);
    setProgressMessage("Identifying the document and finding its details…");
    try {
      const fields = await extractInvoice(pasted);
      setSourceExpanded(false);
      fillFields(fields);
      setNotice("We found these details. Give them a quick review before saving.");
    } catch (err) {
      setError(err.message);
    } finally {
      setExtracting(false);
      setProgressMessage("");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    const savedType = recordType;

    try {
      const record = await createInvoice({
        recordType,
        counterparty,
        amount: Number(amount),
        recordDate,
        status: recordType === "receipt" ? "paid" : status,
      });
      onCreated(record);
      setRecordType("invoice");
      setCounterparty("");
      setAmount("");
      setRecordDate("");
      setStatus("unpaid");
      setPasted("");
      setSourceExpanded(true);
      setNotice(`${savedType === "receipt" ? "Receipt" : "Invoice"} added to your records.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    setDragging(false);
    handleFile(event.dataTransfer.files[0]);
  }

  const isReceipt = recordType === "receipt";

  return (
    <form className="panel composer-panel" id="create-invoice" onSubmit={handleSubmit}>
      <div className="panel-heading composer-heading">
        <div>
          <p className="section-eyebrow">NEW RECORD</p>
          <h2>{isReceipt ? "Add a receipt" : "Create an invoice"}</h2>
          <p className="panel-description">
            Add the details yourself, or let AI give you a hand.
          </p>
        </div>
        <span className="ai-chip"><Icon name="sparkles" size={15} /> AI assist</span>
      </div>

      <div className="record-type-toggle" role="radiogroup" aria-label="Record type">
        <label className={isReceipt ? "" : "is-selected"}>
          <input
            type="radio"
            name="recordType"
            value="invoice"
            checked={!isReceipt}
            onChange={() => changeRecordType("invoice")}
          />
          <span>Invoice</span>
        </label>
        <label className={isReceipt ? "is-selected" : ""}>
          <input
            type="radio"
            name="recordType"
            value="receipt"
            checked={isReceipt}
            onChange={() => changeRecordType("receipt")}
          />
          <span>Receipt</span>
        </label>
      </div>

      <label
        className={`upload-zone${dragging ? " is-dragging" : ""}${extracting ? " is-processing" : ""}`}
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          event.preventDefault();
          setDragging(false);
        }}
        onDrop={handleDrop}
      >
        <input
          type="file"
          accept="image/png,image/jpeg,application/pdf"
          onChange={(event) => {
            handleFile(event.target.files[0]);
            event.target.value = "";
          }}
          disabled={extracting}
          aria-label="Upload an invoice or receipt"
        />
        <span className="upload-icon"><Icon name="upload" size={22} /></span>
        <span className="upload-copy">
          <strong>{extracting ? "Working on your document" : "Drop an invoice or receipt here"}</strong>
          <span>{extracting ? "This usually only takes a moment" : <>or <span className="browse-link">browse files</span></>}</span>
        </span>
        <span className="upload-formats">PDF, PNG or JPG <i /> Up to 10 MB</span>
      </label>

      {extracting && (
        <div className="processing-card" role="status" aria-live="polite">
          <span className="processing-spinner" />
          <div className="processing-copy">
            <strong>Reading your document</strong>
            <span>{progressMessage}</span>
          </div>
          <span className="processing-sparkle"><Icon name="sparkles" size={17} /></span>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Document analysis in progress"
            aria-valuetext="In progress"
          >
            <span />
          </div>
        </div>
      )}

      <div className="or-divider"><span>OR PASTE THE TEXT</span></div>
      {pasted && !sourceExpanded ? (
        <button
          className="source-text-toggle"
          type="button"
          onClick={() => setSourceExpanded(true)}
          aria-expanded="false"
        >
          <span>
            <strong>Source text captured</strong>
            <small>{pasted.length.toLocaleString()} characters · click to review</small>
          </span>
          <span className="source-toggle-icon">+</span>
        </button>
      ) : (
        <textarea
          className="invoice-textarea"
          placeholder={"Paste invoice or receipt text here…\n\nExample: Acme Studio — $240.00 — due 2026-07-30"}
          rows={4}
          maxLength={10000}
          value={pasted}
          onChange={(event) => setPasted(event.target.value)}
          disabled={extracting}
          aria-label="Paste invoice or receipt text"
        />
      )}
      <div className="textarea-footer">
        <span>AI will tell a bill from a payment receipt.</span>
        <div className="source-actions">
          {pasted && !sourceExpanded && (
            <button
              className="text-button"
              type="button"
              onClick={() => {
                setPasted("");
                setSourceExpanded(true);
                setNotice("");
              }}
            >
              Clear
            </button>
          )}
          {pasted && sourceExpanded && (
            <button
              className="text-button"
              type="button"
              onClick={() => setSourceExpanded(false)}
              disabled={extracting}
            >
              Hide text
            </button>
          )}
          <button
            className="text-button extract-button"
            type="button"
            onClick={handleExtract}
            disabled={extracting || !pasted.trim()}
          >
            <Icon name="sparkles" size={15} />
            Extract details
          </button>
        </div>
      </div>

      <div className="form-section-divider" />
      <div className="manual-entry-heading">
        <div>
          <h3>{isReceipt ? "Receipt details" : "Invoice details"}</h3>
          <p>Review the fields before adding them to your records.</p>
        </div>
        <span className="required-note"><i /> Required</span>
      </div>

      <div className="fields-grid">
        <label className="field-group field-client">
          <span>{isReceipt ? "Merchant / vendor" : "Client name"} <i>*</i></span>
          <input
            type="text"
            placeholder={isReceipt ? "e.g. Anthropic, PBC" : "e.g. Acme Studio"}
            value={counterparty}
            onChange={(event) => setCounterparty(event.target.value)}
            required
            maxLength={150}
          />
        </label>
        <label className="field-group">
          <span>Amount <i>*</i></span>
          <span className="amount-input-wrap">
            <span className="currency-prefix">$</span>
            <input
              type="number"
              placeholder="0.00"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </span>
        </label>
        <label className="field-group">
          <span>{isReceipt ? "Paid on" : "Due date"} <i>*</i></span>
          <input
            type="date"
            value={recordDate}
            onChange={(event) => setRecordDate(event.target.value)}
            required
          />
        </label>
        {isReceipt ? (
          <div className="field-group">
            <span>Status</span>
            <span className="record-paid-status"><i /> Paid</span>
          </div>
        ) : (
          <label className="field-group">
            <span>Status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="unpaid">Unpaid</option>
              <option value="paid">Paid</option>
            </select>
          </label>
        )}
      </div>

      {error && (
        <div className="form-message form-message-error" role="alert">
          <span className="message-icon"><Icon name="close" size={14} /></span>
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="form-message form-message-success" role="status">
          <span className="message-icon"><Icon name="check" size={14} /></span>
          <span>{notice}</span>
        </div>
      )}

      <div className="form-actions">
        <span className="form-helper"><Icon name="check" size={15} /> AI details are always editable</span>
        <button className="button button-primary submit-button" type="submit" disabled={submitting || extracting}>
          {submitting ? (
            <><span className="button-spinner" /> Saving…</>
          ) : (
            <>Add {isReceipt ? "receipt" : "invoice"} <Icon name="arrow" size={17} /></>
          )}
        </button>
      </div>
    </form>
  );
}

export default InvoiceForm;
