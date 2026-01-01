/**
 * Signaling Server
 * 
 * Minimal WebSocket server for relaying WebRTC signaling messages.
 * Stateless - no authentication, no storage, no message visibility.
 * 
 * Relays messages between peers:
 * - WebRTC offers
 * - WebRTC answers
 * - ICE candidates
 */

import WebSocket, { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 8080;
const HOST = process.env.HOST || '0.0.0.0';

// Create WebSocket server with CORS support
const wss = new WebSocketServer({ 
  port: PORT,
  host: HOST,
  perMessageDeflate: false, // Disable compression for better performance
});

// Store connected peers (peerId -> WebSocket)
const peers = new Map();

// Health check endpoint info
console.log(`[✔] AmiX Signaling Server starting on ${HOST}:${PORT}...`);

wss.on('connection', (ws, req) => {
  let peerId = null;

  console.log(`[~] New WebSocket connection from ${req.socket.remoteAddress}`);

  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data.toString());

      switch (message.type) {
        case 'register':
          // Register peer
          peerId = message.peerId;
          peers.set(peerId, ws);
          console.log(`[✔] Peer registered: ${peerId}`);
          
          // Send confirmation
          ws.send(JSON.stringify({
            type: 'registered',
            peerId: peerId,
          }));
          break;

        case 'offer':
        case 'answer':
        case 'ice-candidate':
          // Relay message to target peer
          const targetPeer = peers.get(message.to);
          if (targetPeer && targetPeer.readyState === WebSocket.OPEN) {
            targetPeer.send(JSON.stringify({
              type: message.type,
              from: message.from,
              to: message.to,
              data: message.data,
            }));
            console.log(`[~] Relayed ${message.type} from ${message.from} to ${message.to}`);
          } else {
            // Target peer not found or not connected
            ws.send(JSON.stringify({
              type: 'error',
              message: `Peer ${message.to} not found or not connected`,
            }));
            console.log(`[✗] Cannot relay to ${message.to}: peer not connected`);
          }
          break;

        default:
          console.log(`[!] Unknown message type: ${message.type}`);
          ws.send(JSON.stringify({
            type: 'error',
            message: `Unknown message type: ${message.type}`,
          }));
      }
    } catch (error) {
      console.error(`[✗] Error processing message: ${error.message}`);
      ws.send(JSON.stringify({
        type: 'error',
        message: `Error processing message: ${error.message}`,
      }));
    }
  });

  ws.on('close', () => {
    if (peerId) {
      peers.delete(peerId);
      console.log(`[~] Peer disconnected: ${peerId}`);
    }
  });

  ws.on('error', (error) => {
    console.error(`[✗] WebSocket error: ${error.message}`);
    if (peerId) {
      peers.delete(peerId);
    }
  });
});

wss.on('listening', () => {
  console.log(`[✔] AmiX Signaling Server listening on ws://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  console.log(`[ℹ] Ready to relay WebRTC signaling messages`);
  console.log(`[ℹ] Environment: ${process.env.NODE_ENV || 'development'}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[~] SIGTERM received, shutting down gracefully...');
  wss.close(() => {
    console.log('[✔] WebSocket server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('[~] SIGINT received, shutting down gracefully...');
  wss.close(() => {
    console.log('[✔] WebSocket server closed');
    process.exit(0);
  });
});

wss.on('error', (error) => {
  console.error(`[✗] Server error: ${error.message}`);
});

