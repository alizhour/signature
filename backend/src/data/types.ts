/**
 * Entity types for the electronic signature workflow.
 * Data is stored in backend/data/*.json (see ELECTRONIC_SIGNATURE_PLAN.md).
 */

export interface Document {
  id: string;
  name: string;
  /** Relative path, e.g. "data/uploads/{id}.pdf" */
  filePath: string;
  uploadedAt: string; // ISO date
  uploadedBy: string; // admin user id
}

export type EnvelopeStatus = 'draft' | 'sent' | 'completed';

export interface Envelope {
  id: string;
  /** Single document only (no packages). */
  documentId: string;
  status: EnvelopeStatus;
  createdAt: string; // ISO date
  createdBy: string; // admin user id
  /** Set when status is completed; path to flattened PDF */
  finalPdfPath?: string;
  /** Secure link token for signing flow (set when envelope is sent). */
  signingToken?: string;
  tokenExpiresAt?: string; // ISO date
}

export type RecipientStatus = 'pending' | 'signed';

/**
 * Recipient = the person who must sign. Admin sends the PDF to this email.
 * Signer opens the secure link from email and signs directly (no password/OTP flow).
 */
export interface EnvelopeRecipient {
  id: string;
  envelopeId: string;
  /** Email the admin sent the secure link to. */
  email: string;
  /** Optional display name entered by admin when preparing recipient. */
  name?: string;
  role: string; // e.g. 'signer'
  order: number;
  /** ISO date of when send email was successfully delivered to SMTP transport. */
  emailSentAt?: string;
  signedAt?: string; // ISO date, set when signed
  status: RecipientStatus;
}

/** Legacy OTP record (kept for backward compatibility; not used in current no-OTP flow). */
export interface SigningOtp {
  envelopeId: string;
  email: string;
  otp: string; // e.g. 6-digit code
  expiresAt: string; // ISO date, short-lived (e.g. 10 min)
  createdAt: string; // ISO date
}

export type FieldType = 'text' | 'date' | 'checkbox' | 'radio' | 'signature';

export interface FieldDefinition {
  id: string;
  documentId: string;
  pageIndex: number;
  type: FieldType;
  name: string; // unique per document
  x: number;
  y: number;
  width: number;
  height: number;
  /** For radio: array of option labels */
  options?: string[];
  required: boolean;
}

export interface FieldValue {
  envelopeId: string;
  recipientId: string;
  fieldDefinitionId: string;
  /** Text, ISO date, 'true'/'false' for checkbox, option label for radio, data URL for signature */
  value: string;
}
