const express = require("express");
const cors = require("cors");
const db = require("./db");
const { extractInvoiceFields } = require("./extract");
const { readImageText } = require("./ocr");
const { readPdfText } = require("./pdf");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

function withLegacyFields(record) {
  return {
    ...record,
    client: record.counterparty,
    dueDate: record.recordDate,
  };
}

// List invoices and receipts
app.get("/invoices", (req, res) => {
  const rows = db.prepare("SELECT * FROM invoices ORDER BY id DESC").all();
  res.json(rows.map(withLegacyFields));
});

// Create an invoice or receipt
app.post("/invoices", (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const recordType = body.recordType || "invoice";
  const counterparty = body.counterparty ?? body.client;
  const recordDate = body.recordDate ?? body.dueDate;
  const { amount } = body;
  const status = recordType === "receipt" ? "paid" : body.status || "unpaid";

  if (!["invoice", "receipt"].includes(recordType)) {
    return res.status(400).json({ error: "recordType must be invoice or receipt" });
  }
  if (!counterparty || typeof counterparty !== "string") {
    return res.status(400).json({ error: "counterparty is required" });
  }
  if (typeof amount !== "number" || !(amount > 0)) {
    return res.status(400).json({ error: "amount must be a positive number" });
  }
  if (!recordDate || Number.isNaN(Date.parse(recordDate))) {
    return res.status(400).json({ error: "recordDate must be a valid date" });
  }
  if (!["paid", "unpaid"].includes(status)) {
    return res.status(400).json({ error: "status must be paid or unpaid" });
  }

  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      "INSERT INTO invoices (counterparty, amount, recordDate, recordType, status, createdAt) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(counterparty.trim(), amount, recordDate, recordType, status, createdAt);
  const invoice = db
    .prepare("SELECT * FROM invoices WHERE id = ?")
    .get(result.lastInsertRowid);
  res.status(201).json(withLegacyFields(invoice));
});

// Use AI to pull invoice fields out of pasted text
app.post("/invoices/extract", async (req, res) => {
  const { text } = req.body;
  if (!text || typeof text !== "string" || text.length > 10000) {
    return res.status(400).json({ error: "text is required (max 10000 characters)" });
  }
  if (!process.env.GROQ_API_KEY) {
    return res.status(500).json({ error: "GROQ_API_KEY is not set on the server" });
  }
  try {
    res.json(await extractInvoiceFields(text));
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "AI extraction failed" });
  }
});

// Upload an invoice (image or PDF): read its text, then extract the fields
app.post(
  "/invoices/extract-file",
  express.raw({ type: ["image/png", "image/jpeg", "application/pdf"], limit: "10mb" }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ error: "Send a PNG, JPG or PDF file as the request body" });
    }
    if (!process.env.GROQ_API_KEY) {
      return res.status(500).json({ error: "GROQ_API_KEY is not set on the server" });
    }
    try {
      const text =
        req.headers["content-type"] === "application/pdf"
          ? await readPdfText(req.body)
          : await readImageText(req.body);
      if (!text.trim()) {
        return res.status(422).json({ error: "No text found in the file" });
      }
      res.json({ ...(await extractInvoiceFields(text)), text });
    } catch (err) {
      console.error(err);
      res.status(502).json({ error: "Could not read the invoice file" });
    }
  }
);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
