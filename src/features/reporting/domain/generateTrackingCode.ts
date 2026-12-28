import crypto from 'crypto';

const TRACKING_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // Exclude ambiguous chars (0,1,O,I)

function randomCodeSegment(length: number): string {
  const bytes = crypto.randomBytes(length);
  let segment = '';

  for (let i = 0; i < length; i++) {
    segment += TRACKING_ALPHABET[bytes[i] % TRACKING_ALPHABET.length];
  }

  return segment;
}

/**
 * Generates a high-entropy, human-friendly public tracking code.
 * Format: TRK-XXXX-XXXX (8 uppercase alphanumeric characters)
 */
export function generateTrackingCode(): string {
  return `TRK-${randomCodeSegment(4)}-${randomCodeSegment(4)}`;
}

/**
 * Generates a short human-friendly tracking code for WhatsApp complaints.
 * Format: NM-XXXX (4 uppercase alphanumeric characters)
 */
export function generateWhatsAppTrackingCode(): string {
  return `NM-${randomCodeSegment(4)}`;
}
