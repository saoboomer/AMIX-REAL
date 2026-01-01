/**
 * CLI Commands Module
 * 
 * CLI command handlers that call core modules.
 * This is a TEMPORARY placeholder - commands exist only to test core logic.
 * 
 * This module acts as a thin wrapper/adapter between CLI and core modules.
 */

import * as auth from '../core/auth.js';
import * as identity from '../core/identity.js';
import messagingManager from '../core/messaging.js';
import * as ui from './ui.js';

let currentUser = null;
let isInitialized = false;

/**
 * Handle CLI command
 * @param {string} command - Command name
 * @param {Array<string>} args - Command arguments
 * @returns {Promise<boolean>} True if command was handled, false otherwise
 */
export async function handleCommand(command, args) {
  try {
    switch (command.toLowerCase()) {
      case 'register':
        await handleRegister(args);
        return true;

      case 'login':
        await handleLogin(args);
        return true;

      case 'connect':
        await handleConnect(args);
        return true;

      case 'send':
        await handleSend(args);
        return true;

      case 'exit':
      case 'quit':
        await handleExit();
        return true;

      case 'help':
        ui.help();
        return true;

      default:
        ui.error(`Unknown command: ${command}`);
        ui.info('Type "help" for available commands');
        return false;
    }
  } catch (error) {
    ui.error(`Error: ${error.message}`);
    return false;
  }
}

/**
 * Handle register command
 * @param {Array<string>} args - [email, password]
 */
async function handleRegister(args) {
  if (args.length < 2) {
    ui.error('Usage: register <email> <password>');
    return;
  }

  const [email, password] = args;

  ui.waiting('Registering new account...');
  const result = await auth.register(email, password);

  if (result.error) {
    ui.error(`Registration failed: ${result.error.message}`);
    return;
  }

  if (!result.user) {
    ui.error('Registration failed: No user returned');
    return;
  }

  ui.success('Account registered successfully');

  // Generate identity (key pair) for the new user
  ui.waiting('Generating cryptographic identity...');
  const keyPair = await identity.generateKeyPair();
  await identity.saveIdentity(result.user.id, keyPair.publicKey, keyPair.privateKey);

  ui.success('Identity generated and stored locally');
  ui.info(`Your peer ID: ${identity.getPeerId(result.user.id)}`);
}

/**
 * Handle login command
 * @param {Array<string>} args - [email, password]
 */
async function handleLogin(args) {
  if (args.length < 2) {
    ui.error('Usage: login <email> <password>');
    return;
  }

  const [email, password] = args;

  ui.waiting('Authenticating...');
  const result = await auth.login(email, password);

  if (result.error) {
    ui.error(`Login failed: ${result.error.message}`);
    return;
  }

  if (!result.user) {
    ui.error('Login failed: No user returned');
    return;
  }

  currentUser = result.user;
  ui.success('Logged in successfully');

  // Check if identity exists, if not generate one
  const existingIdentity = await identity.loadIdentity();
  if (!existingIdentity) {
    ui.waiting('Generating cryptographic identity...');
    const keyPair = await identity.generateKeyPair();
    await identity.saveIdentity(result.user.id, keyPair.publicKey, keyPair.privateKey);
    ui.success('Identity generated and stored locally');
  } else {
    ui.success('Identity loaded from local storage');
  }

  // Initialize messaging system
  try {
    ui.waiting('Initializing messaging system...');
    await messagingManager.initialize();

    // Setup message event handlers
    messagingManager.on('message', (data) => {
      ui.message(data.from, data.message);
    });

    messagingManager.on('peer-connected', (peerId) => {
      ui.success(`Peer ${peerId} connected`);
    });

    messagingManager.on('peer-disconnected', (peerId) => {
      ui.warning(`Peer ${peerId} disconnected`);
    });

    messagingManager.on('status', (statusMessage) => {
      ui.info(statusMessage);
    });

    messagingManager.on('error', (error) => {
      ui.error(`Messaging error: ${error.message}`);
    });

    isInitialized = true;
    ui.success('Messaging system initialized');
    ui.info(`Your peer ID: ${messagingManager.getPeerId()}`);

    // Display public key for sharing
    const publicKey = await messagingManager.getPublicKey();
    const publicKeyBase64 = Buffer.from(publicKey).toString('base64');
    ui.info(`Your public key (share this with peers):`);
    ui.info(publicKeyBase64);
  } catch (error) {
    ui.error(`Failed to initialize messaging: ${error.message}`);
  }
}

/**
 * Handle connect command
 * @param {Array<string>} args - [peerId, publicKey]
 */
async function handleConnect(args) {
  if (args.length < 2) {
    ui.error('Usage: connect <peer_id> <public_key>');
    return;
  }

  if (!isInitialized) {
    ui.error('Please login first');
    return;
  }

  const [peerId, publicKeyBase64] = args;

  ui.waiting(`Connecting to peer ${peerId}...`);
  
  try {
    await messagingManager.connectToPeer(peerId, publicKeyBase64);
    ui.info(`Connection initiated to peer ${peerId}`);
  } catch (error) {
    ui.error(`Failed to connect: ${error.message}`);
  }
}

/**
 * Handle send command
 * @param {Array<string>} args - [peerId, ...message]
 */
async function handleSend(args) {
  if (args.length < 2) {
    ui.error('Usage: send <peer_id> <message>');
    return;
  }

  if (!isInitialized) {
    ui.error('Please login first');
    return;
  }

  const peerId = args[0];
  const message = args.slice(1).join(' ');

  try {
    await messagingManager.sendMessage(peerId, message);
    ui.success(`Message sent to ${peerId}`);
  } catch (error) {
    ui.error(`Failed to send message: ${error.message}`);
  }
}

/**
 * Handle exit command
 */
async function handleExit() {
  ui.info('Shutting down...');
  
  if (isInitialized) {
    messagingManager.shutdown();
  }

  if (currentUser) {
    await auth.logout();
  }

  ui.success('Goodbye!');
  process.exit(0);
}

/**
 * Get current user
 * @returns {object|null}
 */
export function getCurrentUser() {
  return currentUser;
}

/**
 * Check if messaging is initialized
 * @returns {boolean}
 */
export function isMessagingInitialized() {
  return isInitialized;
}
