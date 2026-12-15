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
    createdAt TEXT NOT NULL
  )
`);

function getColumns() {
  return new Set(db.prepare("PRAGMA table_info(invoices)").all().map((column) => column.name));
}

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
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
}

module.exports = db;
