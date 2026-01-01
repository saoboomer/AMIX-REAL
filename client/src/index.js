/**
 * CLI Entry Point
 * 
 * CLI application bootstrap with readline interface.
 * This is a TEMPORARY placeholder interface.
 */

import readline from 'readline';
import * as ui from './cli/ui.js';
import * as commands from './cli/commands.js';

// Create readline interface
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: '',
});

// Display banner on startup
ui.banner('AmiX - P2P Messaging System');
ui.info('Type "help" for available commands');
ui.info('Type "exit" to quit');
ui.separator();

// Handle input
rl.on('line', async (input) => {
  const trimmed = input.trim();
  
  if (!trimmed) {
    ui.prompt('amix> ');
    return;
  }

  // Parse command and arguments
  const parts = trimmed.split(/\s+/);
  const command = parts[0];
  const args = parts.slice(1);

  // Handle command
  await commands.handleCommand(command, args);

  // Show prompt again
  ui.prompt('amix> ');
});

// Handle Ctrl+C
rl.on('SIGINT', async () => {
  console.log('\n');
  await commands.handleCommand('exit', []);
});

// Show initial prompt
ui.prompt('amix> ');
