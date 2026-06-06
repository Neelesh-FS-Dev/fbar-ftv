import { customAlphabet } from 'nanoid';

const refAlphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I/O for readability
const nano = customAlphabet(refAlphabet, 6);

/** Human-readable booking/reservation reference, e.g. FB-7K3Q9A */
export function makeReference(prefix = 'FB') {
  return `${prefix}-${nano()}`;
}

const ticketNano = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 16);
export function makeTicketCode() {
  return ticketNano();
}

/** slugify a string for event slugs */
export function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
