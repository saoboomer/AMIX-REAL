/**
 * CLI UI Module
 * 
 * Terminal styling helpers with sci-fi aesthetic.
 * This is a TEMPORARY placeholder interface that can be completely replaced
 * by a Web UI / PWA / Mobile app without affecting core logic.
 * 
 * Pure display logic only - no business logic.
 */

/**
 * Status message types
 */
const STATUS_TYPES = {
  SUCCESS: 'success',
  INFO: 'info',
  ERROR: 'error',
  WARNING: 'warning',
  WAITING: 'waiting',
};

/**
 * ANSI color codes for terminal styling
 */
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
};

/**
 * Status symbols (sci-fi / cyber aesthetic)
 */
const symbols = {
  success: '[✔]',
  info: '[ℹ]',
  error: '[✗]',
  warning: '[!]',
  waiting: '[~]',
  arrow: '→',
  bullet: '•',
};

/**
 * Display a status message with styling
 * @param {string} message - Message to display
 * @param {string} type - Status type (success, info, error, warning, waiting)
 */
export function status(message, type = STATUS_TYPES.INFO) {
  let color = colors.cyan;
  let symbol = symbols.info;

  switch (type) {
    case STATUS_TYPES.SUCCESS:
      color = colors.green;
      symbol = symbols.success;
      break;
    case STATUS_TYPES.INFO:
      color = colors.cyan;
      symbol = symbols.info;
      break;
    case STATUS_TYPES.ERROR:
      color = colors.red;
      symbol = symbols.error;
      break;
    case STATUS_TYPES.WARNING:
      color = colors.yellow;
      symbol = symbols.warning;
      break;
    case STATUS_TYPES.WAITING:
      color = colors.magenta;
      symbol = symbols.waiting;
      break;
  }

  console.log(`${color}${symbol}${colors.reset} ${message}`);
}

/**
 * Display a success message
 * @param {string} message - Message to display
 */
export function success(message) {
  status(message, STATUS_TYPES.SUCCESS);
}

/**
 * Display an info message
 * @param {string} message - Message to display
 */
export function info(message) {
  status(message, STATUS_TYPES.INFO);
}

/**
 * Display an error message
 * @param {string} message - Message to display
 */
export function error(message) {
  status(message, STATUS_TYPES.ERROR);
}

/**
 * Display a warning message
 * @param {string} message - Message to display
 */
export function warning(message) {
  status(message, STATUS_TYPES.WARNING);
}

/**
 * Display a waiting/in-progress message
 * @param {string} message - Message to display
 */
export function waiting(message) {
  status(message, STATUS_TYPES.WAITING);
}

/**
 * Display a banner/header
 * @param {string} text - Text to display
 */
export function banner(text) {
  const border = '═'.repeat(text.length + 4);
  console.log(`\n${colors.cyan}${border}${colors.reset}`);
  console.log(`${colors.cyan}║ ${colors.bright}${colors.white}${text}${colors.reset}${colors.cyan} ║${colors.reset}`);
  console.log(`${colors.cyan}${border}${colors.reset}\n`);
}

/**
 * Display a separator line
 */
export function separator() {
  console.log(`${colors.dim}${'─'.repeat(60)}${colors.reset}`);
}

/**
 * Display a prompt
 * @param {string} text - Prompt text
 */
export function prompt(text) {
  process.stdout.write(`${colors.cyan}${symbols.arrow}${colors.reset} ${text}`);
}

/**
 * Display incoming message from a peer
 * @param {string} from - Peer ID or name
 * @param {string} message - Message content
 */
export function message(from, messageText) {
  console.log(`\n${colors.blue}${symbols.bullet}${colors.reset} ${colors.bright}${from}${colors.reset}: ${messageText}\n`);
}

/**
 * Display command help
 */
export function help() {
  banner('AmiX - P2P Messaging System');
  console.log('Available commands:');
  console.log(`  ${colors.cyan}register${colors.reset} <email> <password>  - Register a new account`);
  console.log(`  ${colors.cyan}login${colors.reset} <email> <password>     - Login to your account`);
  console.log(`  ${colors.cyan}connect${colors.reset} <peer_id> <public_key> - Connect to a peer`);
  console.log(`  ${colors.cyan}send${colors.reset} <peer_id> <message>     - Send a message to a peer`);
  console.log(`  ${colors.cyan}exit${colors.reset}                          - Exit AmiX`);
  console.log(`  ${colors.cyan}help${colors.reset}                          - Show this help message`);
  separator();
}
