const express = require("express");
const cors = require("cors");
const db = require("./db");
const {
  extractInvoiceFields,
  emptyExtractedFields,
} = require("./extract");
const { readImageText } = require("./ocr");
const { readPdfText } = require("./pdf");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/health", (req, res) => {
  res.json({ status: "ok", schemaVersion: 2 });
});

function parseLineItems(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatRecord(record) {
  return {
    ...record,
    lineItems: parseLineItems(record.lineItems),
    client: record.counterparty,
    dueDate: record.recordDate,
  };
}

function toNullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function parseRecordPayload(rawBody) {
  const body = rawBody && typeof rawBody === "object" ? rawBody : {};
  const recordType = body.recordType || "invoice";
  const vendor = String(body.vendor ?? "").trim();
  const customer = String(body.customer ?? "").trim();
  const counterparty = String(
    body.counterparty ?? body.client ?? (recordType === "receipt" ? vendor || customer : customer || vendor) ?? ""
  ).trim();
  const recordDate = String(body.recordDate ?? body.dueDate ?? "").trim();
  const issueDate = String(body.issueDate ?? "").trim();
  const amount = Number(body.amount);
  const status = recordType === "receipt" ? "paid" : body.status || "unpaid";
  const rawCurrency = String(body.currency ?? "USD").trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(rawCurrency) ? rawCurrency : "USD";

  if (!["invoice", "receipt"].includes(recordType)) {
    return { error: "recordType must be invoice or receipt" };
  }
  if (!counterparty) {
    return { error: "counterparty or vendor name is required" };
  }
  if (!Number.isFinite(amount) || amount < 0) {
    return { error: "amount must be a valid non-negative number" };
  }
  if (recordDate && Number.isNaN(Date.parse(recordDate))) {
    return { error: "recordDate must be a valid date" };
  }
  if (issueDate && Number.isNaN(Date.parse(issueDate))) {
    return { error: "issueDate must be a valid date" };
  }
  if (!["paid", "unpaid"].includes(status)) {
    return { error: "status must be paid or unpaid" };
  }

  const lineItems = Array.isArray(body.lineItems)
    ? body.lineItems
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
          description: String(item.description ?? "").trim(),
          quantity: toNullableNumber(item.quantity),
          unitPrice: toNullableNumber(item.unitPrice),
          total: toNullableNumber(item.total),
        }))
        .filter(
          (item) =>
            item.description !== "" ||
            item.quantity !== null ||
            item.unitPrice !== null ||
            item.total !== null
        )
    : [];

  return {
    data: {
      counterparty,
      amount,
      recordDate,
      recordType,
      status,
      sourceName: String(body.sourceName ?? "").trim(),
      sourceType: String(body.sourceType ?? "text").trim() || "text",
      rawText: String(body.rawText ?? ""),
      documentNumber: String(body.documentNumber ?? "").trim(),
      vendor,
      customer,
      issueDate,
      currency,
      subtotal: toNullableNumber(body.subtotal),
      tax: toNullableNumber(body.tax),
      discount: toNullableNumber(body.discount),
      paymentMethod: String(body.paymentMethod ?? "").trim(),
      lineItems: JSON.stringify(lineItems),
      notes: String(body.notes ?? "").trim(),
    },
  };
}

// List saved extractions
app.get("/invoices", (req, res) => {
  const rows = db.prepare("SELECT * FROM invoices ORDER BY id DESC").all();
  res.json(rows.map(formatRecord));
});

// Get a single saved extraction
app.get("/invoices/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid record id" });
  }
  const record = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id);
  if (!record) {
    return res.status(404).json({ error: "Record not found" });
  }
  res.json(formatRecord(record));
});

// Save an extracted invoice or receipt
app.post("/invoices", (req, res) => {
  const parsed = parseRecordPayload(req.body);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const d = parsed.data;
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO invoices (
        counterparty, amount, recordDate, recordType, status, createdAt,
        sourceName, sourceType, rawText, documentNumber, vendor, customer,
        issueDate, currency, subtotal, tax, discount, paymentMethod, lineItems, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      d.counterparty,
      d.amount,
      d.recordDate,
      d.recordType,
      d.status,
      createdAt,
      d.sourceName,
      d.sourceType,
      d.rawText,
      d.documentNumber,
      d.vendor,
      d.customer,
      d.issueDate,
      d.currency,
      d.subtotal,
      d.tax,
      d.discount,
      d.paymentMethod,
      d.lineItems,
      d.notes
    );

  const invoice = db
    .prepare("SELECT * FROM invoices WHERE id = ?")
    .get(result.lastInsertRowid);
  res.status(201).json(formatRecord(invoice));
});

// Update an existing saved extraction
app.put("/invoices/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid record id" });
  }
  const existing = db.prepare("SELECT id FROM invoices WHERE id = ?").get(id);
  if (!existing) {
    return res.status(404).json({ error: "Record not found" });
  }

  const parsed = parseRecordPayload(req.body);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const d = parsed.data;
  db.prepare(
    `UPDATE invoices SET
      counterparty = ?, amount = ?, recordDate = ?, recordType = ?, status = ?,
      sourceName = ?, sourceType = ?, rawText = ?, documentNumber = ?, vendor = ?,
      customer = ?, issueDate = ?, currency = ?, subtotal = ?, tax = ?, discount = ?,
      paymentMethod = ?, lineItems = ?, notes = ?
    WHERE id = ?`
  ).run(
    d.counterparty,
    d.amount,
    d.recordDate,
    d.recordType,
    d.status,
    d.sourceName,
    d.sourceType,
    d.rawText,
    d.documentNumber,
    d.vendor,
    d.customer,
    d.issueDate,
    d.currency,
    d.subtotal,
    d.tax,
    d.discount,
    d.paymentMethod,
    d.lineItems,
    d.notes,
    id
  );

  const updated = db.prepare("SELECT * FROM invoices WHERE id = ?").get(id);
  res.json(formatRecord(updated));
});

// Delete a saved extraction
app.delete("/invoices/:id", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: "Invalid record id" });
  }
  const result = db.prepare("DELETE FROM invoices WHERE id = ?").run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: "Record not found" });
  }
  res.json({ deleted: true, id });
});

// Use AI to pull structured invoice/receipt fields out of text
app.post("/invoices/extract", async (req, res) => {
  const { text } = req.body || {};
  if (!text || typeof text !== "string" || text.length > 20000) {
    return res.status(400).json({ error: "text is required (max 20000 characters)" });
  }
  if (!process.env.GROQ_API_KEY) {
    return res.status(500).json({ error: "GROQ_API_KEY is not set on the server" });
  }
  try {
    const fields = await extractInvoiceFields(text);
    res.json({ ...fields, text });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "AI extraction failed" });
  }
});

// Upload a receipt or invoice (image or PDF): extract raw text via OCR/PDF, then parse fields
app.post(
  "/invoices/extract-file",
  express.raw({
    type: ["image/png", "image/jpeg", "image/webp", "application/pdf"],
    limit: "10mb",
  }),
  async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res
        .status(400)
        .json({ error: "Send a PNG, JPG, WEBP, or PDF file as the request body" });
    }
    try {
      const text =
        req.headers["content-type"] === "application/pdf"
          ? await readPdfText(req.body)
          : await readImageText(req.body);
      if (!text.trim()) {
        return res.status(422).json({ error: "No text found in the file" });
      }

      if (!process.env.GROQ_API_KEY) {
        return res.json({
          ...emptyExtractedFields(),
          text,
          aiWarning:
            "Raw text was extracted, but GROQ_API_KEY is not set on the server for AI field structuring.",
        });
      }

      try {
        const fields = await extractInvoiceFields(text);
        return res.json({ ...fields, text });
      } catch (aiErr) {
        console.error(aiErr);
        return res.json({
          ...emptyExtractedFields(),
          text,
          aiWarning:
            "Raw text was extracted, but AI field structuring failed. You can edit fields manually or re-parse.",
        });
      }
    } catch (err) {
      console.error(err);
      res.status(502).json({ error: "Could not read the uploaded file" });
    }
  }
);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
