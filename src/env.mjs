// Loads local environment configuration from .env.local (preferred) or .env,
// without any dependency. Values already present in process.env win, so an
// explicit env var or MCP-client `env` block still overrides the file.
//
// .env.local is gitignored and holds machine-specific values (paths, ports).
// .env.example is the committed template.

import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Snapshot keys set before loading so file values never clobber real env vars.
const preset = new Set(Object.keys(process.env));

for (const file of ['.env.local', '.env']) {
  const full = path.join(projectRoot, file);
  if (!existsSync(full)) continue;
  try {
    const before = { ...process.env };
    process.loadEnvFile(full);
    // Restore any key that was already set in the real environment.
    for (const key of preset) {
      if (before[key] !== undefined) process.env[key] = before[key];
    }
  } catch (err) {
    console.error(`Warning: failed to load ${file}: ${err.message}`);
  }
}

export {};
