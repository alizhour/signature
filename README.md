# Doki E-Signature

DocuSign-like electronic signature workflow built with:

- `frontend`: Next.js + React + MUI + PDF.js
- `backend`: NestJS + pdf-lib + Nodemailer
- storage: local JSON files and uploaded PDFs under `backend/data`

This project follows the implementation in `docs/ELECTRONIC_SIGNATURE_PLAN.md`.

## What It Does

1. Admin uploads a PDF.
2. Admin places fields (text/date/checkbox/radio/signature).
3. Admin creates/sends an envelope to a signer email.
4. Signer opens a secure link (`/sign?token=...`), fills fields, signs, and submits.
5. Backend injects values into the PDF, flattens it, stores final PDF, and marks envelope `completed`.
6. Admin can view/download final PDF; signer sees thank-you and can download final PDF.

## Project Structure

- `src/`: frontend app (Next.js App Router)
- `backend/src/`: backend code (NestJS modules/services/controllers)
- `backend/data/`: runtime data (JSON files + uploaded/final PDFs)
- `docs/ELECTRONIC_SIGNATURE_PLAN.md`: implementation plan and phases

## Prerequisites

- Node.js 20+
- Yarn 1.x (this repo uses Yarn lockfiles)

## Environment Variables

### Frontend (`.env.local` in repo root)

```bash
NEXT_PUBLIC_API_URL=http://localhost:3002
```

If not provided, frontend defaults to `http://localhost:3002`.

### Backend (`backend/.env`)

```bash
# Server
PORT=3002

# JWT (defaults exist in code; set real values for non-dev)
JWT_SECRET=access-secret-change-me
JWT_REFRESH_SECRET=refresh-secret-change-me

# Link building for signing emails
SIGNING_BASE_URL=http://localhost:3000
# or APP_BASE_URL / FRONTEND_URL as fallback

# SMTP (required to send real emails)
MAIL_HOST=smtp.example.com
MAIL_PORT=587
MAIL_SECURE=false
MAIL_USER=you@example.com
MAIL_PASS=app_password_or_smtp_password
MAIL_FROM="Doki Sign <you@example.com>"
```

Notes:

- If SMTP variables are missing, send-envelope behavior can fail when it tries to send email.
- `backend/data/` and required JSON files are auto-created if missing.

## Install

From project root:

```bash
yarn install
```

Install backend deps:

```bash
cd backend
yarn install
```

## Run (Development)

Use two terminals.

### Terminal 1: Backend

```bash
cd backend
yarn start:dev
```

Backend runs on `http://localhost:3002`.

### Terminal 2: Frontend

```bash
yarn dev
```

Frontend runs on `http://localhost:3000`.

## How To Use The App

1. Open `http://localhost:3000/sign-in`
2. Login as admin (seed user):
   - email: `admin@example.com`
   - password: `admin123`
3. Go to Dashboard:
   - `Documents`: upload PDF
   - open document fields editor and place required fields
   - create envelope draft
4. Go to `Envelopes`:
   - add signer email/name
   - send draft (creates signing token, sends email, sets status to `sent`)
5. Open signer link (`/sign?token=...`), complete fields, submit
6. After submit:
   - signer is redirected to thank-you page with final PDF download
   - envelope becomes `completed`
   - admin can view/download final PDF from `Envelopes`

## Data Files

Runtime data is file-based:

- `backend/data/documents.json`
- `backend/data/envelopes.json`
- `backend/data/envelope-recipients.json`
- `backend/data/field-definitions.json`
- `backend/data/field-values.json`
- `backend/data/signing-otps.json` (legacy, not used in current no-OTP flow)
- `backend/data/uploads/*.pdf` (source docs)
- `backend/data/uploads/finals/*.pdf` (final flattened signed docs)

## API Modules (Backend)

- `DocumentsModule`: upload/list docs + field definitions
- `EnvelopesModule`: create/list/send envelopes + stream final PDF
- `SigningModule`: token validation, signing session, submit, PDF finalize pipeline
- `EmailModule`: SMTP email delivery via Nodemailer

## Current Notes / Limitations

- Final PDFs are flattened but still standard PDFs (text can remain selectable).
- Security hardening items in plan Phase 7 are partially pending (rate limits, stricter token invalidation strategy, etc.).
- One PDF per envelope (document packages are intentionally not implemented).
