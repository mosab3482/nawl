import { createTransport } from "nodemailer";
import type { Config } from "../config.ts";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  /** False when nobody would receive the mail. */
  readonly delivers: boolean;
  send(mail: Mail): Promise<void>;
}

export function createMailer({ SMTP_URL, MAIL_FROM, NODE_ENV }: Config): Mailer {
  if (SMTP_URL) {
    const transport = createTransport(SMTP_URL);
    return { delivers: true, send: async (mail) => void (await transport.sendMail({ from: MAIL_FROM, ...mail })) };
  }
  // During development the terminal is the inbox. In production a code in a log file would be a leak.
  return {
    delivers: NODE_ENV !== "production",
    send: async (mail) => console.log(`\nMail to ${mail.to}: ${mail.subject}\n${mail.text}\n`),
  };
}
