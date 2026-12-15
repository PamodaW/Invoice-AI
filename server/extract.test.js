const assert = require("node:assert/strict");
const test = require("node:test");
const { extractInvoiceFields } = require("./extract");

test("extracts paid receipts and unpaid invoices with the correct dates and parties", async (t) => {
  const originalFetch = global.fetch;
  const originalApiKey = process.env.GROQ_API_KEY;
  const responses = [
    {
      recordType: "receipt",
      counterparty: "Anthropic, PBC",
      amount: 20,
      recordDate: "2026-08-23",
      status: "paid",
    },
    {
      recordType: "invoice",
      counterparty: "Acme Studio",
      amount: 240,
      recordDate: "2026-09-30",
      status: "unpaid",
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
    counterparty: "Anthropic, PBC",
    amount: 20,
    recordDate: "2026-08-23",
    status: "paid",
  });
  assert.deepEqual(await extractInvoiceFields("Acme invoice, $240 due September 30, 2026"), {
    recordType: "invoice",
    counterparty: "Acme Studio",
    amount: 240,
    recordDate: "2026-09-30",
    status: "unpaid",
  });
});
