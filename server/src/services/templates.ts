// Email + WhatsApp message templates for F Bar by FTV.

const fmt = (d: Date) =>
  new Date(d).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' });

function shell(title: string, body: string) {
  return `
  <div style="background:#0A0A0A;padding:32px 0;font-family:Inter,Arial,sans-serif;color:#eee">
    <div style="max-width:520px;margin:0 auto;background:#111;border:1px solid #222;border-radius:14px;overflow:hidden">
      <div style="background:linear-gradient(135deg,#8B0000,#0A0A0A);padding:24px;text-align:center">
        <div style="color:#C8A96E;font-size:24px;font-weight:700;letter-spacing:2px">F BAR <span style="color:#fff">by FTV</span></div>
        <div style="color:#bbb;font-size:12px;margin-top:4px">Koregaon Park, Pune</div>
      </div>
      <div style="padding:28px">
        <h2 style="color:#C8A96E;margin:0 0 12px">${title}</h2>
        ${body}
      </div>
      <div style="padding:16px;text-align:center;color:#555;font-size:11px;border-top:1px solid #222">
        F Bar by FTV · Koregaon Park, Pune · 21+ only
      </div>
    </div>
  </div>`;
}

export function eventTicketConfirmation(a: {
  guestName: string;
  eventName: string;
  eventDate: Date;
  reference: string;
  ticketCount: number;
}) {
  const html = shell(
    'Booking Confirmed 🎟️',
    `<p>Hi ${a.guestName}, your booking is confirmed.</p>
     <table style="width:100%;font-size:14px;color:#ddd">
       <tr><td style="color:#888">Event</td><td style="text-align:right">${a.eventName}</td></tr>
       <tr><td style="color:#888">When</td><td style="text-align:right">${fmt(a.eventDate)}</td></tr>
       <tr><td style="color:#888">Tickets</td><td style="text-align:right">${a.ticketCount}</td></tr>
       <tr><td style="color:#888">Reference</td><td style="text-align:right;color:#C8A96E;font-weight:700">${a.reference}</td></tr>
     </table>
     <p style="margin-top:16px;color:#aaa">Your QR ticket${a.ticketCount > 1 ? 's are' : ' is'} attached. Show ${a.ticketCount > 1 ? 'them' : 'it'} at the door.</p>`
  );
  const text = `🎟️ F Bar by FTV — Booking confirmed!\n${a.eventName}\n${fmt(a.eventDate)}\nTickets: ${a.ticketCount}\nRef: ${a.reference}\nShow your QR ticket at the door. See you there!`;
  return { html, text };
}

export function reservationConfirmation(a: {
  guestName: string;
  date: Date;
  timeSlot: string;
  partySize: number;
  reference: string;
}) {
  const html = shell(
    'Table Reserved ✨',
    `<p>Hi ${a.guestName}, your table is reserved.</p>
     <table style="width:100%;font-size:14px;color:#ddd">
       <tr><td style="color:#888">Date</td><td style="text-align:right">${new Date(a.date).toLocaleDateString('en-IN', { dateStyle: 'full' })}</td></tr>
       <tr><td style="color:#888">Time</td><td style="text-align:right">${a.timeSlot}</td></tr>
       <tr><td style="color:#888">Party</td><td style="text-align:right">${a.partySize} guests</td></tr>
       <tr><td style="color:#888">Reference</td><td style="text-align:right;color:#C8A96E;font-weight:700">${a.reference}</td></tr>
     </table>`
  );
  const text = `✨ F Bar by FTV — Table reserved!\n${new Date(a.date).toLocaleDateString('en-IN')} at ${a.timeSlot}\nParty: ${a.partySize}\nRef: ${a.reference}`;
  return { html, text };
}

export function eventReminder(eventName: string, when: Date) {
  const html = shell('See you tonight 🎶', `<p>Reminder: <b>${eventName}</b> is happening ${fmt(when)}. Doors are filling up — arrive early!</p>`);
  const text = `🎶 Reminder: ${eventName} is on ${fmt(when)} at F Bar by FTV. See you there!`;
  return { html, text };
}

export function birthdayOffer(name: string) {
  const html = shell('Happy Birthday 🥂', `<p>Hi ${name}, it's your birthday month! Enjoy a <b>free cocktail</b> and <b>double coins</b> all week on us.</p>`);
  const text = `🥂 Happy Birthday ${name}! Free cocktail + double coins this week at F Bar by FTV.`;
  return { html, text };
}

export function reEngagement(name: string) {
  const html = shell('We miss you 💔', `<p>Hi ${name}, it's been a while. Come back this weekend — your favourite table is waiting.</p>`);
  const text = `💔 We miss you ${name}! Come back to F Bar by FTV this weekend.`;
  return { html, text };
}

export function orderReceipt(a: { items: { name: string; quantity: number; price: number }[]; total: number; reference: string }) {
  const rows = a.items
    .map((i) => `<tr><td>${i.quantity}× ${i.name}</td><td style="text-align:right">₹${i.price * i.quantity}</td></tr>`)
    .join('');
  const html = shell(
    'Order Receipt 🧾',
    `<table style="width:100%;font-size:14px;color:#ddd">${rows}
     <tr><td style="padding-top:10px;color:#C8A96E;font-weight:700">Total</td><td style="text-align:right;padding-top:10px;color:#C8A96E;font-weight:700">₹${a.total}</td></tr></table>
     <p style="color:#888;font-size:12px">Ref ${a.reference}</p>`
  );
  return { html };
}
