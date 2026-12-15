import {
  formatCurrency,
  formatDueDate,
  getCounterparty,
  getRecordDate,
  getRecordStatus,
  getRecordType,
} from "./invoiceUtils";

function getInitials(name) {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

function InvoiceList({ invoices }) {
  if (invoices.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-state-icon">
          <svg
            aria-hidden="true"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z" />
            <path d="M9 8h6M9 12h6M9 16h3" />
          </svg>
        </span>
        <h3>Your records will feel right at home</h3>
        <p>Add an invoice or upload a receipt to see it here, neatly organized.</p>
      </div>
    );
  }

  return (
    <div className="invoice-table-scroll">
      <table className="invoice-table">
        <thead>
          <tr>
            <th scope="col">CLIENT / MERCHANT</th>
            <th scope="col">AMOUNT</th>
            <th scope="col">DATE</th>
            <th scope="col">STATUS</th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => {
            const status = getRecordStatus(invoice);
            const recordType = getRecordType(invoice);
            const counterparty = getCounterparty(invoice);
            return (
              <tr key={invoice.id}>
                <td>
                  <div className="client-cell">
                    <span className={`client-avatar${recordType === "receipt" ? " receipt-avatar" : ""}`}>
                      {getInitials(counterparty)}
                    </span>
                    <span className="client-name-wrap">
                      <strong>{counterparty}</strong>
                      <span>{recordType === "receipt" ? "RCT" : "INV"}-{String(invoice.id).padStart(4, "0")}</span>
                    </span>
                  </div>
                </td>
                <td className="amount-cell">{formatCurrency(invoice.amount)}</td>
                <td className="date-cell">
                  <span>{formatDueDate(getRecordDate(invoice))}</span>
                  <small>{recordType === "receipt" ? "Paid on" : "Due"}</small>
                </td>
                <td>
                  <span className={`status-pill status-${status}`}>
                    <span />
                    {status === "paid" ? "Paid" : status === "overdue" ? "Past due" : "Unpaid"}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default InvoiceList;
