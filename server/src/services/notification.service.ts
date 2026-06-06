import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import * as templates from './templates.js';

let transporter: nodemailer.Transporter | null = null;
function getTransporter() {
  if (!env.smtp.enabled) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: { user: env.smtp.user, pass: env.smtp.pass },
    });
  }
  return transporter;
}

let twilioClient: import('twilio').Twilio | null = null;
async function getTwilio() {
  if (!env.twilio.enabled) return null;
  if (!twilioClient) {
    const { default: twilio } = await import('twilio');
    twilioClient = twilio(env.twilio.sid, env.twilio.token);
  }
  return twilioClient;
}

export interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  html: string;
  attachments?: MailAttachment[];
}) {
  const t = getTransporter();
  if (!t) {
    console.log(`✉️  [DEV EMAIL] to=${opts.to} subject="${opts.subject}"`);
    return { mock: true };
  }
  return t.sendMail({
    from: env.smtp.from,
    to: opts.to,
    subject: opts.subject,
    html: opts.html,
    attachments: opts.attachments,
  });
}

export async function sendWhatsApp(to: string, body: string) {
  const client = await getTwilio();
  if (!client || !env.twilio.whatsappFrom) {
    console.log(`💬 [DEV WHATSAPP] to=${to} :: ${body.slice(0, 80)}`);
    return { mock: true };
  }
  return client.messages.create({
    from: env.twilio.whatsappFrom,
    to: `whatsapp:${to}`,
    body,
  });
}

// ---- High-level notification flows ------------------------------------------

export async function notifyEventBooking(args: {
  to: { email?: string | null; phone: string };
  guestName: string;
  eventName: string;
  eventDate: Date;
  reference: string;
  ticketCount: number;
  pdf?: Buffer;
}) {
  const { html, text } = templates.eventTicketConfirmation(args);
  if (args.to.email) {
    await sendEmail({
      to: args.to.email,
      subject: `🎟️ Your tickets for ${args.eventName} — F Bar by FTV`,
      html,
      attachments: args.pdf ? [{ filename: `fbar-ticket-${args.reference}.pdf`, content: args.pdf }] : undefined,
    });
  }
  await sendWhatsApp(args.to.phone, text);
}

export async function notifyReservation(args: {
  to: { email?: string | null; phone: string };
  guestName: string;
  date: Date;
  timeSlot: string;
  partySize: number;
  reference: string;
}) {
  const { html, text } = templates.reservationConfirmation(args);
  if (args.to.email) {
    await sendEmail({ to: args.to.email, subject: `Table reserved — F Bar by FTV`, html });
  }
  await sendWhatsApp(args.to.phone, text);
}

export async function notifyEventReminder(to: { email?: string | null; phone: string }, eventName: string, when: Date) {
  const { html, text } = templates.eventReminder(eventName, when);
  if (to.email) await sendEmail({ to: to.email, subject: `Tonight: ${eventName} 🎶`, html });
  await sendWhatsApp(to.phone, text);
}
