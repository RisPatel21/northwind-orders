import { createHmac, timingSafeEqual } from 'node:crypto';

// Paystream signs every webhook. The header looks like "t=1733740800,v1=<hex>", where v1 is the
// HMAC-SHA256 of "<t>.<raw body>" with the endpoint's signing secret.
export const SIGNATURE_HEADER = 'paystream-signature';
const TOLERANCE_SECONDS = 5 * 60;

export class SignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SignatureError';
  }
}

function hmac(secret: string, timestamp: number, rawBody: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

export function signPayload(rawBody: string, secret: string, now: Date): string {
  const timestamp = Math.floor(now.getTime() / 1000);
  return `t=${timestamp},v1=${hmac(secret, timestamp, rawBody)}`;
}

export function verifySignature(rawBody: string, header: string | undefined, secret: string, now: Date): void {
  if (!header) {
    throw new SignatureError('missing signature header');
  }
  const fields = new Map(
    header.split(',').map((part) => {
      const index = part.indexOf('=');
      return [part.slice(0, index).trim(), part.slice(index + 1).trim()] as const;
    }),
  );
  const timestamp = Number(fields.get('t'));
  const signature = fields.get('v1') ?? '';
  if (!Number.isInteger(timestamp) || !/^[0-9a-f]{64}$/.test(signature)) {
    throw new SignatureError('malformed signature header');
  }
  if (Math.abs(now.getTime() / 1000 - timestamp) > TOLERANCE_SECONDS) {
    throw new SignatureError('signature timestamp outside the tolerance');
  }
  const expected = Buffer.from(hmac(secret, timestamp, rawBody), 'hex');
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) {
    throw new SignatureError('signature does not match');
  }
}
