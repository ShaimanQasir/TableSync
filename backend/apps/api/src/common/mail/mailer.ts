import { Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import type { AppConfig } from '../../config/app-config';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Outbound email port. The transport is chosen by MAIL_TRANSPORT so development needs no mail account. */
export abstract class Mailer {
  abstract send(message: MailMessage): Promise<void>;
}

/** Prints the message instead of sending it. */
export class LogMailer extends Mailer {
  private readonly logger = new Logger('Mail');

  send(message: MailMessage): Promise<void> {
    this.logger.log(`To: ${message.to} | ${message.subject}\n${message.text}`);
    return Promise.resolve();
  }
}

/** Sends through SMTP (Mailpit locally, any provider in production). */
export class SmtpMailer extends Mailer {
  private readonly transporter: Transporter;

  constructor(private readonly config: Pick<AppConfig, 'SMTP_URL' | 'MAIL_FROM'>) {
    super();
    this.transporter = nodemailer.createTransport(config.SMTP_URL);
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({ from: this.config.MAIL_FROM, to: message.to, subject: message.subject, text: message.text });
  }
}

export const createMailer = (config: AppConfig): Mailer => (config.MAIL_TRANSPORT === 'smtp' ? new SmtpMailer(config) : new LogMailer());
