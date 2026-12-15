import { useEffect, useMemo, useState } from "react";
import { getInvoices } from "./api";
import InvoiceForm from "./InvoiceForm";
import InvoiceList from "./InvoiceList";
import { formatCurrency, getRecordStatus } from "./invoiceUtils";
import "./App.css";

function Icon({ name, size = 18 }) {
  const paths = {
    sparkles: (
      <>
        <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" />
        <path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1 1-2.5Z" />
      </>
    ),
    arrow: <path d="M5 12h14m-7-7 7 7-7 7" />,
    receipt: (
      <>
        <path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z" />
        <path d="M9 8h6M9 12h6M9 16h3" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="5" width="18" height="15" rx="2" />
        <path d="M3 9h18m-5 5h2" />
        <path d="M6 5V3h12v2" />
      </>
    ),
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.5 2.5L16 9" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    plus: <path d="M12 5v14m-7-7h14" />,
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
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function App() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let active = true;
    getInvoices()
      .then((data) => {
        if (active) setInvoices(data);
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
    const outstanding = invoices
      .filter((invoice) => getRecordStatus(invoice) !== "paid")
      .reduce((sum, invoice) => sum + Number(invoice.amount || 0), 0);

    return {
      total: invoices.length,
      outstanding,
      paid: invoices.filter((invoice) => getRecordStatus(invoice) === "paid").length,
      overdue: invoices.filter((invoice) => getRecordStatus(invoice) === "overdue").length,
    };
  }, [invoices]);

  function scrollToForm() {
    document.getElementById("create-invoice")?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Ledger home">
          <span className="brand-mark">
            <Icon name="receipt" size={21} />
          </span>
          <span className="brand-name">
            ledger<span>.</span>
            <small>INVOICE WORKSPACE</small>
          </span>
        </a>
        <div className="topbar-actions">
          <span className="connection-status">
            <span className="connection-dot" />
            Your workspace
          </span>
          <button className="button button-primary topbar-button" onClick={scrollToForm}>
            <Icon name="plus" size={17} />
            <span>New invoice</span>
          </button>
        </div>
      </header>

      <main className="dashboard">
        <section className="welcome">
          <div className="welcome-copy">
            <p className="eyebrow">OVERVIEW <span>/</span> YOUR BUSINESS</p>
            <h1>Good work deserves <span>getting paid.</span></h1>
            <p className="welcome-description">
              Keep your invoices and receipts together, see what’s outstanding, and make your next
              step a little easier.
            </p>
          </div>
          <div className="welcome-art" aria-hidden="true">
            <div className="art-glow" />
            <div className="art-card art-card-back" />
            <div className="art-card art-card-front">
              <span className="art-card-icon"><Icon name="receipt" size={23} /></span>
              <span className="art-line art-line-long" />
              <span className="art-line art-line-short" />
              <span className="art-total-label">TOTAL DUE</span>
              <span className="art-total">{formatCurrency(stats.outstanding)}</span>
              <span className="art-paid"><Icon name="check" size={13} /> ON TRACK</span>
            </div>
            <span className="art-sparkle art-sparkle-one">✦</span>
            <span className="art-sparkle art-sparkle-two">✦</span>
          </div>
        </section>

        <section className="stats-grid" aria-label="Invoice and receipt summary">
          <article className="stat-card stat-card-lavender">
            <span className="stat-icon"><Icon name="receipt" /></span>
            <span className="stat-label">All records</span>
            <strong className="stat-value">{loading ? "—" : stats.total}</strong>
            <span className="stat-footnote">In your workspace</span>
          </article>
          <article className="stat-card stat-card-peach">
            <span className="stat-icon"><Icon name="wallet" /></span>
            <span className="stat-label">Outstanding</span>
            <strong className="stat-value">{loading ? "—" : formatCurrency(stats.outstanding)}</strong>
            <span className="stat-footnote">Waiting to be paid</span>
          </article>
          <article className="stat-card stat-card-mint">
            <span className="stat-icon"><Icon name="check" /></span>
            <span className="stat-label">Paid</span>
            <strong className="stat-value">{loading ? "—" : stats.paid}</strong>
            <span className="stat-footnote">Nicely done</span>
          </article>
          <article className="stat-card stat-card-cream">
            <span className="stat-icon"><Icon name="clock" /></span>
            <span className="stat-label">Past due</span>
            <strong className="stat-value">{loading ? "—" : stats.overdue}</strong>
            <span className="stat-footnote">Could use a follow-up</span>
          </article>
        </section>

        <section className="workspace-grid">
          <InvoiceForm onCreated={(invoice) => setInvoices((previous) => [invoice, ...previous])} />
          <section className="panel invoices-panel" aria-labelledby="invoices-title">
            <div className="panel-heading invoices-heading">
              <div>
                <p className="section-eyebrow">YOUR RECORDS</p>
                <div className="heading-with-count">
                  <h2 id="invoices-title">Recent records</h2>
                  {!loading && !error && <span className="count-badge">{invoices.length}</span>}
                </div>
                <p className="panel-description">Invoices to follow up on and receipts safely recorded.</p>
              </div>
              {!loading && !error && invoices.length > 0 && (
                <span className="live-label"><span /> LIVE</span>
              )}
            </div>

            {loading ? (
              <div className="list-loading" role="status" aria-label="Loading records">
                <span className="skeleton skeleton-heading" />
                <span className="skeleton" />
                <span className="skeleton" />
                <span className="skeleton" />
              </div>
            ) : error ? (
              <div className="load-error" role="alert">
                <span className="error-mark">!</span>
                <div>
                  <strong>We couldn’t load your records</strong>
                  <p>{error}</p>
                  <button
                    className="text-button"
                    onClick={() => {
                      setLoading(true);
                      setError(null);
                      setReloadCount((count) => count + 1);
                    }}
                  >
                    <Icon name="retry" size={15} /> Try again
                  </button>
                </div>
              </div>
            ) : (
              <InvoiceList invoices={invoices} />
            )}
          </section>
        </section>

        <footer className="dashboard-footer">
          <span><span className="footer-mark">✳</span> A calmer way to keep business moving.</span>
          <span>Made for the details that matter.</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
