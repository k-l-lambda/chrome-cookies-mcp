#!/usr/bin/env node
// Helper: launch Chrome with --remote-debugging-port loading your real profile.
// Chrome only allows one process per user-data-dir, so CLOSE your main Chrome
// first, then run this. The launched instance is your normal profile with a
// debug port open, which the MCP server attaches to.

import './env.mjs';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = process.env.CHROME_CDP_PORT || '9222';

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
];

const chromePath =
  process.env.CHROME_PATH || CHROME_CANDIDATES.find((p) => existsSync(p));

if (!chromePath) {
  console.error('Could not find chrome.exe. Set CHROME_PATH env var.');
  process.exit(1);
}

const userDataDir =
  process.env.CHROME_USER_DATA_DIR ||
  path.join(
    os.homedir(),
    'AppData',
    'Local',
    'Google',
    'Chrome',
    'User Data',
  );
const profile = process.env.CHROME_PROFILE || 'Default';

const args = [
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${userDataDir}`,
  `--profile-directory=${profile}`,
  '--remote-allow-origins=*',
];

console.error(`Launching Chrome:\n  ${chromePath}\n  ${args.join('\n  ')}`);
const child = spawn(chromePath, args, { detached: true, stdio: 'ignore' });
child.unref();
console.error(
  `\nChrome launched with debug port ${PORT}. ` +
    `Verify: open http://127.0.0.1:${PORT}/json/version`,
);
