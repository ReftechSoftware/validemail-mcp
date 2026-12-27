import { createRequire } from 'node:module';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ValidEmailError } from '@validemail/client';
import { z } from 'zod';

export const { version } = createRequire(import.meta.url)('./package.json');

const NO_KEY = 'No API key is set. Get one at https://validemail.net and set it as VALIDEMAIL_API_KEY in the settings of this MCP server.';

/** @param {import('@validemail/client').ValidEmail | undefined} client undefined when no API key is set */
export function createServer(client) {
  const server = new McpServer({ name: 'validemail', title: 'ValidEmail', version });

  server.registerTool(
    'verify_email',
    {
      title: 'Verify an email address',
      description:
        'Checks whether one email address can receive mail, without sending an email to it. ' +
        "Uses 1 credit of the user's ValidEmail account per address. " +
        'Check only addresses the user has a reason to write to; do not guess addresses for a person.',
      inputSchema: { email: z.string().trim().min(3).max(320).describe('The email address to check') },
      // Not read-only, because it spends a credit. This lets the assistant's app ask the user first.
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    ({ email }, { signal }) =>
      answer(client, async () => {
        const result = await client.verify(email, { signal });
        return `${advice(result)}\n\n${JSON.stringify(result, null, 2)}`;
      }),
  );

  server.registerTool(
    'get_credit_balance',
    {
      title: 'Get the credit balance',
      description: "Returns the number of credits left in the user's ValidEmail account. Free.",
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    ({ signal }) => answer(client, async () => `Credits left: ${await client.getBalance({ signal })}`),
  );

  return server;
}

/** What the result means, in words, so that the assistant does not read "Unknown" or a low score as a bad address. */
function advice({ State, IsValid, Score, RetryAfterSeconds }) {
  if (State === 'Not Deliverable') return 'This address cannot receive mail.';
  if (State === 'Unknown') {
    return RetryAfterSeconds > 0
      ? `No final answer yet. This does not mean the address is bad. Check the same address again in ${RetryAfterSeconds} seconds; that does not use another credit.`
      : 'No final answer: the mail server did not say. This does not mean the address is bad.';
  }
  if (IsValid && Score >= 80) return 'This address can receive mail. Safe to send.';
  return 'Not certain: the address may receive mail, but the score is below 80. See Reason.';
}

async function answer(client, work) {
  try {
    if (!client) return failure(NO_KEY);
    return { content: [{ type: 'text', text: await work() }] };
  } catch (error) {
    if (!(error instanceof ValidEmailError)) throw error;
    const parts = [`${error.message}.`];
    if (error.code === 'api_error' && error.details) parts.push(error.details);
    if (error.code === 'no_credits') parts.push(`Buy credits: ${error.buyUrl ?? 'https://validemail.net/#pricing'}`);
    if (error.code !== 'invalid_api_key') parts.push('This says nothing about the email address.');
    return failure(parts.join(' '));
  }
}

function failure(text) {
  return { content: [{ type: 'text', text }], isError: true };
}
