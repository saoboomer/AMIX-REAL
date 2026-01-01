/**
 * WebRTC Module
 * 
 * WebRTC RTCPeerConnection and DataChannel management.
 * Handles peer-to-peer connection setup, data channel creation, and data transmission.
 * Integrates with signaling module for offer/answer/ICE candidate exchange.
 */

import { RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } from 'wrtc';

/**
 * WebRTC connection manager
 */
class WebRTCConnection {
  constructor(signalingClient, peerId, config = {}) {
    this.signalingClient = signalingClient;
    this.peerId = peerId;
    this.pc = null;
    this.dataChannel = null;
    this.isInitiator = false;
    this.eventHandlers = new Map();
    this.config = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
      ],
      ...config,
    };
  }

  /**
   * Create a new RTCPeerConnection
   */
  createConnection() {
    this.pc = new RTCPeerConnection(this.config);

    // Handle ICE candidates
    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.signalingClient.sendIceCandidate(this.peerId, event.candidate.toJSON());
      }
    };

    // Handle connection state changes
    this.pc.onconnectionstatechange = () => {
      this.emit('connection-state-change', this.pc.connectionState);
      
      if (this.pc.connectionState === 'failed') {
        this.emit('error', new Error('WebRTC connection failed'));
      }
    };

    // Handle ICE connection state changes
    this.pc.oniceconnectionstatechange = () => {
      this.emit('ice-connection-state-change', this.pc.iceConnectionState);
    };

    // Handle incoming data channel (when we're not the initiator)
    this.pc.ondatachannel = (event) => {
      this.setupDataChannel(event.channel);
    };

    return this.pc;
  }

  /**
   * Setup data channel event handlers
   * @param {RTCDataChannel} channel - Data channel to setup
   */
  setupDataChannel(channel) {
    this.dataChannel = channel;

    this.dataChannel.onopen = () => {
      this.emit('data-channel-open');
    };

    this.dataChannel.onclose = () => {
      this.emit('data-channel-close');
    };

    this.dataChannel.onerror = (error) => {
      this.emit('error', new Error(`Data channel error: ${error.message || 'Unknown error'}`));
    };

    this.dataChannel.onmessage = (event) => {
      this.emit('data', event.data);
    };
  }

  /**
   * Create an offer (initiate connection)
   */
  async createOffer() {
    if (!this.pc) {
      this.createConnection();
    }

    this.isInitiator = true;

    // Create data channel
    this.dataChannel = this.pc.createDataChannel('messages', {
      ordered: true, // Ensure message ordering
    });

    this.setupDataChannel(this.dataChannel);

    // Create offer
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);

    // Send offer via signaling
    this.signalingClient.sendOffer(this.peerId, offer.toJSON());

    return offer;
  }

  /**
   * Handle incoming offer (respond to connection request)
   * @param {object} offer - WebRTC offer
   */
  async handleOffer(offer) {
    if (!this.pc) {
      this.createConnection();
    }

    this.isInitiator = false;

    // Set remote description
    await this.pc.setRemoteDescription(new RTCSessionDescription(offer));

    // Create answer
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);

    // Send answer via signaling
    this.signalingClient.sendAnswer(this.peerId, answer.toJSON());

    return answer;
  }

  /**
   * Handle incoming answer
   * @param {object} answer - WebRTC answer
   */
  async handleAnswer(answer) {
    if (!this.pc) {
      throw new Error('No peer connection exists');
    }

    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  /**
   * Handle incoming ICE candidate
   * @param {object} candidate - ICE candidate
   */
  async handleIceCandidate(candidate) {
    if (!this.pc) {
      return; // Connection not ready, ignore
    }

    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (error) {
      // Ignore ICE candidate errors (common and non-critical)
    }
  }

  /**
   * Send data through the data channel
   * @param {string|ArrayBuffer} data - Data to send
   */
  sendData(data) {
    if (!this.dataChannel || this.dataChannel.readyState !== 'open') {
      throw new Error('Data channel is not open');
    }

    this.dataChannel.send(data);
  }

  /**
   * Check if data channel is open
   * @returns {boolean}
   */
  isDataChannelOpen() {
    return this.dataChannel && this.dataChannel.readyState === 'open';
  }

  /**
   * Get connection state
   * @returns {string}
   */
  getConnectionState() {
    return this.pc ? this.pc.connectionState : 'new';
  }

  /**
   * Subscribe to an event
   * @param {string} event - Event name ('data', 'data-channel-open', 'data-channel-close', 'connection-state-change', 'error')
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
   * Close the connection
   */
  close() {
    if (this.dataChannel) {
      this.dataChannel.close();
      this.dataChannel = null;
    }

    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
  }
}

export { WebRTCConnection };
