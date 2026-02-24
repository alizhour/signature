import * as fs from 'fs';
import * as path from 'path';
import type {
  Document,
  Envelope,
  EnvelopeRecipient,
  FieldDefinition,
  FieldValue,
  SigningOtp,
} from './types';

// Resolve relative to backend folder (works when run from project root or backend)
const backendRoot = path.join(__dirname, '..', '..');
const DATA_DIR = path.join(backendRoot, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const FINALS_DIR = path.join(UPLOADS_DIR, 'finals');

const DATA_FILES = [
  'documents.json',
  'envelopes.json',
  'envelope-recipients.json',
  'field-definitions.json',
  'field-values.json',
  'signing-otps.json',
] as const;

/**
 * Ensures backend/data/ and backend/data/uploads/ exist and all JSON data files
 * exist with empty arrays. Call at app startup.
 */
export function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(FINALS_DIR)) {
    fs.mkdirSync(FINALS_DIR, { recursive: true });
  }
  for (const file of DATA_FILES) {
    const filePath = path.join(DATA_DIR, file);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, '[]', 'utf-8');
    }
  }
}

function readArray<T>(filename: string): T[] {
  const filePath = path.join(DATA_DIR, filename);
  const raw = fs.readFileSync(filePath, 'utf-8');
  try {
    return JSON.parse(raw) as T[];
  } catch {
    return [];
  }
}

function writeArray<T>(filename: string, data: T[]): void {
  const filePath = path.join(DATA_DIR, filename);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

/** Relative path for a document PDF, e.g. "data/uploads/doc-1.pdf" (Step 1.1.2). */
export function getDocumentFilePath(documentId: string): string {
  return path.join('data', 'uploads', `${documentId}.pdf`).split(path.sep).join('/');
}

/** Absolute path for reading/writing a document PDF file. */
export function getDocumentAbsolutePath(documentId: string): string {
  return path.join(UPLOADS_DIR, `${documentId}.pdf`);
}

/** Relative path for final flattened envelope PDF. */
export function getFinalEnvelopePdfPath(envelopeId: string): string {
  return path
    .join('data', 'uploads', 'finals', `${envelopeId}.pdf`)
    .split(path.sep)
    .join('/');
}

/** Absolute path for writing final flattened envelope PDF. */
export function getFinalEnvelopePdfAbsolutePath(envelopeId: string): string {
  return path.join(FINALS_DIR, `${envelopeId}.pdf`);
}

// --- Documents ---
export function getDocuments(): Document[] {
  return readArray<Document>('documents.json');
}

export function getDocumentById(id: string): Document | undefined {
  return getDocuments().find((d) => d.id === id);
}

export function addDocument(doc: Document): Document {
  const list = getDocuments();
  list.push(doc);
  writeArray('documents.json', list);
  return doc;
}

export function updateDocument(id: string, updates: Partial<Document>): Document | undefined {
  const list = getDocuments();
  const i = list.findIndex((d) => d.id === id);
  if (i === -1) return undefined;
  list[i] = { ...list[i], ...updates };
  writeArray('documents.json', list);
  return list[i];
}

// --- Envelopes ---
export function getEnvelopes(): Envelope[] {
  return readArray<Envelope>('envelopes.json');
}

export function getEnvelopeById(id: string): Envelope | undefined {
  return getEnvelopes().find((e) => e.id === id);
}

export function getEnvelopeBySigningToken(token: string): Envelope | undefined {
  return getEnvelopes().find((e) => e.signingToken === token);
}

export function addEnvelope(envelope: Envelope): Envelope {
  const list = getEnvelopes();
  list.push(envelope);
  writeArray('envelopes.json', list);
  return envelope;
}

export function updateEnvelope(id: string, updates: Partial<Envelope>): Envelope | undefined {
  const list = getEnvelopes();
  const i = list.findIndex((e) => e.id === id);
  if (i === -1) return undefined;
  list[i] = { ...list[i], ...updates };
  writeArray('envelopes.json', list);
  return list[i];
}

// --- Envelope recipients ---
export function getEnvelopeRecipients(): EnvelopeRecipient[] {
  return readArray<EnvelopeRecipient>('envelope-recipients.json');
}

export function getEnvelopeRecipientsByEnvelopeId(envelopeId: string): EnvelopeRecipient[] {
  return getEnvelopeRecipients().filter((r) => r.envelopeId === envelopeId);
}

export function getEnvelopeRecipientById(id: string): EnvelopeRecipient | undefined {
  return getEnvelopeRecipients().find((r) => r.id === id);
}

export function addEnvelopeRecipient(recipient: EnvelopeRecipient): EnvelopeRecipient {
  const list = getEnvelopeRecipients();
  list.push(recipient);
  writeArray('envelope-recipients.json', list);
  return recipient;
}

export function updateEnvelopeRecipient(
  id: string,
  updates: Partial<EnvelopeRecipient>,
): EnvelopeRecipient | undefined {
  const list = getEnvelopeRecipients();
  const i = list.findIndex((r) => r.id === id);
  if (i === -1) return undefined;
  list[i] = { ...list[i], ...updates };
  writeArray('envelope-recipients.json', list);
  return list[i];
}

// --- Field definitions ---
export function getFieldDefinitions(): FieldDefinition[] {
  return readArray<FieldDefinition>('field-definitions.json');
}

export function getFieldDefinitionsByDocumentId(documentId: string): FieldDefinition[] {
  return getFieldDefinitions().filter((f) => f.documentId === documentId);
}

export function getFieldDefinitionById(id: string): FieldDefinition | undefined {
  return getFieldDefinitions().find((f) => f.id === id);
}

export function addFieldDefinition(field: FieldDefinition): FieldDefinition {
  const list = getFieldDefinitions();
  list.push(field);
  writeArray('field-definitions.json', list);
  return field;
}

export function updateFieldDefinition(
  id: string,
  updates: Partial<FieldDefinition>,
): FieldDefinition | undefined {
  const list = getFieldDefinitions();
  const i = list.findIndex((f) => f.id === id);
  if (i === -1) return undefined;
  list[i] = { ...list[i], ...updates };
  writeArray('field-definitions.json', list);
  return list[i];
}

export function deleteFieldDefinition(id: string): boolean {
  const list = getFieldDefinitions().filter((f) => f.id !== id);
  if (list.length === getFieldDefinitions().length) return false;
  writeArray('field-definitions.json', list);
  return true;
}

/** Replace all field definitions for one document in a single write. */
export function replaceFieldDefinitionsForDocument(
  documentId: string,
  fields: FieldDefinition[],
): void {
  const all = getFieldDefinitions();
  const kept = all.filter((f) => f.documentId !== documentId);
  writeArray('field-definitions.json', [...kept, ...fields]);
}

// --- Field values ---
export function getFieldValues(): FieldValue[] {
  return readArray<FieldValue>('field-values.json');
}

export function getFieldValuesByEnvelopeAndRecipient(
  envelopeId: string,
  recipientId: string,
): FieldValue[] {
  return getFieldValues().filter(
    (v) => v.envelopeId === envelopeId && v.recipientId === recipientId,
  );
}

export function getFieldValuesByEnvelopeId(envelopeId: string): FieldValue[] {
  return getFieldValues().filter((v) => v.envelopeId === envelopeId);
}

export function addFieldValue(value: FieldValue): FieldValue {
  const list = getFieldValues();
  list.push(value);
  writeArray('field-values.json', list);
  return value;
}

export function addFieldValues(values: FieldValue[]): void {
  const list = getFieldValues();
  list.push(...values);
  writeArray('field-values.json', list);
}

/** Replace all submitted field values for one envelope+recipient pair. */
export function replaceFieldValuesForEnvelopeAndRecipient(
  envelopeId: string,
  recipientId: string,
  values: FieldValue[],
): void {
  const list = getFieldValues();
  const kept = list.filter(
    (v) => !(v.envelopeId === envelopeId && v.recipientId === recipientId),
  );
  writeArray('field-values.json', [...kept, ...values]);
}

// --- Signing OTPs ---
export function getSigningOtps(): SigningOtp[] {
  return readArray<SigningOtp>('signing-otps.json');
}

export function addSigningOtp(otp: SigningOtp): SigningOtp {
  const list = getSigningOtps();
  list.push(otp);
  writeArray('signing-otps.json', list);
  return otp;
}

export function findValidSigningOtp(
  envelopeId: string,
  email: string,
  otp: string,
): SigningOtp | undefined {
  const now = new Date().toISOString();
  return getSigningOtps().find(
    (o) =>
      o.envelopeId === envelopeId &&
      o.email.toLowerCase() === email.toLowerCase() &&
      o.otp === otp &&
      o.expiresAt > now,
  );
}

/** Remove OTP after successful use (optional cleanup). */
export function removeSigningOtp(envelopeId: string, email: string): void {
  const list = getSigningOtps().filter(
    (o) => !(o.envelopeId === envelopeId && o.email.toLowerCase() === email.toLowerCase()),
  );
  writeArray('signing-otps.json', list);
}
