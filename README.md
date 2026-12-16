# Invoice-AI

Invoice-AI is a local receipt and invoice extraction workbench. Upload an image or PDF, review the extracted text, verify or correct the structured fields, and save the result to SQLite.

The application supports PNG, JPG, WEBP, and PDF documents. It can extract raw text with Tesseract OCR or a PDF text parser, then optionally use Groq AI to organize that text into usable invoice or receipt fields.

## Features

- Upload receipts and invoices as PNG, JPG, WEBP, or PDF files
- Extract text from PDFs and scanned or photographed documents
- Use Groq AI to structure:
  - Record type and status
  - Vendor and customer
  - Counterparty
  - Document number
  - Issue and record dates
  - Currency and payment totals
  - Subtotal, tax, and discount
  - Payment method
  - Line items
  - Notes
- Edit extracted fields before saving
- Search and filter saved records by text or document type
- Inspect, update, delete, and export saved records
- Export raw text as TXT and structured data as JSON or CSV
- Store records locally in SQLite
- Automatically migrate older database schemas on server startup
- Switch between dark and light interface themes

## How it works

1. The React interface sends the uploaded document to the Express API.
2. The server extracts text:
   - PDFs with embedded text use the PDF text parser.
   - Scanned PDFs and images use Tesseract OCR.
3. When `GROQ_API_KEY` is configured, Groq converts the extracted text into structured fields.
4. If the API key is missing or AI parsing fails, the server still returns the raw text.
5. The user can correct the fields and save the document to SQLite.

Without a Groq API key, raw OCR/PDF text extraction and manual field entry remain available.

## Tech stack

- **Frontend:** React 19, Vite
- **Backend:** Node.js, Express
- **OCR:** Tesseract.js
- **PDF processing:** unpdf
- **AI structuring:** Groq Chat Completions API
- **Storage:** Node.js built-in `node:sqlite`

## Requirements

- Node.js 22 or newer
- npm
- Internet access for the Groq API
- Internet access the first time Tesseract downloads its English language data

Node.js 22+ is required because the server uses the built-in `node:sqlite` module.

## Installation

Clone the repository and install dependencies in both applications:

```bash
git clone https://github.com/PamodaW/Invoice-AI.git
cd Invoice-AI

cd server
npm install

cd ../client
npm install
```

## Configuration

Create `server/.env` from the example:

```bash
cd server
cp .env.example .env
```

Set the Groq API key:

```dotenv
GROQ_API_KEY=your_groq_api_key
```

Optional settings:

```dotenv
GROQ_MODEL=openai/gpt-oss-120b
PORT=5000
DB_PATH=/absolute/path/to/invoices.db
```

- `GROQ_API_KEY` enables AI field extraction.
- `GROQ_MODEL` overrides the default extraction model.
- `PORT` changes the backend port. The frontend currently expects port `5000`.
- `DB_PATH` overrides the SQLite database location. By default, data is stored in `server/invoices.db`.

## Running locally

Start the backend:

```bash
cd server
npm start
```

The API will listen at `http://localhost:5000`.

In a second terminal, start the frontend:

```bash
cd client
npm run dev
```

Open the Vite URL printed in the terminal, typically `http://localhost:5173`.

## Usage

1. Upload a receipt or invoice.
2. Wait for text extraction and AI field structuring.
3. Review the raw text and extracted fields.
4. Correct any missing or inaccurate values.
5. Save the record to local history.
6. Search, inspect, edit, delete, or export records from the history panel.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Check server and schema status |
| `GET` | `/invoices` | List saved records |
| `GET` | `/invoices/:id` | Get one saved record |
| `POST` | `/invoices` | Save an invoice or receipt |
| `PUT` | `/invoices/:id` | Update a saved record |
| `DELETE` | `/invoices/:id` | Delete a saved record |
| `POST` | `/invoices/extract` | Structure a raw text string with AI |
| `POST` | `/invoices/extract-file` | Extract text and structured fields from an upload |

File uploads must be sent as the raw request body with a supported `Content-Type`. The maximum upload size is 10 MB.

## Data and exports

SQLite stores the source name and type, raw text, structured fields, notes, and JSON-encoded line items.

Starting the server automatically creates `server/invoices.db` and adds new extraction columns to older databases without removing existing records.

The workbench can export:

- **TXT:** extracted raw text
- **JSON:** structured fields, raw text, and line items
- **CSV:** structured extraction fields and line items

## Scripts

### Frontend

```bash
cd client
npm run dev
npm run build
npm run lint
npm run preview
```

### Backend

```bash
cd server
npm start
npm test
```

## Project structure

```text
client/
  src/
    App.jsx                  Application layout and shared state
    ExtractorWorkspace.jsx   Upload, OCR, editing, and export interface
    ExtractionHistory.jsx    Search, filter, inspect, and delete records
    api.js                   Backend API client
    invoiceUtils.js          Formatting and export helpers

server/
  index.js                   Express API and request handling
  ocr.js                     Image preprocessing and Tesseract OCR
  pdf.js                     PDF text extraction and PDF OCR fallback
  extract.js                 Groq AI field extraction
  db.js                      SQLite schema and migrations
```

## Limitations

- OCR accuracy depends on document quality, orientation, resolution, and text clarity.
- AI-generated fields should be reviewed; extraction is not guaranteed to be complete or accurate.
- The PDF fallback currently OCRs up to the first three pages.
- The frontend API URL is configured for `http://localhost:5000`.
- This project is intended as a local workbench and does not include authentication or multi-user access control.
