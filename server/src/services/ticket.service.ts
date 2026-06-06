import QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { signTicket } from '../lib/jwt.js';

export interface TicketForRender {
  id: string;
  code: string;
  eventId: string;
  eventName: string;
  eventDate: Date;
  venue: string;
  guestName: string;
  tierName: string;
  inclusions: string[];
  reference: string;
}

/** Build the signed QR token for a ticket (works offline for bouncers). */
export function buildTicketToken(t: { id: string; code: string; eventId: string }) {
  return signTicket({ t: t.id, c: t.code, e: t.eventId });
}

/** Returns a PNG data URL of the ticket QR code. */
export async function ticketQrDataUrl(t: { id: string; code: string; eventId: string }) {
  const token = buildTicketToken(t);
  return QRCode.toDataURL(token, { errorCorrectionLevel: 'M', margin: 1, width: 320 });
}

export async function ticketQrBuffer(t: { id: string; code: string; eventId: string }) {
  const token = buildTicketToken(t);
  return QRCode.toBuffer(token, { errorCorrectionLevel: 'M', margin: 1, width: 320 });
}

/** Generate a branded PDF ticket and return it as a Buffer. */
export async function ticketPdf(t: TicketForRender): Promise<Buffer> {
  const qr = await ticketQrBuffer(t);
  const doc = new PDFDocument({ size: 'A6', margin: 24 });
  const chunks: Buffer[] = [];

  return new Promise((resolve, reject) => {
    doc.on('data', (c) => chunks.push(c as Buffer));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const gold = '#C8A96E';
    const red = '#8B0000';

    doc.rect(0, 0, doc.page.width, doc.page.height).fill('#0A0A0A');
    doc.fillColor(gold).fontSize(20).font('Helvetica-Bold').text('F BAR by FTV', { align: 'center' });
    doc.fillColor('#888').fontSize(8).text('Koregaon Park, Pune', { align: 'center' });
    doc.moveDown(0.6);
    doc.strokeColor(red).lineWidth(1).moveTo(24, doc.y).lineTo(doc.page.width - 24, doc.y).stroke();
    doc.moveDown(0.6);

    doc.fillColor('#fff').fontSize(15).font('Helvetica-Bold').text(t.eventName, { align: 'center' });
    doc.fillColor(gold).fontSize(10).font('Helvetica').text(
      new Date(t.eventDate).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
      { align: 'center' }
    );
    doc.moveDown(0.5);

    const qrX = (doc.page.width - 150) / 2;
    doc.image(qr, qrX, doc.y, { width: 150, height: 150 });
    doc.y += 158;

    doc.fillColor('#fff').fontSize(11).font('Helvetica-Bold').text(t.guestName, { align: 'center' });
    doc.fillColor(gold).fontSize(9).font('Helvetica').text(t.tierName, { align: 'center' });
    if (t.inclusions.length) {
      doc.fillColor('#aaa').fontSize(8).text(`Includes: ${t.inclusions.join(', ')}`, { align: 'center' });
    }
    doc.moveDown(0.4);
    doc.fillColor('#666').fontSize(8).text(`Ref ${t.reference}`, { align: 'center' });
    doc.end();
  });
}
