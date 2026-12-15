const { DatabaseSync } = require("node:sqlite");
const path = require("path");

const dbPath = process.env.DB_PATH || path.join(__dirname, "invoices.db");
const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    counterparty TEXT NOT NULL,
    amount REAL NOT NULL,
    recordDate TEXT NOT NULL,
    recordType TEXT NOT NULL DEFAULT 'invoice',
    status TEXT NOT NULL DEFAULT 'unpaid',
    createdAt TEXT NOT NULL,
    sourceName TEXT NOT NULL DEFAULT '',
    sourceType TEXT NOT NULL DEFAULT 'text',
    rawText TEXT NOT NULL DEFAULT '',
    documentNumber TEXT NOT NULL DEFAULT '',
    vendor TEXT NOT NULL DEFAULT '',
    customer TEXT NOT NULL DEFAULT '',
    issueDate TEXT NOT NULL DEFAULT '',
    currency TEXT NOT NULL DEFAULT 'USD',
    subtotal REAL,
    tax REAL,
    discount REAL,
    paymentMethod TEXT NOT NULL DEFAULT '',
    lineItems TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT ''
  )
`);

function getColumns() {
  return new Set(db.prepare("PRAGMA table_info(invoices)").all().map((column) => column.name));
}

const extraColumns = [
  ["sourceName", "TEXT NOT NULL DEFAULT ''"],
  ["sourceType", "TEXT NOT NULL DEFAULT 'text'"],
  ["rawText", "TEXT NOT NULL DEFAULT ''"],
  ["documentNumber", "TEXT NOT NULL DEFAULT ''"],
  ["vendor", "TEXT NOT NULL DEFAULT ''"],
  ["customer", "TEXT NOT NULL DEFAULT ''"],
  ["issueDate", "TEXT NOT NULL DEFAULT ''"],
  ["currency", "TEXT NOT NULL DEFAULT 'USD'"],
  ["subtotal", "REAL"],
  ["tax", "REAL"],
  ["discount", "REAL"],
  ["paymentMethod", "TEXT NOT NULL DEFAULT ''"],
  ["lineItems", "TEXT NOT NULL DEFAULT '[]'"],
  ["notes", "TEXT NOT NULL DEFAULT ''"],
];

db.exec("BEGIN");
try {
  let columns = getColumns();
  if (columns.has("client") && !columns.has("counterparty")) {
    db.exec("ALTER TABLE invoices RENAME COLUMN client TO counterparty");
  } else if (!columns.has("counterparty")) {
    db.exec("ALTER TABLE invoices ADD COLUMN counterparty TEXT NOT NULL DEFAULT ''");
  }

  columns = getColumns();
  if (columns.has("dueDate") && !columns.has("recordDate")) {
    db.exec("ALTER TABLE invoices RENAME COLUMN dueDate TO recordDate");
  } else if (!columns.has("recordDate")) {
    db.exec("ALTER TABLE invoices ADD COLUMN recordDate TEXT NOT NULL DEFAULT ''");
  }

  columns = getColumns();
  if (!columns.has("recordType")) {
    db.exec("ALTER TABLE invoices ADD COLUMN recordType TEXT NOT NULL DEFAULT 'invoice'");
  }

  columns = getColumns();
  for (const [name, definition] of extraColumns) {
    if (!columns.has(name)) {
      db.exec(`ALTER TABLE invoices ADD COLUMN ${name} ${definition}`);
    }
  }
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}

module.exports = db;
