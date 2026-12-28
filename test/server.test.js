import assert from 'node:assert/strict';
import { createServer as createHttp } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ValidEmail } from '@validemail/client';
import { readFileSync } from 'node:fs';
import { createServer } from '../server.js';

const KEY = 'secret-key-123';
let http, baseUrl, reply, asked;

before(async () => {
  http = createHttp((req, res) => {
    asked.push(req);
    const [status, body] = reply;
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(typeof body === 'string' ? body : JSON.stringify(body));
  });
  await new Promise((ready) => http.listen(0, '127.0.0.1', ready));
  baseUrl = `http://127.0.0.1:${http.address().port}`;
});
after(() => { http.close(); http.closeAllConnections(); });
beforeEach(() => { asked = []; });

async function connect(api = new ValidEmail(KEY, { baseUrl, maxWaitSeconds: 0 })) {
  const [near, far] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await Promise.all([createServer(api).connect(far), client.connect(near)]);
  return client;
}

async function verify(answer, email = 'a@example.com') {
  reply = answer;
  const result = await (await connect()).callTool({ name: 'verify_email', arguments: { email } });
  assert.ok(!JSON.stringify(result).includes(KEY));
  return { text: result.content[0].text, isError: Boolean(result.isError) };
}

test('lists two tools; only the free one is marked read-only', async () => {
  const { tools } = await (await connect()).listTools();
  assert.deepEqual(tools.map((t) => [t.name, t.annotations.readOnlyHint]), [['verify_email', false], ['get_credit_balance', true]]);
  assert.match(tools[0].description, /1 credit/);
});

for (const [name, result, words] of [
  ['good', { State: 'Deliverable', IsValid: true, Score: 95 }, /^This address can receive mail/],
  ['low score', { State: 'Deliverable', IsValid: true, Score: 42 }, /^Not certain/],
  ['bad', { State: 'Not Deliverable', IsValid: false, Score: 0 }, /^This address cannot receive mail/],
  ['pending', { State: 'Unknown', IsValid: false, Score: 0, RetryAfterSeconds: 60 }, /again in 60 seconds.*not use another credit/],
  ['unknown', { State: 'Unknown', IsValid: false, Score: 0, RetryAfterSeconds: null }, /does not mean the address is bad/],
]) {
  test(`explains a result: ${name}`, async () => {
    const { text, isError } = await verify([200, result]);
    assert.match(text, words);
    assert.deepEqual(JSON.parse(text.slice(text.indexOf('{'))), result);
    assert.equal(isError, false);
  });
}

test('an error is never a verdict about the address', async () => {
  for (const [answer, words] of [
    [[402, { message: 'No credits', buyUrl: 'https://validemail.net/buy' }], /no credits left.*validemail\.net\/buy.*says nothing/],
    [[429, { error: 'Rate limit exceeded' }], /rate limit.*says nothing/],
    [[500, '<html>oops</html>'], /could not answer.*says nothing/],
    [[401, '"Invalid Api Token"'], /API key is not valid/],
  ]) {
    const { text, isError } = await verify(answer);
    assert.match(text, words);
    assert.equal(isError, true);
    assert.ok(!text.includes('<'));
  }
});

test('refuses an empty address without a request', async () => {
  assert.equal((await verify([200, {}], ' ')).isError, true);
  assert.equal(asked.length, 0);
});

test('reads the balance', async () => {
  reply = [200, { balance: 0 }];
  const { content } = await (await connect()).callTool({ name: 'get_credit_balance', arguments: {} });
  assert.equal(content[0].text, 'Credits left: 0');
});

test('starts as a program without a key and says what is missing', async () => {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ['index.js'], env: {} }));
  assert.equal((await client.listTools()).tools.length, 2);
  const result = await client.callTool({ name: 'verify_email', arguments: { email: 'a@example.com' } });
  assert.match(result.content[0].text, /VALIDEMAIL_API_KEY/);
  assert.equal(result.isError, true);
  await client.close();
});

test('the registry file and the package agree', () => {
  const [pkg, server] = ['package.json', 'server.json'].map((f) => JSON.parse(readFileSync(f, 'utf8')));
  assert.deepEqual([server.name, server.version, server.packages[0].identifier, server.packages[0].version], [pkg.mcpName, pkg.version, pkg.name, pkg.version]);
  assert.ok(server.description.length <= 100);
});

test('the plugin file has the settings shown in the README', () => {
  const shown = /```json\n(\{[\s\S]*?\n\})\n```/.exec(readFileSync('README.md', 'utf8'))[1];
  assert.deepEqual(JSON.parse(readFileSync('.mcp.json', 'utf8')), JSON.parse(shown));
});
