#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ValidEmail } from '@validemail/client';
import { createServer, version } from './server.js';

// The client names itself in its requests. This says that they come from this server.
const send = globalThis.fetch;
globalThis.fetch = (url, init) => send(url, { ...init, headers: { ...init?.headers, 'User-Agent': `validemail-mcp/${version}` } });

const key = process.env.VALIDEMAIL_API_KEY?.trim();
// Assistants often give up on a tool after 60 seconds. A longer wait is left to them: asking again is free.
const client = key ? new ValidEmail(key, { maxWaitSeconds: 15, timeoutMs: 40_000 }) : undefined;

// Without a key it still starts, so that its tools can be listed and can say what is missing.
await createServer(client).connect(new StdioServerTransport());
