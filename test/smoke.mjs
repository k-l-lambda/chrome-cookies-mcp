// Smoke test: drive the MCP server over stdio with the official client.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const port = process.env.CHROME_CDP_PORT || '9333';

const transport = new StdioClientTransport({
  command: 'node',
  args: ['src/index.mjs'],
  env: { ...process.env, CHROME_CDP_PORT: port },
});

const client = new Client({ name: 'smoke', version: '1.0' }, { capabilities: {} });
await client.connect(transport);

const tools = await client.listTools();
console.log('tools:', tools.tools.map((t) => t.name).join(', '));

const domains = await client.callTool({ name: 'list_domains', arguments: {} });
console.log('--- list_domains ---');
console.log(domains.content[0].text);

const gh = await client.callTool({
  name: 'get_cookies',
  arguments: { domain: 'github.com', format: 'netscape' },
});
console.log('--- get_cookies github.com netscape ---');
console.log(gh.content[0].text);

const ex = await client.callTool({
  name: 'get_cookies',
  arguments: { domain: 'https://example.com/foo', format: 'header' },
});
console.log('--- get_cookies example.com header (URL input) ---');
console.log(ex.content[0].text);

await client.close();
process.exit(0);
