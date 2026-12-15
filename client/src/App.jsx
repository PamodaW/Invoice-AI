import { useEffect, useMemo, useRef, useState } from "react";
import { deleteInvoice, getHealth, getInvoices } from "./api";
import ExtractionHistory from "./ExtractionHistory";
import ExtractorWorkspace from "./ExtractorWorkspace";
import { getRecordType } from "./invoiceUtils";
import "./App.css";

function Icon({ name, size = 16 }) {
  const paths = {
    stamp: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h4" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
      </>
    ),
    moon: <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />,
    upload: (
      <>
        <path d="M12 15V4m-4.5 4.5L12 4l4.5 4.5" />
        <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
      </>
    ),
    retry: (
      <>
        <path d="M20 7v5h-5" />
        <path d="M19 12a7 7 0 1 0 1 4" />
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

function getInitialTheme() {
  try {
    return localStorage.getItem("invoice-ai-theme") || "dark";
  } catch {
    return "dark";
  }
}

function App() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [serverOutdated, setServerOutdated] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [activeRecord, setActiveRecord] = useState(null);
  const [editorKey, setEditorKey] = useState(0);
  const [deletingId, setDeletingId] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("invoice-ai-theme", theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    let active = true;
    Promise.all([getInvoices(), getHealth().catch(() => null)])
      .then(([data, health]) => {
        if (!active) return;
        setRecords(data);
        setServerOutdated(Boolean(health && Number(health.schemaVersion || 1) < 2));
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadCount]);

  const stats = useMemo(() => {
    const receipts = records.filter((r) => getRecordType(r) === "receipt").length;
    const invoices = records.filter((r) => getRecordType(r) === "invoice").length;
    const lineItems = records.reduce(
      (sum, r) => sum + (Array.isArray(r.lineItems) ? r.lineItems.length : 0),
      0
    );
    return { total: records.length, receipts, invoices, lineItems };
  }, [records]);

  function scrollToWorkspace() {
    document
      .getElementById("extractor-workspace")
      ?.scrollIntoView({ behavior: "smooth" });
  }

  function handleSaved(savedRecord, isUpdate) {
    setRecords((prev) =>
      isUpdate
        ? prev.map((item) => (item.id === savedRecord.id ? savedRecord : item))
        : [savedRecord, ...prev]
    );
    setActiveRecord(savedRecord);
  }

  async function handleDelete(id) {
    setDeletingId(id);
    try {
      await deleteInvoice(id);
      setRecords((prev) => prev.filter((item) => item.id !== id));
      if (activeRecord?.id === id) {
        setActiveRecord(null);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <a className="brand" href="#" aria-label="Invoice-AI workbench">
            <span className="brand-mark">
              <Icon name="stamp" size={17} />
            </span>
            <span className="brand-wordmark">
              INVOICE·AI
              <small>OCR WORKBENCH</small>
            </span>
          </a>

          <div className="header-telemetry" aria-label="Extraction statistics">
            <span>
              <b>{loading ? "—" : stats.total}</b> Saved
            </span>
            <span>
              <b>{loading ? "—" : stats.receipts}</b> Receipts
            </span>
            <span>
              <b>{loading ? "—" : stats.invoices}</b> Invoices
            </span>
            <span>
              <b>{loading ? "—" : stats.lineItems}</b> Line items
            </span>
          </div>
        </div>

        <div className="topbar-right">
          <span
            className={`server-status${serverOutdated ? " is-warn" : ""}`}
            title={
              serverOutdated
                ? "Server is running an older API version. Restart the backend server."
                : "Backend API connected"
            }
          >
            <i />
            {serverOutdated ? "Restart server" : "API ready"}
          </span>

          <button
            type="button"
            className="theme-toggle"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          >
            <Icon name={theme === "dark" ? "sun" : "moon"} size={15} />
          </button>

          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              scrollToWorkspace();
              fileInputRef.current?.click();
            }}
          >
            <Icon name="upload" size={14} />
            <span>Upload document</span>
          </button>
        </div>
      </header>

      <main className="studio-main">
        {serverOutdated && (
          <div className="banner banner-warn" role="alert">
            <span>
              The backend server on port 5000 is running an older build and only returns partial
              fields. Restart the `server` process to enable full receipt/invoice field & line-item
              extraction.
            </span>
          </div>
        )}

        <ExtractorWorkspace
          key={editorKey}
          activeRecord={activeRecord}
          onSaved={handleSaved}
          onResetActive={() => setActiveRecord(null)}
          fileInputRef={fileInputRef}
        />

        <section className="archive-panel" aria-labelledby="history-title">
          <div className="archive-header">
            <div>
              <span className="pane-kicker">03 / LOCAL SQLITE ARCHIVE</span>
              <h2 id="history-title">Saved Extractions</h2>
            </div>
            {!loading && !error && (
              <span className="mono-badge">{records.length} stored</span>
            )}
          </div>

          {loading ? (
            <div className="list-loading" role="status" aria-label="Loading saved extractions">
              <span className="skeleton" />
              <span className="skeleton" />
            </div>
          ) : error ? (
            <div className="banner banner-error" role="alert">
              <span>Failed to load saved extractions: {error}</span>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setReloadCount((c) => c + 1);
                }}
              >
                <Icon name="retry" size={14} /> Retry
              </button>
            </div>
          ) : (
            <ExtractionHistory
              records={records}
              activeId={activeRecord?.id ?? null}
              onSelect={(record) => {
                setActiveRecord(record);
                setEditorKey((k) => k + 1);
                scrollToWorkspace();
              }}
              onDelete={handleDelete}
              deletingId={deletingId}
            />
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
