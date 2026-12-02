import crypto from 'node:crypto';

const TICKET_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generate a human-readable ticket ID in the form JD-YYMMDD-XXXX.
 * @param {Date} [date=new Date()]
 * @returns {string}
 */
export function generateTicketId(date = new Date()) {
  const yy = String(date.getUTCFullYear()).slice(-2);
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');

  let suffix = '';
  const bytes = crypto.randomBytes(4);
  for (let i = 0; i < 4; i += 1) {
    suffix += TICKET_ALPHABET[bytes[i] % TICKET_ALPHABET.length];
  }

  return `JD-${yy}${mm}${dd}-${suffix}`;
}
