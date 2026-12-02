import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

/**
 * Application-level field encryption (AES-256-GCM) for sensitive health data.
 * Stored format:  enc:v1:<iv>:<authTag>:<ciphertext>   (all base64)
 *
 * IMPORTANT LIMITS
 *  - Encrypted fields cannot be searched, sorted or indexed. Keep searchable data in plain fields.
 *  - Getters do not run on .lean() queries; use normal documents (or call decryptField yourself).
 *  - For stronger guarantees (per-field keys, rotation) move to MongoDB CSFLE / Queryable Encryption later.
 */
const PREFIX = 'enc:v1:';

function getKey(): Buffer {
  const b64 = process.env.FIELD_ENCRYPTION_KEY;
  if (!b64) throw new Error('FIELD_ENCRYPTION_KEY is not set. Run `npm run keygen` and add it to .env.');
  const key = Buffer.from(b64, 'base64');
  if (key.length !== 32) throw new Error('FIELD_ENCRYPTION_KEY must be 32 bytes, base64-encoded.');
  return key;
}

export function encryptField(value: unknown): unknown {
  if (typeof value !== 'string' || value === '') return value;
  if (value.startsWith(PREFIX)) return value; // already encrypted
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getKey(), iv);
  const enc = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

export function decryptField(value: unknown): unknown {
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) return value;
  const [ivB64, tagB64, dataB64] = value.slice(PREFIX.length).split(':');
  const decipher = createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const dec = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
  return dec.toString('utf8');
}

/** Use as a Mongoose field definition: { diagnosis: encryptedString } */
export const encryptedString = { type: String, set: encryptField, get: decryptField } as const;
