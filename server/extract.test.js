const assert = require("node:assert/strict");
const test = require("node:test");
const { extractInvoiceFields } = require("./extract");

test("extracts rich structured fields for receipts and invoices", async (t) => {
  const originalFetch = global.fetch;
  const originalApiKey = process.env.GROQ_API_KEY;
  const responses = [
    {
      recordType: "receipt",
      documentNumber: "RCT-991",
      vendor: "Anthropic, PBC",
      customer: "Jane Doe",
      counterparty: "Anthropic, PBC",
      issueDate: "2026-08-23",
      recordDate: "2026-08-23",
      currency: "usd",
      subtotal: 18,
      tax: 2,
      discount: null,
      amount: 20,
      status: "paid",
      paymentMethod: "Visa 4242",
      lineItems: [
        { description: "Claude Pro", quantity: 1, unitPrice: 18, total: 18 },
      ],
      notes: "Thank you",
    },
    {
      recordType: "invoice",
      documentNumber: "INV-2026-04",
      vendor: "Northwind Design",
      customer: "Acme Studio",
      counterparty: "Acme Studio",
      issueDate: "2026-09-01",
      recordDate: "2026-09-30",
      currency: "EUR",
      subtotal: 240,
      tax: 0,
      discount: null,
      amount: 240,
      status: "unpaid",
      paymentMethod: "Bank Transfer",
      lineItems: [
        { description: "UI Audit", quantity: 2, unitPrice: 120, total: 240 },
      ],
      notes: "Net 30",
    },
  ];

  process.env.GROQ_API_KEY = "test-key";
  global.fetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    assert.match(request.messages[0].content, /not the Bill To customer/);
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: JSON.stringify(responses.shift()) } }] }),
    };
  };
  t.after(() => {
    global.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalApiKey;
  });

  assert.deepEqual(await extractInvoiceFields("Anthropic receipt, $20 paid August 23, 2026"), {
    recordType: "receipt",
    documentNumber: "RCT-991",
    vendor: "Anthropic, PBC",
    customer: "Jane Doe",
    counterparty: "Anthropic, PBC",
    issueDate: "2026-08-23",
    recordDate: "2026-08-23",
    currency: "USD",
    subtotal: 18,
    tax: 2,
    discount: null,
    amount: 20,
    status: "paid",
    paymentMethod: "Visa 4242",
    lineItems: [
      { description: "Claude Pro", quantity: 1, unitPrice: 18, total: 18 },
    ],
    notes: "Thank you",
  });

  assert.deepEqual(await extractInvoiceFields("Acme invoice, EUR 240 due September 30, 2026"), {
    recordType: "invoice",
    documentNumber: "INV-2026-04",
    vendor: "Northwind Design",
    customer: "Acme Studio",
    counterparty: "Acme Studio",
    issueDate: "2026-09-01",
    recordDate: "2026-09-30",
    currency: "EUR",
    subtotal: 240,
    tax: 0,
    discount: null,
    amount: 240,
    status: "unpaid",
    paymentMethod: "Bank Transfer",
    lineItems: [
      { description: "UI Audit", quantity: 2, unitPrice: 120, total: 240 },
    ],
    notes: "Net 30",
  });
});
