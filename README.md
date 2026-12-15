# Invoice-AI

Extract raw OCR/PDF text and structured data (vendor, customer, document number, dates, currency, subtotal, tax, discount, total, payment method, and line items) from uploaded receipts and invoices (PNG, JPG, WEBP, PDF).

Saved extractions—including full raw text and line items—are stored in SQLite (`server/invoices.db`) so you can search, reopen, edit, and export them as `.txt`, `.json`, or `.csv`. Existing database rows are migrated in place on server startup.
