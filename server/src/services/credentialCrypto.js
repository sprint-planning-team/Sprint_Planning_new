const crypto = require('node:crypto');
const config = require('../config');

const ORG_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function deriveKey() {
  const secret = config.credentialEncryptionKey || `sprintiq-cred-key:${config.jwtSecret}`;
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypts a plaintext credential using AES-256-GCM so authorized server flows
 * (e.g., emailing newly assigned employees their Product ID & Password) can
 * retrieve the current credential without storing plaintext in PostgreSQL.
 */
function encryptCredential(plaintext) {
  if (!plaintext) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

function decryptCredential(payload) {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'base64');
    const tag = Buffer.from(parts[1], 'base64');
    const encrypted = Buffer.from(parts[2], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function randomFromAlphabet(length) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ORG_ALPHABET[bytes[i] % ORG_ALPHABET.length];
  }
  return out;
}

function generateOrgCode(companyName = '') {
  const slug = String(companyName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3)
    .padEnd(3, 'X');
  return `ORG-${slug}${randomFromAlphabet(4)}`;
}

function generateProjectPassword() {
  return `SIQ-${randomFromAlphabet(6)}`;
}

function generateTempPassword() {
  return `Welcome@${randomFromAlphabet(5)}`;
}

module.exports = {
  encryptCredential,
  decryptCredential,
  generateOrgCode,
  generateProjectPassword,
  generateTempPassword,
};
