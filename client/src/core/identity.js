/**
 * Identity Module
 * 
 * Manages user identity, peer IDs, and cryptographic key generation.
 * Keys are stored locally and never transmitted over the network.
 */

import crypto from 'crypto';
import { webcrypto } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Local storage directory for identity data
const IDENTITY_DIR = path.join(__dirname, '../../.amix');
const IDENTITY_FILE = path.join(IDENTITY_DIR, 'identity.json');

/**
 * Ensure identity directory exists
 */
async function ensureIdentityDir() {
  try {
    await fs.mkdir(IDENTITY_DIR, { recursive: true });
  } catch (error) {
    // Directory already exists, ignore
  }
}

/**
 * Generate a new ECDH key pair for encryption
 * @returns {Promise<{publicKey: CryptoKey, privateKey: CryptoKey}>}
 */
export async function generateKeyPair() {
  const keyPair = await webcrypto.subtle.generateKey(
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    true, // extractable
    ['deriveKey', 'deriveBits']
  );

  return {
    publicKey: keyPair.publicKey,
    privateKey: keyPair.privateKey,
  };
}

/**
 * Export a public key to a raw format (for transmission)
 * @param {CryptoKey} publicKey - The public key to export
 * @returns {Promise<ArrayBuffer>}
 */
export async function exportPublicKey(publicKey) {
  return await webcrypto.subtle.exportKey('raw', publicKey);
}

/**
 * Export a private key to a format suitable for storage
 * @param {CryptoKey} privateKey - The private key to export
 * @returns {Promise<ArrayBuffer>}
 */
export async function exportPrivateKey(privateKey) {
  return await webcrypto.subtle.exportKey('pkcs8', privateKey);
}

/**
 * Import a public key from raw format
 * @param {ArrayBuffer} keyData - The raw key data
 * @returns {Promise<CryptoKey>}
 */
export async function importPublicKey(keyData) {
  return await webcrypto.subtle.importKey(
    'raw',
    keyData,
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    true,
    []
  );
}

/**
 * Import a private key from stored format
 * @param {ArrayBuffer} keyData - The stored key data
 * @returns {Promise<CryptoKey>}
 */
export async function importPrivateKey(keyData) {
  return await webcrypto.subtle.importKey(
    'pkcs8',
    keyData,
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    true,
    ['deriveKey', 'deriveBits']
  );
}

/**
 * Generate a peer ID from user ID
 * Peer ID is a hash of the user ID for consistent identification
 * @param {string} userId - Supabase user ID
 * @returns {string} Peer ID (hex string)
 */
export function getPeerId(userId) {
  return crypto.createHash('sha256').update(userId).digest('hex').substring(0, 16);
}

/**
 * Save identity to local storage
 * @param {string} userId - User ID from Supabase
 * @param {CryptoKey} publicKey - Public key
 * @param {CryptoKey} privateKey - Private key
 */
export async function saveIdentity(userId, publicKey, privateKey) {
  await ensureIdentityDir();

  // Export keys to ArrayBuffer
  const publicKeyData = await exportPublicKey(publicKey);
  const privateKeyData = await exportPrivateKey(privateKey);

  // Convert ArrayBuffer to base64 for JSON storage
  const publicKeyBase64 = Buffer.from(publicKeyData).toString('base64');
  const privateKeyBase64 = Buffer.from(privateKeyData).toString('base64');

  const identity = {
    userId,
    peerId: getPeerId(userId),
    publicKey: publicKeyBase64,
    privateKey: privateKeyBase64,
    createdAt: new Date().toISOString(),
  };

  await fs.writeFile(IDENTITY_FILE, JSON.stringify(identity, null, 2), 'utf8');
}

/**
 * Load identity from local storage
 * @returns {Promise<{userId: string, peerId: string, publicKey: CryptoKey, privateKey: CryptoKey}|null>}
 */
export async function loadIdentity() {
  try {
    const data = await fs.readFile(IDENTITY_FILE, 'utf8');
    const identity = JSON.parse(data);

    // Convert base64 back to ArrayBuffer
    const publicKeyData = Buffer.from(identity.publicKey, 'base64');
    const privateKeyData = Buffer.from(identity.privateKey, 'base64');

    // Import keys back to CryptoKey objects
    const publicKey = await importPublicKey(publicKeyData.buffer);
    const privateKey = await importPrivateKey(privateKeyData.buffer);

    return {
      userId: identity.userId,
      peerId: identity.peerId,
      publicKey,
      privateKey,
    };
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null; // Identity file doesn't exist
    }
    throw error;
  }
}

/**
 * Check if identity exists
 * @returns {Promise<boolean>}
 */
export async function identityExists() {
  try {
    await fs.access(IDENTITY_FILE);
    return true;
  } catch {
    return false;
  }
}
