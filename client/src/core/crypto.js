/**
 * Cryptography Module
 * 
 * End-to-end encryption using Web Crypto API.
 * Uses ECDH for key exchange and AES-GCM for symmetric encryption.
 * All cryptographic operations happen client-side - keys never leave the client.
 */

import { webcrypto } from 'crypto';

/**
 * Derive a shared secret using ECDH key exchange
 * @param {CryptoKey} privateKey - Our private key
 * @param {CryptoKey} peerPublicKey - Peer's public key
 * @returns {Promise<CryptoKey>} Derived shared key
 */
async function deriveSharedKey(privateKey, peerPublicKey) {
  return await webcrypto.subtle.deriveKey(
    {
      name: 'ECDH',
      public: peerPublicKey,
    },
    privateKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false, // not extractable
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt a message using ECDH key exchange + AES-GCM
 * 
 * Security note: This function:
 * 1. Derives a shared secret from our private key and peer's public key
 * 2. Encrypts the message using AES-GCM
 * 3. Returns the encrypted data with IV (initialization vector)
 * 
 * The peer needs our public key to decrypt (they derive the same shared secret).
 * 
 * @param {string} message - Plain text message to encrypt
 * @param {CryptoKey} peerPublicKey - Recipient's public key
 * @param {CryptoKey} ourPrivateKey - Our private key
 * @returns {Promise<{encrypted: ArrayBuffer, iv: ArrayBuffer}>} Encrypted message and IV
 */
export async function encryptMessage(message, peerPublicKey, ourPrivateKey) {
  // Derive shared secret using ECDH
  const sharedKey = await deriveSharedKey(ourPrivateKey, peerPublicKey);

  // Convert message to ArrayBuffer
  const messageBuffer = new TextEncoder().encode(message);

  // Generate a random IV (Initialization Vector) for each encryption
  const iv = webcrypto.getRandomValues(new Uint8Array(12));

  // Encrypt using AES-GCM
  const encrypted = await webcrypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv,
    },
    sharedKey,
    messageBuffer
  );

  return {
    encrypted,
    iv,
  };
}

/**
 * Decrypt a message using ECDH key exchange + AES-GCM
 * 
 * Security note: This function:
 * 1. Derives a shared secret from our private key and peer's public key
 * 2. Decrypts the message using AES-GCM with the provided IV
 * 3. Returns the plain text message
 * 
 * The peer must have used our public key to encrypt the message.
 * 
 * @param {ArrayBuffer} encryptedData - Encrypted message data
 * @param {ArrayBuffer} iv - Initialization vector used for encryption
 * @param {CryptoKey} peerPublicKey - Sender's public key
 * @param {CryptoKey} ourPrivateKey - Our private key
 * @returns {Promise<string>} Decrypted plain text message
 */
export async function decryptMessage(encryptedData, iv, peerPublicKey, ourPrivateKey) {
  // Derive shared secret using ECDH (same as encryption)
  const sharedKey = await deriveSharedKey(ourPrivateKey, peerPublicKey);

  // Decrypt using AES-GCM
  const decrypted = await webcrypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv,
    },
    sharedKey,
    encryptedData
  );

  // Convert ArrayBuffer back to string
  return new TextDecoder().decode(decrypted);
}

/**
 * Convert ArrayBuffer to base64 string (for transmission over JSON)
 * @param {ArrayBuffer} buffer - ArrayBuffer to convert
 * @returns {string} Base64 encoded string
 */
export function arrayBufferToBase64(buffer) {
  return Buffer.from(buffer).toString('base64');
}

/**
 * Convert base64 string to ArrayBuffer
 * @param {string} base64 - Base64 encoded string
 * @returns {ArrayBuffer} ArrayBuffer
 */
export function base64ToArrayBuffer(base64) {
  return Buffer.from(base64, 'base64').buffer;
}
