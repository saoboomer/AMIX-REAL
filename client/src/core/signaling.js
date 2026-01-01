/**
 * Signaling Module
 * 
 * WebSocket client for signaling server communication.
 * Handles WebRTC offer/answer/ICE candidate exchange.
 * Uses event emitter pattern for incoming messages.
 * 
 * This module is UI-agnostic and emits events that any interface can listen to.
 */

import WebSocket from 'ws';

/**
 * Signaling client class
 * Manages WebSocket connection to signaling server
 */
class SignalingClient {
  constructor() {
    this.ws = null;
    this.url = null;
    this.connected = false;
    this.eventHandlers = new Map();
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
  }

  /**
   * Connect to signaling server
   * @param {string} signalingUrl - WebSocket URL of signaling server
   * @param {string} peerId - Our peer ID
   */
  connect(signalingUrl, peerId) {
    if (this.ws && this.connected) {
      return Promise.resolve();
    }

    this.url = signalingUrl;
    this.peerId = peerId;

    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(signalingUrl);

        this.ws.on('open', () => {
          this.connected = true;
          this.reconnectAttempts = 0;
          
          // Register with signaling server
          this.ws.send(JSON.stringify({
            type: 'register',
            peerId: this.peerId,
          }));

          this.emit('connected');
          resolve();
        });

        this.ws.on('message', (data) => {
          try {
            const message = JSON.parse(data.toString());
            this.handleMessage(message);
          } catch (error) {
            this.emit('error', new Error(`Failed to parse signaling message: ${error.message}`));
          }
        });

        this.ws.on('error', (error) => {
          this.connected = false;
          this.emit('error', error);
          reject(error);
        });

        this.ws.on('close', () => {
          this.connected = false;
          this.emit('disconnected');
          
          // Attempt to reconnect
          if (this.reconnectAttempts < this.maxReconnectAttempts) {
            this.reconnectAttempts++;
            setTimeout(() => {
              this.connect(signalingUrl, peerId).catch(() => {
                // Reconnection failed, will try again or give up
              });
            }, this.reconnectDelay * this.reconnectAttempts);
          }
        });
      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Handle incoming WebSocket message
   * @param {object} message - Parsed JSON message
   */
  handleMessage(message) {
    switch (message.type) {
      case 'offer':
        this.emit('offer', {
          from: message.from,
          offer: message.data,
        });
        break;
      case 'answer':
        this.emit('answer', {
          from: message.from,
          answer: message.data,
        });
        break;
      case 'ice-candidate':
        this.emit('ice-candidate', {
          from: message.from,
          candidate: message.data,
        });
        break;
      case 'error':
        this.emit('error', new Error(message.message || 'Signaling server error'));
        break;
      default:
        // Unknown message type, ignore
        break;
    }
  }

  /**
   * Send WebRTC offer to a peer
   * @param {string} toPeerId - Recipient peer ID
   * @param {object} offer - WebRTC offer
   */
  sendOffer(toPeerId, offer) {
    if (!this.connected || !this.ws) {
      throw new Error('Not connected to signaling server');
    }

    this.ws.send(JSON.stringify({
      type: 'offer',
      from: this.peerId,
      to: toPeerId,
      data: offer,
    }));
  }

  /**
   * Send WebRTC answer to a peer
   * @param {string} toPeerId - Recipient peer ID
   * @param {object} answer - WebRTC answer
   */
  sendAnswer(toPeerId, answer) {
    if (!this.connected || !this.ws) {
      throw new Error('Not connected to signaling server');
    }

    this.ws.send(JSON.stringify({
      type: 'answer',
      from: this.peerId,
      to: toPeerId,
      data: answer,
    }));
  }

  /**
   * Send ICE candidate to a peer
   * @param {string} toPeerId - Recipient peer ID
   * @param {object} candidate - ICE candidate
   */
  sendIceCandidate(toPeerId, candidate) {
    if (!this.connected || !this.ws) {
      return; // Silently fail if not connected (ICE candidates are optional)
    }

    this.ws.send(JSON.stringify({
      type: 'ice-candidate',
      from: this.peerId,
      to: toPeerId,
      data: candidate,
    }));
  }

  /**
   * Subscribe to an event
   * @param {string} event - Event name ('connected', 'disconnected', 'offer', 'answer', 'ice-candidate', 'error')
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
   * Disconnect from signaling server
   */
  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
  }

  /**
   * Check if connected to signaling server
   * @returns {boolean}
   */
  isConnected() {
    return this.connected;
  }
}

// Export singleton instance
const signalingClient = new SignalingClient();

export default signalingClient;
