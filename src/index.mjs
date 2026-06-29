#!/usr/bin/env node
// chrome-cookies-mcp — MCP server exposing tools to read cookies for a given
// domain from a running Chrome instance via the DevTools Protocol (CDP).
//
// Chrome must be started with --remote-debugging-port (default 9222), loading
// your real profile, e.g.:
//   chrome.exe --remote-debugging-port=9222 \
//     --user-data-dir="C:\Users\<you>\AppData\Local\Google\Chrome\User Data" \
//     --profile-directory=Default
// (Use `npm run launch-chrome` for a helper.)

import './env.mjs';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { getAllCookies } from './cdp.mjs';
import { filterCookies, serialize } from './cookies.mjs';

const HOST = process.env.CHROME_CDP_HOST || '127.0.0.1';
const PORT = parseInt(process.env.CHROME_CDP_PORT || '9222', 10);

/** Extract a bare host from a domain-or-URL input string. */
function toDomain(input) {
  if (!input) return '';
  const s = input.trim();
  if (s.includes('://')) {
    try {
      return new URL(s).hostname;
    } catch {
      /* fall through */
    }
  }
  // strip path/port if present
  return s.replace(/^\./, '').split('/')[0].split(':')[0];
}

const TOOLS = [
  {
    name: 'get_cookies',
    description:
      'Get cookies for a given domain from the running Chrome (via DevTools Protocol). ' +
      'Returns cookies whose domain equals or is a sub/parent-domain of the query, ' +
      'in the requested format. Chrome must be launched with --remote-debugging-port.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: {
          type: 'string',
          description:
            'Domain or URL to fetch cookies for, e.g. "example.com", ".github.com", or "https://example.com/path".',
        },
        format: {
          type: 'string',
          enum: ['netscape', 'json', 'header'],
          description:
            'Output format: "netscape" (cookies.txt), "json" (full cookie objects), or "header" (Cookie: header value). Default "json".',
          default: 'json',
        },
        name: {
          type: 'string',
          description: 'Optional: only return the cookie with this exact name.',
        },
        path: {
          type: 'string',
          description: 'Optional: only return cookies with this exact path.',
        },
      },
      required: ['domain'],
    },
  },
  {
    name: 'list_domains',
    description:
      'List all distinct cookie domains currently present in the running Chrome, with cookie counts. ' +
      'Useful to discover which domains have cookies before calling get_cookies.',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'Optional substring to filter domain names (case-insensitive).',
        },
      },
    },
  },
];

const server = new Server(
  { name: 'chrome-cookies-mcp', version: '0.1.0' },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params;
  try {
    if (name === 'get_cookies') {
      const domain = toDomain(args.domain);
      if (!domain) throw new Error('domain is required');
      const format = args.format || 'json';
      const all = await getAllCookies(HOST, PORT);
      const matched = filterCookies(all, domain, {
        name: args.name,
        path: args.path,
      });
      const text = serialize(matched, format);
      const header =
        `# ${matched.length} cookie(s) for "${domain}" (format: ${format})\n`;
      return {
        content: [{ type: 'text', text: header + '\n' + text }],
      };
    }

    if (name === 'list_domains') {
      const all = await getAllCookies(HOST, PORT);
      const counts = new Map();
      for (const ck of all) {
        const d = ck.domain || '';
        counts.set(d, (counts.get(d) || 0) + 1);
      }
      let entries = [...counts.entries()];
      if (args.filter) {
        const f = args.filter.toLowerCase();
        entries = entries.filter(([d]) => d.toLowerCase().includes(f));
      }
      entries.sort((a, b) => a[0].localeCompare(b[0]));
      const lines = entries.map(([d, n]) => `${n}\t${d}`);
      const text =
        `# ${entries.length} domain(s), ${all.length} total cookie(s)\n` +
        `# count\tdomain\n` +
        lines.join('\n');
      return { content: [{ type: 'text', text }] };
    }

    throw new Error(`Unknown tool: ${name}`);
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: `Error: ${err.message}` }],
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(
  `chrome-cookies-mcp running. CDP target ${HOST}:${PORT}. ` +
    `Ensure Chrome was started with --remote-debugging-port=${PORT}.`,
);
