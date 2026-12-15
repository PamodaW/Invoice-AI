const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

test("migrates existing invoice rows without losing their data and adds extraction columns", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "invoice-ai-migration-"));
  const dbPath = path.join(directory, "legacy.sqlite");
  const originalDbPath = process.env.DB_PATH;
  let migratedDb;

  const legacyDb = new DatabaseSync(dbPath);
  legacyDb.exec(`
    CREATE TABLE invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client TEXT NOT NULL,
      amount REAL NOT NULL,
      dueDate TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'unpaid',
      createdAt TEXT NOT NULL
    )
  `);
  legacyDb
    .prepare("INSERT INTO invoices (client, amount, dueDate, createdAt) VALUES (?, ?, ?, ?)")
    .run("Existing customer", 125, "2026-09-30", "2026-08-01T00:00:00.000Z");
  legacyDb.close();

  t.after(() => {
    if (migratedDb) migratedDb.close();
    delete require.cache[require.resolve("./db")];
    if (originalDbPath === undefined) delete process.env.DB_PATH;
    else process.env.DB_PATH = originalDbPath;
    fs.rmSync(dbPath, { force: true });
    fs.rmdirSync(directory);
  });

  process.env.DB_PATH = dbPath;
  migratedDb = require("./db");

  const columns = migratedDb.prepare("PRAGMA table_info(invoices)").all().map(({ name }) => name);
  assert.ok(columns.includes("counterparty"));
  assert.ok(columns.includes("recordDate"));
  assert.ok(columns.includes("recordType"));
  assert.ok(columns.includes("rawText"));
  assert.ok(columns.includes("lineItems"));
  assert.ok(columns.includes("currency"));
  assert.ok(columns.includes("documentNumber"));
  assert.ok(!columns.includes("client"));
  assert.ok(!columns.includes("dueDate"));
  assert.deepEqual(
    {
      ...migratedDb
        .prepare("SELECT counterparty, amount, recordDate, recordType, status, rawText, lineItems, currency FROM invoices")
        .get(),
    },
    {
      counterparty: "Existing customer",
      amount: 125,
      recordDate: "2026-09-30",
      recordType: "invoice",
      status: "unpaid",
      rawText: "",
      lineItems: "[]",
      currency: "USD",
    }
  );
});
