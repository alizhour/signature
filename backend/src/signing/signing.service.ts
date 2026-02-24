import {
  BadRequestException,
  ConflictException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import * as path from 'path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  replaceFieldValuesForEnvelopeAndRecipient,
  getDocumentAbsolutePath,
  getDocumentById,
  getFinalEnvelopePdfPath,
  getFinalEnvelopePdfAbsolutePath,
  getFieldValuesByEnvelopeId,
  getEnvelopeById,
  getEnvelopeBySigningToken,
  getEnvelopeRecipientById,
  getEnvelopeRecipientsByEnvelopeId,
  getFieldDefinitionsByDocumentId,
  updateEnvelope,
  updateEnvelopeRecipient,
} from '../data/store';
import { users } from '../data/users';
import { EmailService } from '../email/email.service';
import type { Envelope, FieldValue } from '../data/types';

export type SigningValidationResponse = {
  valid: true;
  envelopeId: string;
  documentId: string;
  tokenExpiresAt: string;
};

export type SigningSessionResponse = SigningValidationResponse & {
  envelope: {
    id: string;
    status: Envelope['status'];
  };
  document: {
    id: string;
    name: string;
    fileUrl: string;
  };
  fields: Array<{
    id: string;
    documentId: string;
    pageIndex: number;
    type: 'text' | 'date' | 'checkbox' | 'radio' | 'signature';
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    options?: string[];
    required: boolean;
  }>;
  recipient: {
    id: string;
    email: string;
    name?: string;
    role: string;
    order: number;
    status: 'pending' | 'signed';
  };
};

export type SigningSubmitPayload = {
  token: string;
  recipientId: string;
  fieldValues: Array<{
    fieldDefinitionId: string;
    value: string;
  }>;
};

export type SigningSubmitResponse = {
  accepted: true;
  envelopeId: string;
  recipientId: string;
  fieldValuesCount: number;
  recipientStatus: 'signed';
  signedAt: string;
};

@Injectable()
export class SigningService {
  constructor(private readonly emailService: EmailService) {}

  validateToken(token: string): SigningValidationResponse {
    const envelope = this.validateAndGetEnvelope(token);
    return {
      valid: true,
      envelopeId: envelope.id,
      documentId: envelope.documentId,
      tokenExpiresAt: envelope.tokenExpiresAt!,
    };
  }

  getSigningSession(token: string): SigningSessionResponse {
    const envelope = this.validateAndGetEnvelope(token);
    const document = getDocumentById(envelope.documentId);
    if (!document) {
      throw new NotFoundException('Document not found for signing link');
    }

    const recipients = getEnvelopeRecipientsByEnvelopeId(envelope.id).sort(
      (a, b) => a.order - b.order,
    );
    const recipient = recipients[0];
    if (!recipient) {
      throw new NotFoundException('No recipient configured for this envelope');
    }

    return {
      valid: true,
      envelopeId: envelope.id,
      documentId: envelope.documentId,
      tokenExpiresAt: envelope.tokenExpiresAt!,
      envelope: {
        id: envelope.id,
        status: envelope.status,
      },
      document: {
        id: document.id,
        name: document.name,
        fileUrl: `/signing/document?token=${encodeURIComponent(
          envelope.signingToken!,
        )}`,
      },
      fields: getFieldDefinitionsByDocumentId(document.id),
      recipient: {
        id: recipient.id,
        email: recipient.email,
        name: recipient.name,
        role: recipient.role,
        order: recipient.order,
        status: recipient.status,
      },
    };
  }

  getFinalDocumentDownloadPath(token: string): { path: string; envelopeId: string } {
    const trimmed = token.trim();
    if (!trimmed) {
      throw new BadRequestException('Missing signing token');
    }

    const envelope = getEnvelopeBySigningToken(trimmed);
    if (!envelope || !envelope.signingToken) {
      throw new NotFoundException('Invalid signing link');
    }
    if (!envelope.finalPdfPath) {
      throw new ConflictException('Final signed PDF is not ready yet');
    }

    return {
      path: getFinalEnvelopePdfAbsolutePath(envelope.id),
      envelopeId: envelope.id,
    };
  }

  async submitSigning(payload: SigningSubmitPayload): Promise<SigningSubmitResponse> {
    const envelope = this.validateAndGetEnvelope(payload.token);

    if (!payload.recipientId?.trim()) {
      throw new BadRequestException('recipientId is required');
    }

    const recipient = getEnvelopeRecipientById(payload.recipientId);
    if (!recipient || recipient.envelopeId !== envelope.id) {
      throw new BadRequestException('recipientId is invalid for this envelope');
    }

    const fields = getFieldDefinitionsByDocumentId(envelope.documentId);
    const fieldIdSet = new Set(fields.map((f) => f.id));
    const seen = new Set<string>();
    const fieldValues = Array.isArray(payload.fieldValues) ? payload.fieldValues : [];

    for (const entry of fieldValues) {
      if (!entry?.fieldDefinitionId || typeof entry.value !== 'string') {
        throw new BadRequestException(
          'fieldValues must include { fieldDefinitionId, value }',
        );
      }
      if (!fieldIdSet.has(entry.fieldDefinitionId)) {
        throw new BadRequestException(
          `Unknown fieldDefinitionId: ${entry.fieldDefinitionId}`,
        );
      }
      if (seen.has(entry.fieldDefinitionId)) {
        throw new BadRequestException(
          `Duplicate fieldDefinitionId: ${entry.fieldDefinitionId}`,
        );
      }
      seen.add(entry.fieldDefinitionId);
    }

    for (const f of fields) {
      if (!f.required) continue;
      const value = fieldValues.find((v) => v.fieldDefinitionId === f.id)?.value ?? '';
      if (f.type === 'checkbox') {
        if (value !== 'true') {
          throw new BadRequestException(`Required checkbox not checked: ${f.name}`);
        }
        continue;
      }
      if (f.type === 'signature') {
        if (!value.startsWith('data:image/')) {
          throw new BadRequestException(`Required signature missing: ${f.name}`);
        }
        continue;
      }
      if (value.trim() === '') {
        throw new BadRequestException(`Required field missing: ${f.name}`);
      }
    }

    const normalizedValues: FieldValue[] = fieldValues.map((entry) => ({
      envelopeId: envelope.id,
      recipientId: recipient.id,
      fieldDefinitionId: entry.fieldDefinitionId,
      value: entry.value,
    }));
    replaceFieldValuesForEnvelopeAndRecipient(
      envelope.id,
      recipient.id,
      normalizedValues,
    );

    const signedAt = new Date().toISOString();
    const updatedRecipient = updateEnvelopeRecipient(recipient.id, {
      status: 'signed',
      signedAt,
    });
    if (!updatedRecipient) {
      throw new NotFoundException('Recipient not found');
    }

    const recipients = getEnvelopeRecipientsByEnvelopeId(envelope.id);
    const allRecipientsSigned = recipients.length > 0 && recipients.every((r) => r.status === 'signed');
    if (allRecipientsSigned) {
      try {
        await this.triggerInjectAndFlatten(envelope.id);
        await this.notifyAdminDocumentSigned(envelope.id);
      } catch {
        throw new BadRequestException(
          'Submission saved, but we could not finalize the PDF. Please contact support.',
        );
      }
    }

    return {
      accepted: true,
      envelopeId: envelope.id,
      recipientId: recipient.id,
      fieldValuesCount: fieldValues.length,
      recipientStatus: 'signed',
      signedAt,
    };
  }

  /**
   * Phase 5.1.1: load original PDF using pdf-lib.
   * Phase 5.1.2: inject field values into page coordinates.
   */
  private async triggerInjectAndFlatten(
    envelopeId: string,
  ): Promise<void> {
    const envelope = getEnvelopeById(envelopeId);
    if (!envelope) {
      throw new NotFoundException('Envelope not found for PDF processing');
    }

    const document = getDocumentById(envelope.documentId);
    if (!document) {
      throw new NotFoundException('Document not found for PDF processing');
    }

    const pdfPath = getDocumentAbsolutePath(document.id);
    const bytes = readFileSync(pdfPath);
    const pdf = await PDFDocument.load(bytes);
    const font = await pdf.embedFont(StandardFonts.Helvetica);

    const defs = getFieldDefinitionsByDocumentId(document.id);
    const defsById = new Map(defs.map((d) => [d.id, d]));
    // 5.1.3 strategy: merge all envelope field values in one pass.
    // If duplicates exist, the last value for a fieldDefinitionId wins.
    const values = getFieldValuesByEnvelopeId(envelope.id);
    const latestByFieldId = new Map<string, FieldValue>();
    for (const v of values) latestByFieldId.set(v.fieldDefinitionId, v);

    for (const entry of latestByFieldId.values()) {
      const def = defsById.get(entry.fieldDefinitionId);
      if (!def) continue;

      const page = pdf.getPage(def.pageIndex);
      if (!page) continue;

      const pageHeight = page.getHeight();
      const x = def.x;
      const y = pageHeight - def.y - def.height;

      if (def.type === 'signature') {
        const sig = this.parseDataUrl(entry.value);
        if (sig) {
          const image =
            sig.mime === 'image/png'
              ? await pdf.embedPng(sig.bytes)
              : await pdf.embedJpg(sig.bytes);
          page.drawImage(image, {
            x,
            y,
            width: def.width,
            height: def.height,
          });
        }
        continue;
      }

      if (def.type === 'checkbox') {
        if (entry.value === 'true') {
          // Standard WinAnsi font cannot encode Unicode checkmarks; use ASCII mark.
          page.drawText('X', {
            x: x + def.width * 0.2,
            y: y + def.height * 0.05,
            size: Math.max(10, def.height * 0.9),
            font,
            color: rgb(0, 0, 0),
          });
        }
        continue;
      }

      const textValue = def.type === 'radio' ? `• ${entry.value}` : entry.value;
      if (!textValue) continue;
      page.drawText(textValue, {
        x: x + 2,
        y: y + Math.max(2, def.height * 0.2),
        size: Math.max(8, Math.min(12, def.height * 0.6)),
        font,
        color: rgb(0, 0, 0),
        maxWidth: Math.max(10, def.width - 4),
      });
    }

    // 5.2.1 flatten: convert existing PDF form fields into static content.
    try {
      pdf.getForm().flatten();
    } catch {
      // Some PDFs have no AcroForm; nothing to flatten in that case.
    }

    // 5.2.2 save flattened PDF to backend/data/uploads/finals/{envelopeId}.pdf
    const finalBytes = await pdf.save();
    const finalPath = getFinalEnvelopePdfAbsolutePath(envelope.id);
    mkdirSync(path.dirname(finalPath), { recursive: true });
    writeFileSync(finalPath, finalBytes);

    const relativeFinalPath = getFinalEnvelopePdfPath(envelope.id);
    updateEnvelope(envelope.id, {
      status: 'completed',
      finalPdfPath: relativeFinalPath,
    });
  }

  private parseDataUrl(value: string): { mime: 'image/png' | 'image/jpeg'; bytes: Uint8Array } | null {
    const m = /^data:(image\/png|image\/jpeg|image\/jpg);base64,(.+)$/i.exec(
      value,
    );
    if (!m) return null;
    const mime = m[1].toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';
    const bytes = Buffer.from(m[2], 'base64');
    return { mime, bytes };
  }

  /** Optional UX: notify admin when envelope has been fully signed. */
  private async notifyAdminDocumentSigned(envelopeId: string): Promise<void> {
    const envelope = getEnvelopeById(envelopeId);
    if (!envelope) return;
    const admin = users.find((u) => u.id === envelope.createdBy);
    if (!admin?.email) return;

    const subject = 'Document signed successfully';
    const text = [
      'Your envelope has been signed and completed.',
      `Envelope ID: ${envelope.id}`,
      `Document ID: ${envelope.documentId}`,
    ].join('\n');

    try {
      await this.emailService.sendMail({
        to: admin.email,
        subject,
        text,
        html: `<p>Your envelope has been signed and completed.</p><p><strong>Envelope ID:</strong> ${envelope.id}</p><p><strong>Document ID:</strong> ${envelope.documentId}</p>`,
      });
    } catch {
      // Non-blocking optional notification.
    }
  }

  private validateAndGetEnvelope(token: string): Envelope {
    const trimmed = token.trim();
    if (!trimmed) {
      throw new BadRequestException('Missing signing token');
    }

    const envelope = getEnvelopeBySigningToken(trimmed);
    if (!envelope || !envelope.signingToken) {
      throw new NotFoundException('Invalid signing link');
    }
    if (envelope.status === 'completed') {
      throw new BadRequestException('This signing link has already been submitted.');
    }
    if (envelope.status !== 'sent') {
      throw new BadRequestException('Envelope is not available for signing');
    }
    if (!envelope.tokenExpiresAt) {
      throw new BadRequestException('Signing link has no expiry metadata');
    }

    const expiresAt = new Date(envelope.tokenExpiresAt);
    if (Number.isNaN(expiresAt.getTime())) {
      throw new BadRequestException('Signing link expiry is invalid');
    }
    if (Date.now() > expiresAt.getTime()) {
      throw new GoneException('Signing link expired');
    }

    return envelope;
  }
}
