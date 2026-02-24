import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import {
  addEnvelopeRecipient,
  getEnvelopeById,
  getEnvelopes,
  getEnvelopeRecipientsByEnvelopeId,
  getFieldDefinitionsByDocumentId,
  updateEnvelope,
} from '../data/store';
import { EmailService } from '../email/email.service';
import type { Envelope, EnvelopeRecipient } from '../data/types';

export type EnvelopeResponse = Envelope & {
  signingUrl?: string;
  submittedAt?: string;
  recipientEmail?: string;
  recipientName?: string;
  emailSentAt?: string;
};

@Injectable()
export class EnvelopesService {
  constructor(private readonly emailService: EmailService) {}

  listEnvelopes(): EnvelopeResponse[] {
    return getEnvelopes().map((e) => this.toEnvelopeResponse(e));
  }

  getEnvelope(id: string): EnvelopeResponse {
    const env = getEnvelopeById(id);
    if (!env) throw new NotFoundException('Envelope not found');
    return this.toEnvelopeResponse(env);
  }

  getFinalPdfPathForStream(id: string): string {
    const env = getEnvelopeById(id);
    if (!env) throw new NotFoundException('Envelope not found');
    if (env.status !== 'completed' || !env.finalPdfPath) {
      throw new NotFoundException('Final PDF is not available');
    }

    const absolutePath = path.join(__dirname, '..', '..', env.finalPdfPath);
    if (!fs.existsSync(absolutePath)) {
      throw new NotFoundException('Final PDF file not found');
    }
    return absolutePath;
  }

  async sendDraftEnvelope(
    envelopeId: string,
    email: string,
    name: string | undefined,
    actorUserId: string,
  ): Promise<EnvelopeResponse> {
    const envelope = getEnvelopeById(envelopeId);
    if (!envelope) throw new NotFoundException('Envelope not found');

    if (envelope.createdBy !== actorUserId) {
      throw new BadRequestException('You can only send your own draft');
    }
    if (envelope.status !== 'draft') {
      throw new BadRequestException('Only draft envelopes can be sent');
    }

    const trimmedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      throw new BadRequestException('Valid signer email is required');
    }

    const fields = getFieldDefinitionsByDocumentId(envelope.documentId);
    if (fields.length === 0) {
      throw new BadRequestException(
        'Cannot send draft without field definitions',
      );
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + 60 * 60 * 1000,
    ).toISOString();
    const signingToken = crypto.randomUUID().replace(/-/g, '');
    const signingUrl = this.buildSigningUrl(signingToken);
    const signerName = name?.trim() || 'there';

    await this.emailService.sendMail({
      to: trimmedEmail,
      subject: 'Signature request: document awaiting your action',
      text: [
        `Hi ${signerName},`,
        '',
        'You have received a document to sign.',
        `Open this secure link to review and sign: ${signingUrl}`,
        '',
        'This secure link expires in 1 hour.',
      ].join('\n'),
      html: [
        `<p>Hi ${signerName},</p>`,
        `<p>You have received a document to sign.</p>`,
        `<p><a href="${signingUrl}">Open secure signing link</a></p>`,
        `<p>This secure link expires in 1 hour.</p>`,
      ].join(''),
    });

    const recipient: EnvelopeRecipient = {
      id: crypto.randomUUID(),
      envelopeId: envelope.id,
      email: trimmedEmail,
      name: name?.trim() ? name.trim() : undefined,
      role: 'signer',
      order: 1,
      emailSentAt: now.toISOString(),
      status: 'pending',
    };
    addEnvelopeRecipient(recipient);

    const updated = updateEnvelope(envelope.id, {
      status: 'sent',
      signingToken,
      tokenExpiresAt: expiresAt,
    });
    if (!updated) throw new NotFoundException('Envelope not found');
    return this.toEnvelopeResponse(updated);
  }

  private toEnvelopeResponse(envelope: Envelope): EnvelopeResponse {
    const recipients = getEnvelopeRecipientsByEnvelopeId(envelope.id).sort(
      (a, b) => a.order - b.order,
    );
    const firstRecipient = recipients[0];
    const submittedAt = this.getEnvelopeSubmittedAt(envelope.id);
    const baseResponse: EnvelopeResponse = {
      ...envelope,
      submittedAt,
      recipientEmail: firstRecipient?.email,
      recipientName: firstRecipient?.name,
      emailSentAt: firstRecipient?.emailSentAt,
    };
    if (!envelope.signingToken) return baseResponse;
    return {
      ...baseResponse,
      signingUrl: this.buildSigningUrl(envelope.signingToken),
    };
  }

  private getEnvelopeSubmittedAt(envelopeId: string): string | undefined {
    const signedDates = getEnvelopeRecipientsByEnvelopeId(envelopeId)
      .map((recipient) => recipient.signedAt)
      .filter((value): value is string => Boolean(value))
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return signedDates[0];
  }

  private buildSigningUrl(signingToken: string): string {
    return `${this.getSigningBaseUrl()}/sign?token=${encodeURIComponent(
      signingToken,
    )}`;
  }

  private getSigningBaseUrl(): string {
    const raw =
      process.env.SIGNING_BASE_URL ||
      process.env.APP_BASE_URL ||
      process.env.FRONTEND_URL ||
      'http://localhost:3000';
    return raw.replace(/\/+$/, '');
  }
}
