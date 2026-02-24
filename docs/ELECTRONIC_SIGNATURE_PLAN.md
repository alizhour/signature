# Electronic Signature Service — Implementation Plan

A DocuSign-like electronic signature workflow using **free and open-source** libraries only: **PDF.js** for rendering and **pdf-lib** for PDF manipulation. No paid APIs or token-based services.

---

## Tech Stack (Existing + Additions)

| Layer    | Current                                    | Additions                                                                      |
| -------- | ------------------------------------------ | ------------------------------------------------------------------------------ |
| Frontend | Next.js 16, React 19, MUI, Redux, Tailwind | PDF.js, pdf-lib (browser), canvas/signature UI                                 |
| Backend  | NestJS 11, JWT, Passport                   | pdf-lib (Node), file storage, email (e.g. Nodemailer + SMTP), secure tokens    |
| Storage  | —                                          | File system or S3-compatible (MinIO) for PDFs                                  |
| Email    | —                                          | Nodemailer + free SMTP (e.g. Gmail app password, SendGrid free tier, or local) |

---

## High-Level Workflow

```
Admin: Upload PDF → Place fields (text, date, checkbox, radio, signature) → Send to signer(s)
Signer: Email with secure link → Open link → View document → Fill fields → Submit
System:  Inject data into PDF → Flatten (all fields static) → Store final PDF (no further editing)
```

---

## Phase 1: Foundation & Data Model

**Data location:** All entity data lives **directly in the project** under `backend/data/` as JSON files (no database). PDF files are stored under `backend/data/uploads/`. Use Node.js `fs` to read/write; no Prisma or external DB required.

- **`backend/data/`** (outside `src`) — JSON data files and uploads; persisted runtime data.
- **`backend/src/data/`** — TypeScript code: types, seed data (e.g. users), and the module that reads/writes the JSON files. Having both folders is intentional.

**Data files layout:**

| File                                    | Content                                               |
| --------------------------------------- | ----------------------------------------------------- |
| `backend/data/documents.json`           | `Document[]`                                          |
| `backend/data/envelopes.json`           | `Envelope[]`                                          |
| `backend/data/envelope-recipients.json` | `EnvelopeRecipient[]`                                 |
| `backend/data/field-definitions.json`   | `FieldDefinition[]`                                   |
| `backend/data/field-values.json`        | `FieldValue[]`                                        |
| `backend/data/signing-otps.json`        | `SigningOtp[]` — legacy/unused in current no-OTP flow |
| `backend/data/uploads/*.pdf`            | Uploaded and final PDF files                          |

### Step 1.1 — Document and envelope data model (file-based in `backend/data/`)

- [x] **1.1.1** Create `backend/data/` and define entities as **JSON files** (with TypeScript types in `backend/src/data/` or a shared types file):
  - **Document**: `id`, `name`, `filePath` (relative to project, e.g. `data/uploads/{id}.pdf`), `uploadedAt`, `uploadedBy` (admin user id).
  - **Envelope**: `id`, `documentId` (one PDF per envelope; no packages), `status` (draft | sent | completed), `createdAt`, `createdBy`, `signingToken`, `tokenExpiresAt` (one secure link per envelope, expires in 1 hour). File: `backend/data/envelopes.json`.
  - **EnvelopeRecipient**: `id`, `envelopeId`, `email` (where the secure link email is sent), `role`, `order`, `emailSentAt`, `signedAt`, `status`. File: `backend/data/envelope-recipients.json`.
  - **SigningOtp** (legacy): `envelopeId`, `email`, `otp`, `expiresAt`, `createdAt`. File: `backend/data/signing-otps.json`. Not used in the current no-OTP flow.
  - **Envelope** holds `signingToken` + `tokenExpiresAt` for direct link access to signing flow.
  - **FieldDefinition**: `id`, `documentId`, `pageIndex`, `type` (text | date | checkbox | radio | signature), `name`, `x`, `y`, `width`, `height`, `options` (e.g. radio choices), `required`. File: `backend/data/field-definitions.json`.
  - **FieldValue**: `envelopeId`, `recipientId`, `fieldDefinitionId`, `value`. File: `backend/data/field-values.json`.
- [x] **1.1.2** Add `backend/data/documents.json` for document records. Store **PDF files** in `backend/data/uploads/` (e.g. `uploads/{documentId}.pdf`); document record holds `filePath` like `data/uploads/{id}.pdf`.
- [x] **1.1.3** Add a small **data access layer** in backend (e.g. `backend/src/data/store.ts` or one module per entity) that: reads the JSON file, parses, mutates (add/update/delete), then writes back with `fs.writeFileSync` (or async). Ensure `backend/data/` and `backend/data/uploads/` exist at startup; create with empty arrays `[]` if files are missing.

### Step 1.2 — File upload API

- [x] **1.2.1** Backend: endpoint to upload PDF (multipart), validate PDF, save file under `backend/data/uploads/{documentId}.pdf`, append **Document** to `backend/data/documents.json`.
- **1.2.2** ~~Document packages~~ — Not used: **one PDF per envelope only**, no packages.

---

## Phase 2: Admin — Upload PDF & Place Fields

### Step 2.1 — PDF viewer (admin)

- [x] **2.1.1** Frontend: integrate **PDF.js** to render PDF pages in a canvas (or use `react-pdf` if it uses PDF.js under the hood and is acceptable).
- [x] **2.1.2** Admin page: list documents; “Create envelope” or “Edit fields” opens the PDF with a field-placement UI.
- [x] **2.1.3** Support page navigation and zoom so admin can place fields on the correct page.

### Step 2.2 — Field placement UI

- [x] **2.2.1** Toolbar: add field types — **Text**, **Date**, **Checkbox**, **Radio**, **Signature**.
- [x] **2.2.2** Click/drag on a PDF page to place a field; store for each field:
  - `pageIndex`, `type`, `name` (unique key), `x`, `y`, `width`, `height`, `required`, and for radio: `options` (array of labels).
- [x] **2.2.3** Persist field definitions via API (e.g. `POST/PUT /documents/:id/fields` saving to **FieldDefinition** table).
- [x] **2.2.4** Show placed fields as overlays on top of the PDF.js canvas so admin can move/resize/delete (optional for MVP: delete only).

### Step 2.3 — Save envelope draft

- [x] **2.3.1** Create **Envelope** in status `draft` linked to the document (one PDF per envelope).
- [x] **2.3.2** Admin can send this draft from the Envelopes page (email entered at send time).

---

## Phase 3: Sending to Signer (Email + Secure Link)

### Step 3.1 — Recipient and send

- [x] **3.1.1** Admin UI: enter signer **email** (and optional name; order fixed to 1 in single-signer mode).
- [x] **3.1.2** Backend: on “Send”, create **EnvelopeRecipient** record (single signer mode), set envelope status to `sent`, and generate envelope `signingToken` + `tokenExpiresAt` for secure link flow (1-hour expiry).
- [x] **3.1.3** Base URL for signing implemented (`SIGNING_BASE_URL` fallback to localhost) and exposed as `signingUrl` (`/sign?token=...`) in envelope API responses.

### Step 3.2 — Email delivery

- [x] **3.2.1** Backend: integrated **Nodemailer** with SMTP env config (`MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASS`, `MAIL_FROM`).
- [x] **3.2.2** Send email to recipient on envelope send with subject/body and secure signing link (`/sign?token=...`) via Nodemailer SMTP.
  - Subject and body explaining they need to sign.
  - **Secure link** (same envelope link for all recipients in this version) with explicit 1-hour expiry.
- [x] **3.2.3** Store `emailSentAt` timestamp on `EnvelopeRecipient` when send email succeeds (audit trail).

---

## Phase 4: Signer — View Document & Fill Fields

**Identity check:** Signers do **not** sign in with a password. They access signing directly using the secure token link from email. Access is controlled by token validity + expiry (`tokenExpiresAt`).

### Step 4.1 — Signing page: link token validation

- [x] **4.1.1** Route implemented: `/sign?token=...` (envelope token). Token identifies the envelope only; no sign-in yet.
- [x] **4.1.2** Backend endpoint implemented: `GET /signing/validate?token=...` validates token and checks `tokenExpiresAt` (1-hour link expiry).
- [x] **4.1.3** If valid: backend now returns signing session payload via `GET /signing/session?token=...` including envelope metadata, document URL, field definitions, and recipient context for submit.
- [x] **4.1.4** If token is invalid/expired: signing page now shows explicit invalid/expired link errors.

### Step 4.2 — Render PDF and overlay fields

- [x] **4.2.1** Frontend now uses **PDF.js** (`PdfViewer`) to render the same PDF via secure token URL (`/signing/document?token=...`).
- [x] **4.2.2** For each field definition, render interactive signer overlays at `(x, y, width, height)`:
  - **Text**: input box.
  - **Date**: date input.
  - **Checkbox**: checkbox.
  - **Radio**: radio group from `options`.
  - **Signature**: canvas for drawing signature (e.g. capture as image/data URL).
- [x] **4.2.3** Mapped overlay inputs to `fieldDefinitionId` and collect values in signer component state (ready for submit payload).

### Step 4.3 — Validation and submit

- [x] **4.3.1** Client-side validation added: required fields must be filled (checkbox must be checked; signature must be drawn) before submit readiness.
- [x] **4.3.2** On submit now calls `POST /signing/submit` with token + payload: `{ recipientId, fieldValues: [ { fieldDefinitionId, value } ] }`.
- [x] **4.3.3** Backend now validates token + required fields, persists **FieldValue** entries to `backend/data/field-values.json`, updates recipient to `signed` with `signedAt`, and calls a Phase 5 inject/flatten hook.

---

## Phase 5: Inject Data & Flatten PDF (Backend)

### Step 5.1 — Inject values into PDF

- [x] **5.1.1** Backend now uses **pdf-lib** to load the original PDF in the submit processing hook.
- [x] **5.1.2** For each **FieldValue**, backend now resolves **FieldDefinition** and draws value onto the correct PDF page/rect (text/date/checkbox/radio/signature image) using pdf-lib.
  - Get **FieldDefinition** (type, position, pageIndex, options).
  - Use pdf-lib to add the value at the correct position:
    - **Text / Date**: draw text (pdf-lib or embed font).
    - **Checkbox**: draw a check mark or use pdf-lib form API if available.
    - **Radio**: draw selected option text or indicator.
    - **Signature**: embed image (from data URL or uploaded blob) at the signature field rect.
- [x] **5.1.3** Multi-signer strategy set to **single merge pass per envelope**: injection reads all envelope field values and applies last-write-wins per `fieldDefinitionId`.

### Step 5.2 — Flatten PDF

- [x] **5.2.1** Using pdf-lib: backend now calls form flattening in the PDF processing pipeline (with safe no-AcroForm fallback).
- [x] **5.2.2** Save flattened PDF to `backend/data/uploads/finals/{envelopeId}.pdf`.
- [x] **5.2.3** Backend now updates envelope to `completed` and sets `finalPdfPath` after final PDF generation.

### Step 5.3 — Immutability

- [ ] **5.3.1** Final PDF is read-only: serve for download/view only; no editing or re-filling.
- [ ] **5.3.2** Optional: checksum or audit log entry when final PDF is generated.

---

## Phase 6: ~~Document Packages~~ (Skipped)

**One PDF per envelope only** — no packages, no multiple documents per request.

---

## Phase 7: Polish & Security

### Step 7.1 — Security

- [ ] **7.1.1** Signing links: short expiry (e.g. 7–30 days) and one-time use optional (invalidate token after submit).
- [ ] **7.1.2** Serve original and final PDFs only via authenticated or token-scoped URLs (no public list).
- [ ] **7.1.3** Rate limit signing and submit endpoints to avoid abuse.

### Step 7.2 — UX

- [ ] **7.2.1** “Thank you” page after signer submits; optional email to admin that document was signed.
- [x] **7.2.1** Added `/sign/thank-you` redirect after submit and optional non-blocking admin email notification on envelope completion.
- [x] **7.2.2** Admin envelopes now list statuses and provide **View final PDF** / **Download final PDF** actions when status is `completed`.

### Step 7.3 — Libraries summary (all FOSS)

| Purpose                           | Library                          | License    |
| --------------------------------- | -------------------------------- | ---------- |
| PDF rendering (browser)           | PDF.js (Mozilla)                 | Apache 2.0 |
| PDF manipulation (Node + browser) | pdf-lib                          | MIT        |
| Email                             | Nodemailer                       | MIT        |
| Signature capture (UI)            | Canvas API + custom or small lib | —          |

---

## Implementation Order (Checklist)

1. **Phase 1**: Data model + file upload API.
2. **Phase 2**: Admin PDF viewer + place fields (text, date, checkbox, radio, signature) + save definitions.
3. **Phase 3**: Envelope send + secure link generation + email with link.
4. **Phase 4**: Signing page (validate token, load PDF + fields, fill and submit).
5. **Phase 5**: Backend inject + flatten with pdf-lib; save final PDF; envelope completed.
6. ~~Phase 6: Document packages~~ (skipped — one PDF per envelope).
7. **Phase 7**: Security hardening and UX polish.

---

## File / Route Sketch

- **Frontend**
  - `/dashboard/documents` — list documents, upload.
  - `/dashboard/documents/[id]/fields` — place fields on PDF (admin).
  - `/dashboard/envelopes` — list envelopes; create/send from draft.
  - `/sign/[token]` — public signing page (PDF + form overlays).
  - `/sign/thank-you` — post-submit confirmation.
- **Backend (NestJS)**
  - `DocumentsModule` — upload, CRUD, field definitions.
  - `EnvelopesModule` — create, send, list, get final PDF.
  - `SigningModule` — get session by token, submit values, trigger inject+flatten.
  - `EmailModule` — send signing email via Nodemailer.

Use this document as a step-by-step plan: complete each checkbox in order, or adjust order to fit your priorities (e.g. minimal signer flow first, then admin tools).
