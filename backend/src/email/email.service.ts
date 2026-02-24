import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

type MailInput = {
  to: string;
  subject: string;
  text?: string;
  html?: string;
};

@Injectable()
export class EmailService {
  private transporter: Transporter | null = null;

  async sendMail(input: MailInput): Promise<void> {
    const transporter = this.getTransporter();
    const from = this.getFromAddress();

    await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
  }

  async verifyConnection(): Promise<void> {
    const transporter = this.getTransporter();
    await transporter.verify();
  }

  private getTransporter(): Transporter {
    if (this.transporter) return this.transporter;

    // this is pushed for testing purposes only, the email is just a test email and not a personal email
    const host = process.env.MAIL_HOST ?? 'smtp.gmail.com';
    const user = process.env.MAIL_USER ?? 'sajedatwe7@gmail.com';
    const pass =
      process.env.MAIL_PASS?.replace(/\s+/g, '') ??
      'hlwb dvqa suhi kyfv'.replace(/\s+/g, '');
    const portRaw = process.env.MAIL_PORT ?? '587';
    const secure = process.env.MAIL_SECURE === 'true';
    const port = Number.parseInt(portRaw, 10);

    if (!host || !user || !pass || Number.isNaN(port)) {
      throw new ServiceUnavailableException(
        'SMTP is not configured. Set MAIL_HOST, MAIL_PORT, MAIL_USER, MAIL_PASS, and MAIL_FROM.',
      );
    }

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });

    return this.transporter;
  }

  private getFromAddress(): string {
    const from = process.env.MAIL_FROM ?? 'DocuSign <sajedatwe7@gmail.com>';
    if (!from) {
      throw new ServiceUnavailableException(
        'MAIL_FROM is required (or fallback MAIL_USER must exist).',
      );
    }
    return from;
  }
}
