/**
 * Messaging Module
 * 
 * High-level messaging interface that orchestrates crypto + WebRTC + signaling.
 * This is the main API that UI layers (CLI or future Web UI) will use.
 * 
 * Handles:
 * - Connection management
 * - Message encryption/decryption
 * - Peer connection lifecycle
 * - Public key exchange
 */

import signalingClient from './signaling.js';
import { WebRTCConnection } from './webrtc.js';
import { encryptMessage, decryptMessage, arrayBufferToBase64, base64ToArrayBuffer } from './crypto.js';
import * as identity from './identity.js';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Messaging manager class
 * Orchestrates all messaging operations
 */
class MessagingManager {
  constructor() {
    this.initialized = false;
    this.currentIdentity = null;
    this.peerConnections = new Map(); // Map<peerId, WebRTCConnection>
    this.peerPublicKeys = new Map(); // Map<peerId, CryptoKey>
    this.eventHandlers = new Map();
    this.signalingUrl = process.env.SIGNALING_URL || 'ws://localhost:8080';
  }

  /**
   * Initialize messaging system
   * Must be called before any other operations
   */
  async initialize() {
    if (this.initialized) {
      return;
    }

    // Load identity
    this.currentIdentity = await identity.loadIdentity();
    if (!this.currentIdentity) {
      throw new Error('Identity not found. Please register/login first.');
    }

    // Connect to signaling server
    await signalingClient.connect(this.signalingUrl, this.currentIdentity.peerId);

    // Setup signaling event handlers
    signalingClient.on('offer', (data) => {
      this.handleSignalingOffer(data.from, data.offer);
    });

    signalingClient.on('answer', (data) => {
      this.handleSignalingAnswer(data.from, data.answer);
    });

    signalingClient.on('ice-candidate', (data) => {
      this.handleSignalingIceCandidate(data.from, data.candidate);
    });

    signalingClient.on('error', (error) => {
      this.emit('error', error);
    });

    signalingClient.on('disconnected', () => {
      this.emit('status', 'disconnected from signaling server');
    });

    this.initialized = true;
    this.emit('status', 'initialized');
  }

  /**
   * Get current peer ID
   * @returns {string}
   */
  getPeerId() {
    if (!this.currentIdentity) {
      throw new Error('Not initialized');
    }
    return this.currentIdentity.peerId;
  }

  /**
   * Get current user's public key (for sharing with peers)
   * @returns {Promise<ArrayBuffer>}
   */
  async getPublicKey() {
    if (!this.currentIdentity) {
      throw new Error('Not initialized');
    }
    return await identity.exportPublicKey(this.currentIdentity.publicKey);
  }

  /**
   * Connect to a peer
   * @param {string} peerId - Target peer ID
   * @param {ArrayBuffer} peerPublicKey - Peer's public key (base64 encoded or ArrayBuffer)
   */
  async connectToPeer(peerId, peerPublicKey) {
    if (!this.initialized) {
      throw new Error('Messaging not initialized');
    }

    if (this.peerConnections.has(peerId)) {
      this.emit('status', `Already connected to peer ${peerId}`);
      return;
    }

    // Store peer's public key
    await this.setPeerPublicKey(peerId, peerPublicKey);

    // Create WebRTC connection
    const connection = new WebRTCConnection(signalingClient, peerId);
    this.peerConnections.set(peerId, connection);

    // Setup connection event handlers
    connection.on('data-channel-open', () => {
      this.emit('status', `Connected to peer ${peerId}`);
      this.emit('peer-connected', peerId);
    });

    connection.on('data-channel-close', () => {
      this.emit('status', `Disconnected from peer ${peerId}`);
      this.emit('peer-disconnected', peerId);
      this.peerConnections.delete(peerId);
    });

    connection.on('data', async (data) => {
      await this.handleIncomingData(peerId, data);
    });

    connection.on('error', (error) => {
      this.emit('error', error);
    });

    connection.on('connection-state-change', (state) => {
      this.emit('status', `Connection state with ${peerId}: ${state}`);
    });

    // Create offer to initiate connection
    try {
      await connection.createOffer();
      this.emit('status', `Initiating connection to peer ${peerId}...`);
    } catch (error) {
      this.emit('error', error);
      this.peerConnections.delete(peerId);
    }
  }

  /**
   * Set peer's public key (must be called before connecting or when receiving connection)
   * @param {string} peerId - Peer ID
   * @param {ArrayBuffer|string} peerPublicKey - Peer's public key
   */
  async setPeerPublicKey(peerId, peerPublicKey) {
    let publicKeyBuffer;
    if (typeof peerPublicKey === 'string') {
      publicKeyBuffer = base64ToArrayBuffer(peerPublicKey);
    } else {
      publicKeyBuffer = peerPublicKey;
    }

    const peerPublicKeyObj = await identity.importPublicKey(publicKeyBuffer);
    this.peerPublicKeys.set(peerId, peerPublicKeyObj);
  }

  /**
   * Handle incoming signaling offer
   * @param {string} fromPeerId - Peer ID of the sender
   * @param {object} offer - WebRTC offer
   */
  async handleSignalingOffer(fromPeerId, offer) {
    // Check if we already have a connection for this peer
    if (this.peerConnections.has(fromPeerId)) {
      // Connection already exists, ignore
      return;
    }

    // Note: Peer's public key should be set via setPeerPublicKey before connection can be used
    // For first iteration, public keys are exchanged out-of-band

    // Create new connection
    const connection = new WebRTCConnection(signalingClient, fromPeerId);
    this.peerConnections.set(fromPeerId, connection);

    // Setup connection event handlers
    connection.on('data-channel-open', () => {
      this.emit('status', `Connected to peer ${fromPeerId}`);
      this.emit('peer-connected', fromPeerId);
    });

    connection.on('data-channel-close', () => {
      this.emit('status', `Disconnected from peer ${fromPeerId}`);
      this.emit('peer-disconnected', fromPeerId);
      this.peerConnections.delete(fromPeerId);
    });

    connection.on('data', async (data) => {
      await this.handleIncomingData(fromPeerId, data);
    });

    connection.on('error', (error) => {
      this.emit('error', error);
    });

    // Handle the offer (will send answer automatically)
    try {
      await connection.handleOffer(offer);
      this.emit('status', `Receiving connection from peer ${fromPeerId}...`);
    } catch (error) {
      this.emit('error', error);
      this.peerConnections.delete(fromPeerId);
    }
  }

  /**
   * Handle incoming signaling answer
   * @param {string} fromPeerId - Peer ID of the sender
   * @param {object} answer - WebRTC answer
   */
  async handleSignalingAnswer(fromPeerId, answer) {
    const connection = this.peerConnections.get(fromPeerId);
    if (!connection) {
      return; // Connection doesn't exist, ignore
    }

    try {
      await connection.handleAnswer(answer);
    } catch (error) {
      this.emit('error', error);
    }
  }

  /**
   * Handle incoming signaling ICE candidate
   * @param {string} fromPeerId - Peer ID of the sender
   * @param {object} candidate - ICE candidate
   */
  async handleSignalingIceCandidate(fromPeerId, candidate) {
    const connection = this.peerConnections.get(fromPeerId);
    if (!connection) {
      return; // Connection doesn't exist, ignore
    }

    await connection.handleIceCandidate(candidate);
  }

  /**
   * Handle incoming encrypted data from a peer
   * @param {string} peerId - Peer ID of the sender
   * @param {string|ArrayBuffer} data - Encrypted data (JSON string or ArrayBuffer)
   */
  async handleIncomingData(peerId, data) {
    try {
      // Parse the encrypted message
      let messageData;
      if (typeof data === 'string') {
        messageData = JSON.parse(data);
      } else {
        // Assume it's an ArrayBuffer, convert to string first
        const text = new TextDecoder().decode(data);
        messageData = JSON.parse(text);
      }

      // Get peer's public key (should be stored during connection)
      const peerPublicKey = this.peerPublicKeys.get(peerId);
      if (!peerPublicKey) {
        throw new Error(`Public key not found for peer ${peerId}`);
      }

      // Decrypt the message
      const encrypted = base64ToArrayBuffer(messageData.encrypted);
      const iv = base64ToArrayBuffer(messageData.iv);

      const decryptedMessage = await decryptMessage(
        encrypted,
        iv,
        peerPublicKey,
        this.currentIdentity.privateKey
      );

      // Emit the decrypted message
      this.emit('message', {
        from: peerId,
        message: decryptedMessage,
      });
    } catch (error) {
      this.emit('error', new Error(`Failed to decrypt message from ${peerId}: ${error.message}`));
    }
  }

  /**
   * Send a message to a peer
   * @param {string} peerId - Target peer ID
   * @param {string} message - Plain text message
   */
  async sendMessage(peerId, message) {
    if (!this.initialized) {
      throw new Error('Messaging not initialized');
    }

    const connection = this.peerConnections.get(peerId);
    if (!connection || !connection.isDataChannelOpen()) {
      throw new Error(`Not connected to peer ${peerId}`);
    }

    const peerPublicKey = this.peerPublicKeys.get(peerId);
    if (!peerPublicKey) {
      throw new Error(`Public key not found for peer ${peerId}`);
    }

    // Encrypt the message
    const { encrypted, iv } = await encryptMessage(
      message,
      peerPublicKey,
      this.currentIdentity.privateKey
    );

    // Convert to JSON for transmission
    const encryptedMessage = JSON.stringify({
      encrypted: arrayBufferToBase64(encrypted),
      iv: arrayBufferToBase64(iv),
    });

    // Send through data channel
    connection.sendData(encryptedMessage);
  }

  /**
   * Subscribe to an event
   * @param {string} event - Event name ('message', 'peer-connected', 'peer-disconnected', 'status', 'error')
   * @param {Function} handler - Event handler function
   * @returns {Function} Unsubscribe function
   */
  on(event, handler) {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event).push(handler);

    // Return unsubscribe function
    return () => {
      const handlers = this.eventHandlers.get(event);
      if (handlers) {
        const index = handlers.indexOf(handler);
        if (index > -1) {
          handlers.splice(index, 1);
        }
      }
    };
  }

  /**
   * Emit an event to all registered handlers
   * @param {string} event - Event name
   * @param {...any} args - Event arguments
   */
  emit(event, ...args) {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      handlers.forEach(handler => {
        try {
          handler(...args);
        } catch (error) {
          console.error(`Error in event handler for ${event}:`, error);
        }
      });
    }
  }

  /**
   * Disconnect from a peer
   * @param {string} peerId - Peer ID to disconnect from
   */
  disconnectPeer(peerId) {
    const connection = this.peerConnections.get(peerId);
    if (connection) {
      connection.close();
      this.peerConnections.delete(peerId);
      this.peerPublicKeys.delete(peerId);
    }
  }

  /**
   * Shutdown messaging system
   */
  shutdown() {
    // Close all peer connections
    for (const [peerId, connection] of this.peerConnections) {
      connection.close();
    }
    this.peerConnections.clear();
    this.peerPublicKeys.clear();

    // Disconnect from signaling
    signalingClient.disconnect();

    this.initialized = false;
  }
}

// Export singleton instance
const messagingManager = new MessagingManager();

export default messagingManager;
